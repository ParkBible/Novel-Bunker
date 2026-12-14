"use client";

import {
    closestCenter,
    DndContext,
    type DragEndEvent,
    KeyboardSensor,
    PointerSensor,
    useSensor,
    useSensors,
} from "@dnd-kit/core";
import { restrictToVerticalAxis } from "@dnd-kit/modifiers";
import {
    SortableContext,
    sortableKeyboardCoordinates,
    verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { Download, History } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { DriveSync } from "@/app/(shared)/components/DriveSync";
import { useCurrentChapterId } from "@/app/(shared)/hooks/useCurrentChapterId";
import { useTranslation } from "@/app/(shared)/i18n/TranslationProvider";
import { useEditorStore } from "@/app/(shared)/stores/editorStore";
import { chapterHref, sortChapters } from "@/app/(shared)/utils/chapterOrder";
import { CharacterSummaryContent } from "@/app/components/dashboard/CharacterSummary";
import { ChapterItem } from "./ChapterItem";
import { ExportModal } from "./ExportModal";
import { LoreSection } from "./LoreSection";
import { NovelTitleHeader } from "./NovelTitleHeader";
import { TreeSection } from "./TreeSection";
import { VersionHistoryModal } from "./VersionHistoryModal";

interface TreePanelProps {
    onSceneSelect?: () => void;
}

export function TreePanel({ onSceneSelect }: TreePanelProps) {
    const router = useRouter();
    const t = useTranslation();
    const {
        chapters,
        scenes,
        selectedSceneId,
        setSelectedSceneId,
        expandedChapterIds,
        toggleExpandedChapter,
        setDetailPanel,
        deleteChapter,
        deleteScene,
        novelTitle,
        updateNovelTitle,
        updateChapterTitle,
        reorderChapters,
        reorderScenes,
        addChapter,
    } = useEditorStore();

    const [showVersions, setShowVersions] = useState(false);
    const [showExport, setShowExport] = useState(false);

    const chapterSensors = useSensors(
        useSensor(PointerSensor, {
            activationConstraint: { distance: 5 },
        }),
        useSensor(KeyboardSensor, {
            coordinateGetter: sortableKeyboardCoordinates,
        }),
    );

    const handleChapterDragEnd = (event: DragEndEvent) => {
        const { active, over } = event;
        if (over && active.id !== over.id) {
            reorderChapters(active.id as number, over.id as number);
        }
    };

    const sortedChapters = useMemo(
        () => sortChapters(chapters.filter((c) => c.id != null)),
        [chapters],
    );

    const currentChapterId = useCurrentChapterId();

    const handleAddChapter = async () => {
        const newChapterId = await addChapter(`챕터 ${chapters.length + 1}`);
        router.push(
            chapterHref(useEditorStore.getState().chapters, newChapterId),
        );
    };

    const handleChapterClick = (chapterId: number) => {
        setSelectedSceneId(null);
        router.push(chapterHref(chapters, chapterId));
    };

    const handleSceneClick = (sceneId: number, chapterId: number) => {
        setSelectedSceneId(sceneId);
        onSceneSelect?.();

        if (currentChapterId !== chapterId) {
            router.push(chapterHref(chapters, chapterId));
        }
    };

    return (
        <div className="flex h-full flex-col gap-3 border-r border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
            <NovelTitleHeader
                title={novelTitle}
                onTitleUpdate={updateNovelTitle}
                onAddChapter={handleAddChapter}
            />

            <div className="flex flex-1 flex-col gap-3 overflow-y-auto">
                <TreeSection
                    title={t("tree_chapters")}
                    className="flex flex-col gap-2 px-2 pb-2"
                >
                    <DndContext
                        sensors={chapterSensors}
                        collisionDetection={closestCenter}
                        modifiers={[restrictToVerticalAxis]}
                        onDragEnd={handleChapterDragEnd}
                    >
                        <SortableContext
                            items={sortedChapters.map((c) => c.id!)}
                            strategy={verticalListSortingStrategy}
                        >
                            {sortedChapters.map((chapter) => {
                                const chapterScenes = scenes.filter(
                                    (s) => s.chapterId === chapter.id,
                                );

                                const isExpanded = chapter.id
                                    ? expandedChapterIds.has(chapter.id)
                                    : false;

                                return (
                                    <ChapterItem
                                        key={chapter.id}
                                        chapter={chapter}
                                        scenes={chapterScenes}
                                        isExpanded={isExpanded}
                                        isCurrentChapter={
                                            currentChapterId === chapter.id
                                        }
                                        selectedSceneId={selectedSceneId}
                                        onToggle={() =>
                                            chapter.id &&
                                            toggleExpandedChapter(chapter.id)
                                        }
                                        onClick={() =>
                                            chapter.id &&
                                            handleChapterClick(chapter.id)
                                        }
                                        onTitleUpdate={(title) =>
                                            chapter.id &&
                                            updateChapterTitle(
                                                chapter.id,
                                                title,
                                            )
                                        }
                                        onMemo={() =>
                                            chapter.id &&
                                            setDetailPanel({
                                                type: "chapter",
                                                chapterId: chapter.id,
                                            })
                                        }
                                        onDelete={() =>
                                            chapter.id &&
                                            deleteChapter(chapter.id)
                                        }
                                        onSceneSelect={(sceneId) =>
                                            chapter.id &&
                                            handleSceneClick(
                                                sceneId,
                                                chapter.id,
                                            )
                                        }
                                        onSceneDelete={deleteScene}
                                        onSceneReorder={(activeId, overId) =>
                                            chapter.id &&
                                            reorderScenes(
                                                chapter.id,
                                                activeId,
                                                overId,
                                            )
                                        }
                                    />
                                );
                            })}
                        </SortableContext>
                    </DndContext>
                </TreeSection>

                <TreeSection
                    title={t("tree_characters")}
                    className="px-2 pb-2 flex flex-col gap-2"
                >
                    <div className="px-2 pt-1">
                        <CharacterSummaryContent />
                    </div>
                </TreeSection>

                <TreeSection
                    title={t("tree_lore")}
                    className="flex flex-col gap-2 px-2 pb-2"
                >
                    <div className="px-2 pt-1">
                        <LoreSection />
                    </div>
                </TreeSection>
            </div>

            <div className="flex gap-1.5 border-t border-zinc-200 px-3 py-2 dark:border-zinc-800">
                <button
                    type="button"
                    onClick={() => setShowVersions(true)}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded px-2 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
                    title={t("version_title")}
                >
                    <History className="size-3.5" />
                    {t("version_open")}
                </button>
                <button
                    type="button"
                    onClick={() => setShowExport(true)}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded px-2 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
                    title={t("export_title")}
                >
                    <Download className="size-3.5" />
                    {t("export_open")}
                </button>
            </div>

            <DriveSync />

            {showVersions && (
                <VersionHistoryModal onClose={() => setShowVersions(false)} />
            )}

            {showExport && <ExportModal onClose={() => setShowExport(false)} />}
        </div>
    );
}
