import { Bold, Heading, Underline } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

import {
  TEXT_COLORS,
  blocksFromElement,
  parseRichText,
  richTextLength,
  serializeRichText,
} from "@/lib/rich-text";
import { cn } from "@/lib/utils";

const DEFAULT_COLOR = "#18181b";

type Props = {
  initialValue: string | null;
  onChange: (value: string | null, length: number) => void;
  maxLength: number;
  placeholder: string;
};

// The browser owns the editable text (React must not re-render it while Korean
// is being composed), so the stored value is only read when the editor opens.
export function RichTextEditor({ initialValue, onChange, maxLength, placeholder }: Props) {
  const editorRef = useRef<HTMLDivElement>(null);
  const [length, setLength] = useState(() => richTextLength(parseRichText(initialValue)));
  const [isBlank, setIsBlank] = useState(!initialValue);
  const [active, setActive] = useState({ bold: false, underline: false, heading: false });

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    editor.innerHTML = serializeRichText(parseRichText(initialValue));
    document.execCommand("defaultParagraphSeparator", false, "p");

    const readActive = () => {
      if (!editor.contains(document.getSelection()?.anchorNode ?? null)) return;
      setActive({
        bold: document.queryCommandState("bold"),
        underline: document.queryCommandState("underline"),
        heading: document.queryCommandValue("formatBlock").toLowerCase() === "h3",
      });
    };
    document.addEventListener("selectionchange", readActive);
    return () => document.removeEventListener("selectionchange", readActive);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const report = () => {
    const editor = editorRef.current;
    if (!editor) return;
    const blocks = blocksFromElement(editor);
    const nextLength = richTextLength(blocks);
    setLength(nextLength);
    setIsBlank(!editor.textContent && editor.children.length <= 1);
    onChange(blocks.length ? serializeRichText(blocks) : null, nextLength);
  };

  const run = (command: string, value?: string) => {
    editorRef.current?.focus();
    document.execCommand("styleWithCSS", false, "false");
    document.execCommand(command, false, value);
    report();
  };

  return (
    <div className="overflow-hidden rounded-2xl bg-surface-muted/70 transition focus-within:bg-white focus-within:ring-2 focus-within:ring-primary">
      <div
        role="toolbar"
        aria-label="글씨 꾸미기"
        className="flex flex-wrap items-center gap-1 px-2 pt-2"
      >
        <ToolButton
          label="큰 글씨"
          active={active.heading}
          onClick={() => run("formatBlock", active.heading ? "p" : "h3")}
        >
          <Heading className="h-4 w-4" />
        </ToolButton>
        <ToolButton label="굵게" active={active.bold} onClick={() => run("bold")}>
          <Bold className="h-4 w-4" />
        </ToolButton>
        <ToolButton label="밑줄" active={active.underline} onClick={() => run("underline")}>
          <Underline className="h-4 w-4" />
        </ToolButton>
        <span className="mx-1.5 h-5 w-px bg-black/10" aria-hidden />
        {[{ hex: DEFAULT_COLOR, label: "기본" }, ...TEXT_COLORS].map((color) => (
          <ToolButton
            key={color.hex}
            label={`글씨색 ${color.label}`}
            onClick={() => run("foreColor", color.hex)}
          >
            <span className="h-5 w-5 rounded-full" style={{ background: color.hex }} />
          </ToolButton>
        ))}
      </div>

      <div className="relative">
        {isBlank && (
          <p className="pointer-events-none absolute inset-x-4 top-3 whitespace-pre-line text-[16px] leading-[1.8] text-ink/40">
            {placeholder}
          </p>
        )}
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          aria-label="소개글"
          onInput={report}
          onPaste={(event) => {
            event.preventDefault();
            run("insertText", event.clipboardData.getData("text/plain"));
          }}
          onDrop={(event) => event.preventDefault()}
          className="max-h-[420px] min-h-[220px] overflow-y-auto px-4 py-3 text-left text-[16px] leading-[1.8] text-ink outline-none break-keep [overflow-wrap:anywhere] [&_b]:font-extrabold [&_h3]:py-1 [&_h3]:text-[21px] [&_h3]:font-extrabold [&_p]:min-h-[1.8em] [&_u]:underline-offset-4"
        />
      </div>
      <p
        className={cn(
          "px-4 pb-3 text-right text-[12px] tabular-nums",
          length > maxLength ? "font-bold text-destructive" : "text-ink/50",
        )}
      >
        {length.toLocaleString()} / {maxLength.toLocaleString()}자
      </p>
    </div>
  );
}

function ToolButton({
  label,
  active = false,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      // Keeps the text selection while the button is pressed.
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={cn(
        "grid h-10 w-10 place-items-center rounded-xl text-ink transition",
        active ? "bg-ink text-white" : "hover:bg-black/[0.06]",
      )}
    >
      {children}
    </button>
  );
}
