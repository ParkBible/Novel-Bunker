"use client";

import { useCallback } from "react";
import { projectOps } from "../db/operations";
import { useEditorStore } from "../stores/editorStore";

/**
 * 에디터에서 Drive 받기·버전 복원으로 DB를 갈아끼운 뒤 다시 불러온다.
 * 보던 작품이 남아 있으면 그 작품을 다시 읽는다. 보던 챕터를 따라가거나, 사라진 챕터
 * 대신 그 자리를 이어받은 챕터를 여는 건 에디터 화면(ChapterRoute)이 한다.
 * 보던 작품이 사라졌으면 다른 작품을 불러 두면, 에디터 화면이 알아채고 작품 목록으로 보낸다.
 * (보던 챕터 id로 작품을 찾지 않는다 — 다른 기기 백업에선 같은 id가 다른 작품의 챕터일 수 있다)
 */
export function useReloadEditorAfterReplace() {
    const loadData = useEditorStore((s) => s.loadData);
    return useCallback(async () => {
        const { activeProjectId } = useEditorStore.getState();
        if (
            activeProjectId !== null &&
            (await projectOps.get(activeProjectId))
        ) {
            await loadData(activeProjectId);
        } else {
            await loadData();
        }
    }, [loadData]);
}
