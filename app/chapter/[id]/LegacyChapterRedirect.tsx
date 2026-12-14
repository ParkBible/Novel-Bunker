"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { chapterOps } from "@/app/(shared)/db/operations";
import { useTranslation } from "@/app/(shared)/i18n/TranslationProvider";
import { routes } from "@/app/(shared)/routes";
import { chapterHref } from "@/app/(shared)/utils/chapterOrder";

interface LegacyChapterRedirectProps {
    chapterId: number;
}

// 예전 주소(/chapter/챕터id)로 들어오면 작품별 주소로 넘긴다 (북마크·열어 둔 탭 호환).
// 없는 챕터면 chapterHref가 작품 목록을 돌려준다
export function LegacyChapterRedirect({
    chapterId,
}: LegacyChapterRedirectProps) {
    const t = useTranslation();
    const router = useRouter();

    useEffect(() => {
        let cancelled = false;
        (async () => {
            let href: string = routes.home;
            try {
                const projectId = await chapterOps.getProjectId(chapterId);
                const chapters =
                    projectId !== undefined
                        ? await chapterOps.getAll(projectId)
                        : [];
                href = chapterHref(chapters, chapterId);
            } catch {
                // DB를 못 읽으면 로딩 화면에 멈춰 있지 않게 작품 목록으로
            }
            if (!cancelled) router.replace(href);
        })();
        return () => {
            cancelled = true;
        };
    }, [chapterId, router]);

    return (
        <div className="flex h-screen items-center justify-center bg-zinc-50 dark:bg-black">
            <p className="text-zinc-500">{t("home_loading")}</p>
        </div>
    );
}
