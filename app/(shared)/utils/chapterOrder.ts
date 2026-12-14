import type { Chapter } from "../db/index";
import { routes } from "../routes";

// 챕터 주소의 번호는 id가 아니라 작품 목차에서의 순서(1부터)다.
// 목차와 같은 기준으로 세야 하므로, 순서 값이 같으면 먼저 만든(id가 작은) 챕터가 앞이다
export function sortChapters(chapters: Chapter[]): Chapter[] {
    return [...chapters].sort(
        (a, b) => a.order - b.order || (a.id ?? 0) - (b.id ?? 0),
    );
}

/**
 * 챕터 편집 주소. chapters는 그 챕터가 속한 작품의 챕터 전부여야 순서가 맞는다.
 * 목록에 없는 챕터(이미 지워짐)면 작품 목록으로 보낸다.
 */
export function chapterHref(chapters: Chapter[], chapterId: number): string {
    const sorted = sortChapters(chapters);
    const index = sorted.findIndex((c) => c.id === chapterId);
    if (index === -1) return routes.home;
    return routes.chapter(sorted[index].projectId, index + 1);
}
