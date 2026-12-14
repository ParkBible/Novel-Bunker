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
import { useContentReplaceStore } from "@/app/(shared)/stores/contentReplaceStore";
import { useEditorStore } from "@/app/(shared)/stores/editorStore";
import { chapterHref } from "@/app/(shared)/utils/chapterOrder";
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
        setSelectedSceneId,
    } = useEditorStore();

    const [ready, setReady] = useState(false);
    const [stats, setStats] = useState<Record<number, WorkStats>>({});
    const [deleteTarget, setDeleteTarget] = useState<number | null>(null);

    // Drive에서 받은 내용으로 DB를 갈아끼우는 동안엔 작품을 열거나 고치지 못하게 한다
    // (그사이 고친 내용은 갈아끼우며 지워진다)
    const replacing = useContentReplaceStore((s) => s.replacingCount > 0);

    const mountedRef = useRef(true);
    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
        };
    }, []);

    // 작품 목록 + 카드 통계 로드. Drive에서 받은 뒤에도 다시 부르므로
    // 겹치면 차례로 돌려 늦게 끝난 옛 로드가 새 목록을 덮지 않게 한다
    const loadQueueRef = useRef<Promise<void>>(Promise.resolve());
    const loadGallery = useCallback(() => {
        const run = loadQueueRef.current.then(async () => {
            // 다른 화면으로 넘어갔으면 목록을 다시 읽지 않는다
            if (!mountedRef.current) return;
            const list = await loadProjects();
            setReady(true);
            const entries = await Promise.all(
                list.map(
                    async (p) =>
                        [p.id!, await projectOps.getStats(p.id!)] as const,
                ),
            );
            setStats(Object.fromEntries(entries));
        });
        loadQueueRef.current = run.catch(() => {});
        return run;
    }, [loadProjects]);

    useEffect(() => {
        void loadGallery();
    }, [loadGallery]);

    // Drive에서 받아 DB가 바뀐 뒤. 메모리에 작품 데이터가 있으면(에디터에서 넘어왔거나
    // 받는 사이 작품을 열었으면) 그것도 다시 읽는다. 백업에 기록된 활성 작품이 아니라
    // 지금 메모리의 활성 작품을 읽어야, 이 화면을 떠난 뒤 끝나도 열린 에디터가 엉뚱한 작품으로 바뀌지 않는다
    const reloadAfterReplace = useCallback(async () => {
        const { isInitialized, activeProjectId } = useEditorStore.getState();
        try {
            if (isInitialized && activeProjectId !== null) {
                await loadData(activeProjectId);
            }
        } finally {
            await loadGallery();
        }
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
        const chapterId = lastSceneChapter?.id ?? chapters[0]?.id;
        let href: string;
        if (chapterId !== undefined) {
            href = chapterHref(chapters, chapterId);
        } else {
            await chapterOps.create(projectId, "1장");
            href = routes.chapter(projectId, 1);
        }
        setSelectedSceneId(lastSceneChapter ? (lastScene?.id ?? null) : null);
        router.push(href);
    };

    const handleNewWork = async () => {
        const { projectId } = await addProject(t("gallery_newWorkDefault"));
        router.push(routes.chapter(projectId, 1));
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
                            disabled={replacing}
                            className="inline-flex items-center gap-2 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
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
                    <div
                        inert={replacing}
                        aria-busy={replacing}
                        className={`grid gap-4 transition-opacity sm:grid-cols-2 lg:grid-cols-3 ${replacing ? "opacity-50" : ""}`}
                    >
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
