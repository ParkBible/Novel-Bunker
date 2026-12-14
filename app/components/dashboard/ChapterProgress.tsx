"use client";

import { List } from "lucide-react";
import Link from "next/link";
import { useTranslation } from "@/app/(shared)/i18n/TranslationProvider";
import { useEditorStore } from "@/app/(shared)/stores/editorStore";
import { chapterHref } from "@/app/(shared)/utils/chapterOrder";
import { DashboardCard } from "./DashboardCard";
import { stripTags } from "./dashboardUtils";

export function ChapterProgress() {
    const t = useTranslation();
    const { chapters, scenes } = useEditorStore();

    const chapterStats = chapters
        .filter((c): c is typeof c & { id: number } => c.id != null)
        .map((chapter) => {
            const chapterScenes = scenes.filter(
                (s) => s.chapterId === chapter.id,
            );
            const charCount = chapterScenes.reduce(
                (sum, scene) =>
                    sum + stripTags(scene.content).replace(/\s/g, "").length,
                0,
            );
            return {
                id: chapter.id,
                title: chapter.title,
                sceneCount: chapterScenes.length,
                charCount,
            };
        });

    const maxCharCount = Math.max(...chapterStats.map((c) => c.charCount), 1);
    const totalChars = chapterStats.reduce((sum, c) => sum + c.charCount, 0);
    const totalWithSpaces = scenes.reduce(
        (sum, scene) => sum + stripTags(scene.content).length,
        0,
    );

    return (
        <DashboardCard
            title={t("chapterProgress_title")}
            icon={List}
            aside={t("chapterProgress_total", {
                chapters: chapters.length,
                scenes: scenes.length,
                chars: totalChars.toLocaleString(),
                withSpaces: totalWithSpaces.toLocaleString(),
            })}
        >
            <div className="space-y-3">
                {chapterStats.map((stat) => (
                    <Link
                        key={stat.id}
                        href={chapterHref(chapters, stat.id)}
                        className="block rounded-md p-2 transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-900"
                    >
                        <div className="mb-1 flex items-center justify-between text-sm">
                            <span className="font-medium text-zinc-900 dark:text-zinc-50">
                                {stat.title}
                            </span>
                            <span className="text-xs text-zinc-500">
                                {t("chapterProgress_sceneCount", {
                                    scenes: stat.sceneCount,
                                    chars: stat.charCount.toLocaleString(),
                                })}
                            </span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                            <div
                                className="h-full rounded-full bg-zinc-900 transition-all dark:bg-zinc-100"
                                style={{
                                    width: `${(stat.charCount / maxCharCount) * 100}%`,
                                }}
                            />
                        </div>
                    </Link>
                ))}
                {chapterStats.length === 0 && (
                    <p className="text-sm text-zinc-500">
                        {t("chapterProgress_empty")}
                    </p>
                )}
            </div>
        </DashboardCard>
    );
}
