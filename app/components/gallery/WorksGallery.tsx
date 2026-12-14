"use client";

import { LayoutGrid, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ConfirmDialog } from "@/app/(shared)/components/ConfirmDialog";
import { DriveSync } from "@/app/(shared)/components/DriveSync";
import { ThemeToggle } from "@/app/(shared)/components/ThemeToggle";
import { chapterOps, projectOps, sceneOps } from "@/app/(shared)/db/operations";
import { useTranslation } from "@/app/(shared)/i18n/TranslationProvider";
import { HUB_URL, routes } from "@/app/(shared)/routes";
import { useEditorStore } from "@/app/(shared)/stores/editorStore";
import { recentScenes } from "../dashboard/dashboardUtils";
import { WorkCard, type WorkStats } from "./WorkCard";

export function WorksGallery() {
    const t = useTranslation();
    const router = useRouter();
    const {
        projects,
        loadProjects,
        loadData,
        addProject,
        renameProject,
        deleteProject,
        setActiveProject,
        setSelectedSceneId,
    } = useEditorStore();

    const [ready, setReady] = useState(false);
    const [stats, setStats] = useState<Record<number, WorkStats>>({});
    const [deleteTarget, setDeleteTarget] = useState<number | null>(null);

    // 작품 목록 + 카드 통계 로드. Drive에서 받은 뒤에도 다시 부르므로
    // 겹쳐 돌면 마지막에 시작한 로드만 반영한다
    const loadSeqRef = useRef(0);
    const loadGallery = useCallback(async () => {
        const seq = ++loadSeqRef.current;
        const list = await loadProjects();
        if (seq !== loadSeqRef.current) return;
        setReady(true);
        const entries = await Promise.all(
            list.map(
                async (p) => [p.id!, await projectOps.getStats(p.id!)] as const,
            ),
        );
        if (seq === loadSeqRef.current) setStats(Object.fromEntries(entries));
    }, [loadProjects]);

    useEffect(() => {
        void loadGallery();
    }, [loadGallery]);

    // Drive에서 받아 DB가 바뀐 뒤. 에디터에서 넘어왔으면 메모리에 남은 작품 데이터도
    // 다시 읽는다 — 안 그러면 그 작품을 다시 열 때 받기 전 내용이 그대로 보인다
    const reloadAfterReplace = useCallback(async () => {
        if (useEditorStore.getState().isInitialized) await loadData();
        await loadGallery();
    }, [loadData, loadGallery]);

    // 마지막으로 고친 씬이 있으면 그 자리로 연다 (대시보드 '이어 쓰기'와 같은 기준)
    const openProject = async (projectId: number) => {
        const [chapters, scenes] = await Promise.all([
            chapterOps.getAll(projectId),
            sceneOps.getAll(projectId),
        ]);
        const lastScene = recentScenes(scenes, 1)[0];
        const lastSceneChapter = chapters.find(
            (c) => c.id === lastScene?.chapterId,
        );
        let chapterId = lastSceneChapter?.id ?? chapters[0]?.id;
        if (chapterId === undefined) {
            chapterId = await chapterOps.create(projectId, "1장");
        }
        setSelectedSceneId(lastSceneChapter ? (lastScene?.id ?? null) : null);
        await setActiveProject(projectId);
        router.push(routes.chapter(chapterId));
    };

    const handleNewWork = async () => {
        const { projectId, firstChapterId } = await addProject(
            t("gallery_newWorkDefault"),
        );
        await setActiveProject(projectId);
        router.push(routes.chapter(firstChapterId));
    };

    const sorted = [...projects].sort((a, b) => a.order - b.order);

    return (
        <div className="min-h-screen bg-zinc-50 dark:bg-black">
            <div className="mx-auto max-w-5xl space-y-6 px-6 py-10">
                <div className="flex items-center justify-between">
                    <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">
                        {t("gallery_title")}
                    </h1>
                    <div className="flex items-center gap-2">
                        <ThemeToggle />
                        <a
                            href={HUB_URL}
                            className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-zinc-600 transition-colors hover:bg-zinc-200 dark:text-zinc-400 dark:hover:bg-zinc-800"
                        >
                            <LayoutGrid className="h-4 w-4" />
                            {t("gallery_hub")}
                        </a>
                        <button
                            type="button"
                            onClick={handleNewWork}
                            className="inline-flex items-center gap-2 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
                        >
                            <Plus className="h-4 w-4" />
                            {t("gallery_newWork")}
                        </button>
                    </div>
                </div>

                {/* Drive 백업은 모든 작품을 한 파일로 다루므로 목록에서 바로 올리고 받는다 */}
                <DriveSync
                    reloadAfterReplace={reloadAfterReplace}
                    className="rounded-xl border border-zinc-200 bg-white px-4 py-3 sm:max-w-sm dark:border-zinc-800 dark:bg-zinc-950"
                />

                {ready && sorted.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-zinc-300 py-16 text-center text-sm text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
                        {t("gallery_empty")}
                    </p>
                ) : (
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {sorted.map((p) => (
                            <WorkCard
                                key={p.id}
                                project={p}
                                stats={stats[p.id!]}
                                onOpen={() => openProject(p.id!)}
                                onOpenOverview={() =>
                                    router.push(routes.work(p.id!))
                                }
                                onRename={(title) =>
                                    renameProject(p.id!, title)
                                }
                                onDelete={() => setDeleteTarget(p.id!)}
                            />
                        ))}
                        {/* 새 작품 추가 타일 */}
                        <button
                            type="button"
                            onClick={handleNewWork}
                            className="flex min-h-[9rem] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-300 text-zinc-400 transition-colors hover:border-zinc-400 hover:text-zinc-600 dark:border-zinc-700 dark:hover:border-zinc-500 dark:hover:text-zinc-300"
                        >
                            <Plus className="h-6 w-6" />
                            <span className="text-sm">
                                {t("gallery_newWork")}
                            </span>
                        </button>
                    </div>
                )}
            </div>

            {deleteTarget !== null && (
                <ConfirmDialog
                    message={t("gallery_deleteConfirm")}
                    onConfirm={async () => {
                        const id = deleteTarget;
                        setDeleteTarget(null);
                        await deleteProject(id);
                        setStats((prev) => {
                            const next = { ...prev };
                            delete next[id];
                            return next;
                        });
                    }}
                    onCancel={() => setDeleteTarget(null)}
                />
            )}
        </div>
    );
}
