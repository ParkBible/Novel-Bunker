"use client";

import Placeholder from "@tiptap/extension-placeholder";
import { Markdown } from "@tiptap/markdown";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useEffect, useRef } from "react";
import { useDraftValue } from "@/app/(shared)/hooks/useDraftValue";

interface MarkdownFieldProps {
    value: string;
    placeholder: string;
    onChange: (val: string) => void;
    className?: string;
    /** 입력이 멈춘 뒤 저장까지 기다리는 시간(ms) */
    delay?: number;
    /** 처음 그려질 때 커서를 끝에 두고 바로 입력하게 */
    autoFocus?: boolean;
    /** 포커스를 잃을 때 현재 마크다운과 함께 호출 */
    onBlur?: (markdown: string) => void;
}

/**
 * Jira처럼 입력 즉시 마크다운 서식이 적용되는 필드.
 * `# `·`- `·`1. `·`> `·`**굵게**` 등을 치면 바로 서식으로 바뀌고,
 * 저장은 마크다운 문자열로 한다 — 기존 평문 데이터·AI 프롬프트와 그대로 호환된다.
 */
export function MarkdownField({
    value,
    placeholder,
    onChange,
    className,
    delay,
    autoFocus = false,
    onBlur,
}: MarkdownFieldProps) {
    const { draft, handleChange, handleFocus, handleBlur } = useDraftValue(
        value,
        onChange,
        delay,
    );
    // 에디터가 마지막으로 내보낸(또는 주입받은) 마크다운. draft가 이와 다르면
    // 외부에서 값이 바뀐 것(Drive 동기화·버전 복원 등)이므로 에디터에 반영한다.
    const lastMarkdownRef = useRef(value);

    const editor = useEditor({
        immediatelyRender: false,
        extensions: [
            // 마크다운에 대응 문법이 없는 밑줄은 끄고, 블록 뒤에 자동으로 붙는
            // 빈 문단은 저장값에 `&nbsp;`로 새어 나가므로 끈다
            StarterKit.configure({ underline: false, trailingNode: false }),
            Placeholder.configure({ placeholder }),
            Markdown,
        ],
        content: value,
        contentType: "markdown",
        autofocus: autoFocus ? "end" : false,
        onUpdate: ({ editor }) => {
            // 다 지우면 빈 문단 하나가 남는데, 그대로 내보내면 `&nbsp;`가 저장돼
            // "비어 있음" 판정(빈 메모 숨김 등)이 깨진다
            const markdown = editor.isEmpty ? "" : editor.getMarkdown();
            lastMarkdownRef.current = markdown;
            handleChange(markdown);
        },
        onFocus: handleFocus,
        onBlur: () => {
            handleBlur();
            onBlur?.(lastMarkdownRef.current);
        },
        editorProps: {
            attributes: {
                class: `markdown-field ${className ?? ""}`,
            },
        },
    });

    useEffect(() => {
        if (!editor || draft === lastMarkdownRef.current) return;
        lastMarkdownRef.current = draft;
        // 바깥에서 바뀐 값은 되돌리기 기록에 남기지 않는다 — 남기면 Cmd+Z가
        // 다른 항목·복원 전 글을 되살려 그대로 저장해 버린다
        editor
            .chain()
            .setMeta("addToHistory", false)
            .setContent(draft, { contentType: "markdown", emitUpdate: false })
            .run();
    }, [editor, draft]);

    return <EditorContent editor={editor} />;
}
