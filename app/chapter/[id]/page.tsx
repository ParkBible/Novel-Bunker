import { redirect } from "next/navigation";
import { routes } from "@/app/(shared)/routes";
import { LegacyChapterRedirect } from "./LegacyChapterRedirect";

interface LegacyChapterPageProps {
    params: Promise<{ id: string }>;
}

// 챕터가 어느 작품의 몇 번째인지는 브라우저(IndexedDB)에만 있어 클라이언트에서 넘긴다
export default async function LegacyChapterPage({
    params,
}: LegacyChapterPageProps) {
    const { id } = await params;
    const chapterId = Number.parseInt(id, 10);
    if (Number.isNaN(chapterId)) redirect(routes.home);

    return <LegacyChapterRedirect chapterId={chapterId} />;
}
