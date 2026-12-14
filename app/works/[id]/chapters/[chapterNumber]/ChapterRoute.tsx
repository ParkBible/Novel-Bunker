"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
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
// (주소가 바뀌면 page에서 새로 마운트한다)
export function ChapterRoute({ projectId, chapterNumber }: ChapterRouteProps) {
    const t = useTranslation();
    const router = useRouter();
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
        return sortChapters(s.chapters)[chapterNumber - 1]?.id ?? null;
    });

    useEffect(() => {
        const s = useEditorStore.getState();
        if (s.isInitialized && s.activeProjectId === projectId) return;
        let cancelled = false;
        (async () => {
            await loadData(projectId);
            // 없는 작품이면 loadData가 다른 작품을 불러온다
            if (
                !cancelled &&
                useEditorStore.getState().activeProjectId !== projectId
            ) {
                router.replace(routes.home);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [projectId, loadData, router]);

    useEffect(() => {
        if (!loaded) return;
        const index = sorted.findIndex((c) => c.id === chapterId);
        if (index !== -1) {
            if (index + 1 !== chapterNumber) {
                router.replace(routes.chapter(projectId, index + 1));
            }
            return;
        }
        if (chapterId === null) {
            // 그 번호의 챕터가 없는 주소면 작품 개요로
            const target = sorted[chapterNumber - 1];
            if (target?.id !== undefined) setChapterId(target.id);
            else router.replace(routes.work(projectId));
            return;
        }
        // 보던 챕터가 사라졌으면 그 자리를 이어받은 챕터로. 챕터가 하나도 안 남았으면
        // 그대로 두어 '챕터를 찾을 수 없습니다'와 목차(새 챕터 추가)를 보인다
        const successor = sorted[chapterNumber - 1] ?? sorted.at(-1);
        if (successor?.id !== undefined) setChapterId(successor.id);
    }, [loaded, sorted, chapterId, chapterNumber, projectId, router]);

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
