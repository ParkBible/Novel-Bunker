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

    // 주소가 바뀌면 새로 마운트해 그 번호의 챕터부터 다시 찾는다
    return (
        <ChapterRoute
            key={`${projectId}:${number}`}
            projectId={projectId}
            chapterNumber={number}
        />
    );
}
