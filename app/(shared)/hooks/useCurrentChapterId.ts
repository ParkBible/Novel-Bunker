"use client";

import { createContext, useContext } from "react";

// 에디터에서 지금 보고 있는 챕터 id. 주소의 번호는 목차 순서라 순서가 바뀌면
// 다른 챕터를 가리키므로, 화면 곳곳에서는 주소 대신 이 값을 쓴다. 에디터 밖에서는 null
const CurrentChapterContext = createContext<number | null>(null);

export const CurrentChapterProvider = CurrentChapterContext.Provider;

export function useCurrentChapterId(): number | null {
    return useContext(CurrentChapterContext);
}
