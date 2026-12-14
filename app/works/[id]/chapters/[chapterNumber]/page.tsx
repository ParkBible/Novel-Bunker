import { ChapterRoute } from "./ChapterRoute";

interface ChapterPageProps {
    params: Promise<{ id: string; chapterNumber: string }>;
}

export default async function ChapterPage({ params }: ChapterPageProps) {
    const { id, chapterNumber } = await params;
    const projectId = Number.parseInt(id, 10);
    const number = Number.parseInt(chapterNumber, 10);

    if (Number.isNaN(projectId) || Number.isNaN(number) || number < 1) {
        return (
            <div className="flex h-screen items-center justify-center bg-zinc-50 dark:bg-black">
                <p className="text-zinc-500">잘못된 챕터 주소입니다.</p>
            </div>
        );
    }

    // 작품이 바뀌면 새로 마운트한다. 같은 작품 안의 번호 변경은 ChapterRoute가 주소창을 보고 따라간다
    return (
        <ChapterRoute
            key={projectId}
            projectId={projectId}
            chapterNumber={number}
        />
    );
}
