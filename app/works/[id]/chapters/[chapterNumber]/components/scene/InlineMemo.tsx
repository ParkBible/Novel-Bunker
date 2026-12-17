"use client";

import { ChevronRight, StickyNote } from "lucide-react";
import { useEffect, useLayoutEffect, useState } from "react";
import { MarkdownField } from "@/app/(shared)/components/MarkdownField";
import { useTranslation } from "@/app/(shared)/i18n/TranslationProvider";

const COLLAPSED_KEY_PREFIX = "novelbunker:memoCollapsed:";

function readCollapsed(storageKey: string): boolean | null {
    try {
        const raw = localStorage.getItem(COLLAPSED_KEY_PREFIX + storageKey);
        return raw === null ? null : raw === "1";
    } catch {
        return null;
    }
}

function writeCollapsed(storageKey: string, collapsed: boolean) {
    try {
        localStorage.setItem(
            COLLAPSED_KEY_PREFIX + storageKey,
            collapsed ? "1" : "0",
        );
    } catch {
        // 저장 실패해도 접기 자체는 동작하면 된다
    }
}

/**
 * 접힌 메모 한 줄 미리보기 — 글이 있는 첫 줄에서 줄 앞 기호(>, #, -, 1., [ ])와
 * 굵게·취소선·코드 기호를 걷어낸다. 코드 펜스·구분선 줄은 건너뛴다.
 */
function memoPreview(markdown: string): string {
    for (const raw of markdown.split("\n")) {
        if (/^\s*(?:```|~~~|(?:[-*_]\s*){3,}$)/.test(raw)) continue;
        const line = raw
            .replace(/&nbsp;/g, " ")
            .replace(
                /^\s*(?:>\s*)*(?:#{1,6}\s+|[-*+]\s+(?:\[[ xX]\]\s+)?|\d+[.)]\s+)?/,
                "",
            )
            .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
            .replace(/(?<!\\)(?:\*\*|__|~~|`)/g, "")
            .replace(/\\([!-/:-@[-`{-~])/g, "$1")
            .trim();
        if (line) return line;
    }
    return "";
}

/**
 * 챕터/씬 상단에 항상 붙어 있는 메모. 버튼을 눌러 상세 패널을 열지 않아도 바로 보이도록.
 * 기본은 펼침이고, 접힘 상태는 항목별로 기억한다.
 * 설정집처럼 `# `·`- `·`**굵게**` 등을 치면 바로 서식으로 바뀐다 (저장은 마크다운 문자열).
 */
export function InlineMemo({
    value,
    onSave,
    storageKey,
    label,
    autoFocus = false,
    onBlur,
}: {
    value: string;
    onSave: (memo: string) => Promise<void>;
    storageKey: string;
    label: string;
    autoFocus?: boolean;
    /** 포커스를 잃을 때 현재 입력값과 함께 호출 (빈 메모를 닫는 용도) */
    onBlur?: (draft: string) => void;
}) {
    const t = useTranslation();
    // localStorage는 SSR에서 못 읽으므로 마운트 후 반영 (hydration 불일치 방지).
    // 읽기 전(null)엔 본문을 그리지 않는다 — 접어 둔 메모의 에디터를 만들었다 바로 버리지 않게
    const [collapsed, setCollapsed] = useState<boolean | null>(null);

    useLayoutEffect(() => {
        setCollapsed(readCollapsed(storageKey) ?? false);
    }, [storageKey]);

    // "메모 추가"로 막 연 경우 접혀 있던 기록이 있어도 펼친다 (포커스는 MarkdownField가)
    useEffect(() => {
        if (!autoFocus) return;
        setCollapsed(false);
        writeCollapsed(storageKey, false);
    }, [autoFocus, storageKey]);

    const toggle = () => {
        const next = !collapsed;
        setCollapsed(next);
        writeCollapsed(storageKey, next);
    };

    const preview = memoPreview(value);

    return (
        <div className="rounded-md border border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900/60">
            <button
                type="button"
                onClick={(e) => {
                    e.stopPropagation();
                    toggle();
                }}
                aria-expanded={!collapsed}
                title={collapsed ? t("memo_expand") : t("memo_collapse")}
                className="flex w-full min-w-0 items-center gap-1.5 px-2.5 py-1.5 text-left text-xs"
            >
                <ChevronRight
                    className={`h-3.5 w-3.5 shrink-0 text-zinc-400 transition-transform ${
                        collapsed ? "" : "rotate-90"
                    }`}
                />
                <StickyNote className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                <span className="shrink-0 font-medium text-zinc-500 dark:text-zinc-400">
                    {label}
                </span>
                {collapsed && preview && (
                    <span className="min-w-0 truncate text-zinc-400 dark:text-zinc-500">
                        {preview}
                    </span>
                )}
            </button>
            {collapsed === false && (
                // 씬 카드의 Enter/Space 선택 단축키가 메모 입력을 가로채지 않게
                // biome-ignore lint/a11y/noStaticElementInteractions: 키 이벤트 전파만 막는 래퍼
                <div onKeyDown={(e) => e.stopPropagation()}>
                    <MarkdownField
                        value={value}
                        placeholder={t("memo_placeholder")}
                        onChange={onSave}
                        delay={500}
                        autoFocus={autoFocus}
                        onBlur={onBlur}
                        className="max-h-52 min-h-15 overflow-y-auto border-t border-zinc-200 px-3 py-2 text-sm leading-relaxed text-zinc-700 dark:border-zinc-800 dark:text-zinc-300"
                    />
                </div>
            )}
        </div>
    );
}
