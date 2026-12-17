"use client";

import { MarkdownField } from "@/app/(shared)/components/MarkdownField";
import { useTranslation } from "@/app/(shared)/i18n/TranslationProvider";

export function MemoSection({
    value,
    onSave,
}: {
    value: string;
    onSave: (memo: string) => Promise<void>;
}) {
    const t = useTranslation();

    return (
        <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-zinc-500">
                {t("memo_title")}
            </h3>
            <MarkdownField
                value={value}
                placeholder={t("memo_placeholder")}
                onChange={onSave}
                delay={500}
                className="min-h-24 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm leading-relaxed text-zinc-700 focus:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:focus:border-zinc-500"
            />
        </div>
    );
}
