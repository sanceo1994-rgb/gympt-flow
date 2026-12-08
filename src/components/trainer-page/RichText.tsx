import { useMemo } from "react";

import { parseRichText } from "@/lib/rich-text";
import { cn } from "@/lib/utils";

/** Shows a trainer's introduction. See src/lib/rich-text.ts for what is allowed. */
export function RichText({ value, className }: { value: string | null; className?: string }) {
  const blocks = useMemo(() => parseRichText(value), [value]);
  return (
    <div
      className={cn(
        "space-y-3 text-[17px] leading-[1.8] text-ink/85 break-keep [overflow-wrap:anywhere]",
        className,
      )}
    >
      {blocks.map((block, index) => {
        const runs = block.runs.map((run, runIndex) => (
          <span
            key={runIndex}
            className={cn(run.bold && "font-extrabold text-ink", run.underline && "underline underline-offset-4")}
            style={run.color ? { color: run.color } : undefined}
          >
            {run.text}
          </span>
        ));
        if (!runs.length) return <div key={index} className="h-2" aria-hidden />;
        return block.heading ? (
          <h3 key={index} className="pt-3 text-[22px] font-extrabold leading-snug text-ink first:pt-0">
            {runs}
          </h3>
        ) : (
          <p key={index}>{runs}</p>
        );
      })}
    </div>
  );
}
