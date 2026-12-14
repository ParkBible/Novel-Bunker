"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { projectOps } from "@/app/(shared)/db/operations";
import { CurrentChapterProvider } from "@/app/(shared)/hooks/useCurrentChapterId";
import { useTranslation } from "@/app/(shared)/i18n/TranslationProvider";
import { routes } from "@/app/(shared)/routes";
import { useEditorStore } from "@/app/(shared)/stores/editorStore";
import { sortChapters } from "@/app/(shared)/utils/chapterOrder";
import { ChapterLayout } from "./components/ChapterLayout";

interface ChapterRouteProps {
    projectId: number;
    chapterNumber: number;
}

// 주소의 챕터 번호(목차 순서)로 챕터를 찾아 에디터를 연다. 연 뒤에는 id로 붙잡아 두고,
// 순서 변경·삭제·Drive 받기로 목차가 바뀌면 주소 번호를 그 챕터의 새 순서로 고친다.
// 작품 데이터는 여기서만 불러온다.
export function ChapterRoute({ projectId, chapterNumber }: ChapterRouteProps) {
    const t = useTranslation();
    const router = useRouter();
    // 이 화면이 직접 고친 번호까지 반영되도록 주소창에서 읽는다
    const pathname = usePathname();
    const parsed = Number.parseInt(pathname.split("/").at(-1) ?? "", 10);
    const urlNumber = Number.isNaN(parsed) ? chapterNumber : parsed;

    const chapters = useEditorStore((s) => s.chapters);
    const activeProjectId = useEditorStore((s) => s.activeProjectId);
    const isInitialized = useEditorStore((s) => s.isInitialized);
    const loadData = useEditorStore((s) => s.loadData);

    // 활성 작품 id는 그 작품 데이터를 불러올 때(loadData)만 바뀌므로 이것으로 불러왔는지 안다
    const loaded = isInitialized && activeProjectId === projectId;
    const sorted = useMemo(() => sortChapters(chapters), [chapters]);

    // 이미 불러온 작품 안에서 챕터를 옮겨 다닐 땐 첫 화면부터 바로 연다 (로딩 화면이 깜빡이지 않게)
    const [chapterId, setChapterId] = useState<number | null>(() => {
        const s = useEditorStore.getState();
        if (!s.isInitialized || s.activeProjectId !== projectId) return null;
        return sortChapters(s.chapters)[urlNumber - 1]?.id ?? null;
    });
    // 지금 chapterId가 어느 주소 번호에서 정해졌는지. 다르면 사용자가 다른 번호로 이동한 것
    const resolvedNumberRef = useRef(chapterId === null ? null : urlNumber);
    // 이번 화면에서 DB를 새로 읽었는지 (주소의 번호가 목차에 없을 때 한 번만 다시 읽는다)
    const refreshedRef = useRef(false);

    // 처음 열었거나, 다른 작품 로드(이전 화면의 늦은 로드, Drive 받기)가 덮어썼으면 다시 불러온다
    useEffect(() => {
        if (loaded) return;
        let cancelled = false;
        (async () => {
            if (!(await projectOps.get(projectId))) {
                if (!cancelled) router.replace(routes.home);
                return;
            }
            if (cancelled) return;
            refreshedRef.current = true;
            await loadData(projectId);
        })();
        return () => {
            cancelled = true;
        };
    }, [loaded, projectId, loadData, router]);

    useEffect(() => {
        if (!loaded) return;
        if (resolvedNumberRef.current !== urlNumber) {
            const target = sorted[urlNumber - 1];
            if (target?.id !== undefined) {
                resolvedNumberRef.current = urlNumber;
                setChapterId(target.id);
            } else if (!refreshedRef.current) {
                // 메모리가 낡았을 수 있다 (예: 작품 목록에서 챕터를 새로 만듦)
                refreshedRef.current = true;
                void loadData(projectId);
            } else {
                router.replace(routes.work(projectId));
            }
            return;
        }
        const index = sorted.findIndex((c) => c.id === chapterId);
        if (index === -1) {
            // 보던 챕터가 사라졌으면 그 자리를 이어받은 챕터로. 챕터가 하나도 안 남았으면
            // 그대로 두어 '챕터를 찾을 수 없습니다'와 목차(새 챕터 추가)를 보인다
            const successor = sorted[urlNumber - 1] ?? sorted.at(-1);
            if (successor?.id !== undefined) setChapterId(successor.id);
            return;
        }
        if (index + 1 !== urlNumber) {
            // 주소창만 고친다. Next 이동을 쓰면 에디터가 통째로 다시 그려져
            // 쓰던 AI 채팅·스크롤·열린 창이 사라진다
            resolvedNumberRef.current = index + 1;
            window.history.replaceState(
                null,
                "",
                routes.chapter(projectId, index + 1),
            );
        }
    }, [loaded, sorted, chapterId, urlNumber, projectId, loadData, router]);

    if (chapterId === null) {
        return (
            <div className="flex h-screen items-center justify-center bg-zinc-50 dark:bg-black">
                <p className="text-zinc-500">{t("home_loading")}</p>
            </div>
        );
    }

    return (
        <CurrentChapterProvider value={chapterId}>
            <ChapterLayout chapterId={chapterId} />
        </CurrentChapterProvider>
    );
}
