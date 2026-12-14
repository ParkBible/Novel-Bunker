"use client";

import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { chapterOps } from "../db/operations";
import { useTranslation } from "../i18n/TranslationProvider";
import { routes } from "../routes";
import { replaceContent } from "../stores/contentReplaceStore";
import { useDriveSyncStore } from "../stores/driveSyncStore";
import { useEditorStore } from "../stores/editorStore";
import {
    clearAccessToken,
    clearUnsyncedChanges,
    DriveAuthError,
    deleteSnapshot as deleteSnapshotFn,
    exportToDriveWithSnapshot,
    fetchRemoteBackup,
    getAccessToken,
    getLastSyncedAt,
    getTokenRefreshDelayMs,
    hasPendingAction,
    importFromDrive,
    listenForAuthToken,
    listSnapshots as listSnapshotsFn,
    type PendingAction,
    preserveLocalOnDrive,
    type RemoteBackup,
    restoreSnapshot as restoreSnapshotFn,
    type SnapshotInfo,
    saveLastSyncedAt,
    setAccessToken,
    takeCompletedLoginId,
    takePendingActionFor,
    tryRefreshTokenSilently,
} from "../utils/googleDrive";
import { useDriveAutoUpload } from "./useDriveAutoUpload";

type SyncStatus = "idle" | "syncing" | "success" | "error";

interface Options {
    /**
     * 받기·복원·자동 받기로 DB가 바뀐 뒤 화면 데이터를 다시 불러온다.
     * 없으면 에디터 기준으로 보던 챕터 자리를 지키며 다시 불러온다.
     */
    reloadAfterReplace?: () => Promise<void>;
}

export function useGoogleDrive(options: Options = {}) {
    const t = useTranslation();
    const [isConnected, setIsConnected] = useState(false);
    // refresh 쿠키는 있지만 세션이 없어 무음 갱신이 거절된 경우 (기존 Drive 사용자 등)
    const [needsRelogin, setNeedsRelogin] = useState(false);
    const [syncStatus, setSyncStatus] = useState<SyncStatus>("idle");
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
    // 이 기기와 다른 기기가 둘 다 바뀌었는지 (여러 패널이 같이 보도록 공용 스토어)
    const isRemoteStale = useDriveSyncStore((s) => s.isRemoteStale);
    const remoteModifiedAt = useDriveSyncStore((s) => s.remoteModifiedAt);
    const autoPulledAt = useDriveSyncStore((s) => s.autoPulledAt);
    const clearRemoteStale = useDriveSyncStore((s) => s.clearRemoteStale);
    const setAutoPulled = useDriveSyncStore((s) => s.setAutoPulled);
    const { loadData } = useEditorStore();
    const router = useRouter();
    const params = useParams();

    // 다운로드/복원으로 DB가 교체된 뒤, 보고 있던 챕터가 사라졌으면
    // 로드된 작품의 첫 챕터(없으면 홈)로 이동한다. 유효하면 현재 위치 유지.
    const navigateAfterRestore = useCallback(() => {
        const chapters = useEditorStore.getState().chapters;
        const currentId =
            typeof params.id === "string"
                ? Number.parseInt(params.id, 10)
                : null;
        if (currentId !== null && chapters.some((c) => c.id === currentId)) {
            return;
        }
        if (chapters.length > 0) {
            const first = [...chapters].sort((a, b) => a.order - b.order)[0];
            router.push(routes.chapter(first.id as number));
        } else {
            router.push(routes.home);
        }
    }, [params, router]);

    // 다운로드/복원으로 DB가 교체된 뒤의 재로드.
    // 보고 있던 챕터가 교체된 데이터에 그대로 남아 있으면 그 챕터가 속한
    // 작품을 로드해 현재 위치를 유지한다. (백업에 저장된 activeProjectId가
    // 다른 작품이어도 보던 작품에서 튕겨 첫 작품으로 이동하지 않도록)
    // 현재 챕터가 사라졌을 때만 백업의 활성 작품을 로드하고 유효한 위치로 이동.
    const reloadPreservingLocation = useCallback(async () => {
        const currentId =
            typeof params.id === "string"
                ? Number.parseInt(params.id, 10)
                : null;
        const survivingProjectId =
            currentId !== null
                ? await chapterOps.getProjectId(currentId)
                : undefined;
        if (survivingProjectId !== undefined) {
            await loadData(survivingProjectId);
            return;
        }
        await loadData();
        navigateAfterRestore();
    }, [params, loadData, navigateAfterRestore]);
    const reloadAfterReplace =
        options.reloadAfterReplace ?? reloadPreservingLocation;

    // 언마운트 후 setState 방지용 플래그
    const isMountedRef = useRef(true);
    useEffect(() => {
        isMountedRef.current = true;
        return () => {
            isMountedRef.current = false;
        };
    }, []);

    // 직접 연결을 끊지 않은 상태 — 토큰만 만료됐으면 탭 복귀 때 조용히 다시 받는다
    const isConnectedRef = useRef(false);
    useEffect(() => {
        isConnectedRef.current = isConnected;
    }, [isConnected]);

    // 토큰 자동 갱신 타이머
    const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const scheduleTokenRefresh = useCallback(() => {
        if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
        // 토큰이 없으면 스케줄링 불필요
        if (!getAccessToken()) return;
        // delay=0이면 즉시 갱신 (50분 창을 이미 지난 경우)
        const delay = getTokenRefreshDelayMs();

        refreshTimerRef.current = setTimeout(async () => {
            const result = await tryRefreshTokenSilently();
            if (result.token) {
                setAccessToken(result.token);
                setIsConnected(true);
                scheduleTokenRefresh(); // 다음 갱신 재예약
            } else if (result.sessionRequired) {
                setNeedsRelogin(true);
            }
            // 실패 시: 토큰 만료 후 자연스럽게 연결 끊김 처리됨
        }, delay);
    }, []); // refs만 사용하므로 deps 없음

    useEffect(() => {
        return () => {
            if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
        };
    }, []);

    const { syncNow } = useDriveAutoUpload({
        reloadAfterPull: reloadAfterReplace,
        canReconnect: () => isConnectedRef.current,
        onReconnected: () => {
            if (!isMountedRef.current) return;
            setIsConnected(true);
            setNeedsRelogin(false);
            scheduleTokenRefresh();
        },
        onSynced: (at) => {
            if (isMountedRef.current) setLastSyncedAt(at);
        },
        onAuthError: () => {
            if (isMountedRef.current) setIsConnected(false);
        },
    });

    useEffect(() => {
        const connected = !!getAccessToken();
        setIsConnected(connected);
        setLastSyncedAt(getLastSyncedAt());
        if (connected) {
            scheduleTokenRefresh();
            // 보류 액션이 있으면 곧 업로드/다운로드로 상태가 갱신되므로 원격 확인을 건너뛴다
            // (병렬 실행 시 확인이 뒤늦게 끝나 stale을 잘못 되살리는 경쟁 상태 방지)
            if (!hasPendingAction()) syncNow();
        }
    }, [scheduleTokenRefresh, syncNow]);

    // redirect 인증 완료 후 토큰이 sessionStorage에 있으면 연결 상태 갱신
    const ensureAuth = useCallback(async (): Promise<void> => {
        if (!getAccessToken()) {
            throw new DriveAuthError("인증이 필요합니다. 다시 시도해 주세요.");
        }
    }, []);

    const withSync = useCallback(
        async (action: () => Promise<void>) => {
            setSyncStatus("syncing");
            setErrorMessage(null);
            setAutoPulled(null);
            try {
                await ensureAuth();
                try {
                    await action();
                } catch (e) {
                    if (e instanceof DriveAuthError) {
                        clearAccessToken();
                        setIsConnected(false);
                    }
                    throw e;
                }
                setSyncStatus("success");
                // 업로드/다운로드 후엔 로컬과 원격이 같으므로 밀린 자동 업로드도 없다
                clearUnsyncedChanges();
                const now = new Date();
                saveLastSyncedAt(now);
                setLastSyncedAt(now);
                // 업로드/다운로드 후에는 로컬과 원격이 같은 버전이 됨
                clearRemoteStale();
            } catch (e) {
                const msg = e instanceof Error ? e.message : "알 수 없는 오류";
                setErrorMessage(msg);
                setSyncStatus("error");
                if (e instanceof DriveAuthError) {
                    clearAccessToken();
                    setIsConnected(false);
                }
            }
        },
        [ensureAuth, clearRemoteStale, setAutoPulled],
    );

    const upload = useCallback(
        () => withSync(() => exportToDriveWithSnapshot()),
        [withSync],
    );

    // 미리보기에서 이미 내려받은 백업이 있으면 그걸 그대로 적용한다.
    // (같은 파일을 두 번 받지 않고, 미리 보여준 내용과 실제 적용본이 어긋나지 않는다)
    const download = useCallback(
        (prefetched?: RemoteBackup) =>
            withSync(() =>
                replaceContent(async () => {
                    // 아직 안 올라간 이 기기 글이 덮일 수 있어 Drive 기록에도 남긴다
                    await preserveLocalOnDrive("download");
                    await importFromDrive(
                        prefetched,
                        t("version_beforeDriveDownload"),
                    );
                    await reloadAfterReplace();
                }),
            ),
        [withSync, reloadAfterReplace, t],
    );

    // 받기 전 변경사항 미리보기용 — 로컬에는 아무것도 적용하지 않는다
    const fetchRemote = useCallback(async (): Promise<RemoteBackup> => {
        await ensureAuth();
        return fetchRemoteBackup();
    }, [ensureAuth]);

    // redirect 복귀 후 pending action 실행 — stale closure 방지를 위해 ref 사용
    const uploadRef = useRef(upload);
    const downloadRef = useRef(download);
    uploadRef.current = upload;
    downloadRef.current = download;

    const runPending = useCallback((pending: PendingAction | null) => {
        if (pending === "upload") uploadRef.current();
        else if (pending === "download") downloadRef.current();
    }, []);

    // 전체 페이지 리다이렉트로 로그인하고 돌아온 경우: 그 로그인이 만든 보류 액션만 실행
    useEffect(() => {
        const completedLoginId = takeCompletedLoginId();
        if (!completedLoginId || !getAccessToken()) return;
        setIsConnected(true);
        setNeedsRelogin(false);
        scheduleTokenRefresh(); // redirect 복귀 후 자동 갱신 시작
        runPending(takePendingActionFor(completedLoginId));
    }, [scheduleTokenRefresh, runPending]); // mount 시 1회만 실행

    // 자동 로그인: access_token이 없으면 서버의 refresh_token 쿠키로
    // 새 토큰을 받아 UI 없이 재연결한다. (탭/브라우저 종료 후 재방문 시에도 유지)
    useEffect(() => {
        if (getAccessToken()) return; // 이미 토큰 있음

        let cancelled = false;
        (async () => {
            const result = await tryRefreshTokenSilently();
            if (cancelled) return;
            if (!result.token) {
                // 쿠키 없음/만료 → 수동 로그인 필요. 세션만 없는 경우엔 안내를 띄운다
                if (result.sessionRequired) setNeedsRelogin(true);
                return;
            }
            setAccessToken(result.token);
            setIsConnected(true);
            scheduleTokenRefresh();
            // 무음 갱신은 사용자가 시작한 로그인이 아니므로 보류 액션을 실행하지 않는다
            syncNow(); // 자동 재연결 시에도 원격 최신본 확인
        })();
        return () => {
            cancelled = true;
        };
    }, [scheduleTokenRefresh, syncNow]);

    // 팝업 인증 완료 시 BroadcastChannel로 토큰 수신
    useEffect(() => {
        return listenForAuthToken((token, loginId) => {
            setAccessToken(token);
            setIsConnected(true);
            setNeedsRelogin(false);
            scheduleTokenRefresh(); // 인증 완료 후 자동 갱신 시작
            // 이 로그인이 만든 보류 액션만 실행 (AI 로그인이면 없음)
            runPending(takePendingActionFor(loginId));
        });
    }, [scheduleTokenRefresh, runPending]);

    const disconnect = useCallback(() => {
        if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
        clearAccessToken();
        // 서버의 refresh_token·세션 쿠키 삭제 → 자동 재연결 방지 (AI 기능도 로그아웃됨)
        void fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
        setIsConnected(false);
        setSyncStatus("idle");
        setErrorMessage(null);
    }, []);

    const loadSnapshots = useCallback(async (): Promise<SnapshotInfo[]> => {
        await ensureAuth();
        return listSnapshotsFn();
    }, [ensureAuth]);

    const restoreSnapshot = useCallback(
        (fileId: string) =>
            withSync(() =>
                replaceContent(async () => {
                    await preserveLocalOnDrive("restore");
                    await restoreSnapshotFn(fileId);
                    await reloadAfterReplace();
                }),
            ),
        [withSync, reloadAfterReplace],
    );

    const deleteSnapshot = useCallback(
        async (fileId: string): Promise<void> => {
            await ensureAuth();
            await deleteSnapshotFn(fileId);
        },
        [ensureAuth],
    );

    // 원격 최신본을 무시하고 내 로컬 버전을 최신으로 올림 (덮어쓰기)
    const keepLocal = useCallback(() => {
        clearRemoteStale();
        upload();
    }, [upload, clearRemoteStale]);

    return {
        isConnected,
        needsRelogin,
        syncStatus,
        errorMessage,
        lastSyncedAt,
        isRemoteStale,
        remoteModifiedAt,
        autoPulledAt,
        upload,
        download,
        fetchRemote,
        keepLocal,
        disconnect,
        loadSnapshots,
        restoreSnapshot,
        deleteSnapshot,
    };
}
