// Formatting a trainer can use in their introduction. The stored HTML is never
// injected into a page: it is parsed into blocks here and rendered as React
// nodes, so anything outside this small set (tags, attributes, colors) is lost.

export const TEXT_COLORS = [
  { hex: "#db2777", label: "핑크" },
  { hex: "#2563eb", label: "파랑" },
  { hex: "#15803d", label: "초록" },
  { hex: "#c2410c", label: "주황" },
  { hex: "#7c3aed", label: "보라" },
] as const;

export type TextRun = { text: string; bold?: boolean; underline?: boolean; color?: string };
export type TextBlock = { heading: boolean; runs: TextRun[] };

type Marks = Omit<TextRun, "text">;

const BLOCK_TAGS = new Set(["P", "DIV", "LI", "UL", "OL", "BLOCKQUOTE"]);
const HEADING_TAGS = new Set(["H1", "H2", "H3", "H4"]);
const SKIPPED_TAGS = new Set(["SCRIPT", "STYLE", "TEMPLATE", "TITLE"]);

function allowedColor(value: string | null | undefined) {
  if (!value) return undefined;
  const rgb = value.match(/^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/);
  const hex = rgb
    ? `#${rgb
        .slice(1)
        .map((part) => Number(part).toString(16).padStart(2, "0"))
        .join("")}`
    : value.trim().toLowerCase();
  return TEXT_COLORS.some((color) => color.hex === hex) ? hex : undefined;
}

function marksOf(element: HTMLElement, inherited: Marks): Marks {
  const marks = { ...inherited };
  const { style, tagName } = element;
  if (tagName === "B" || tagName === "STRONG") marks.bold = true;
  if (tagName === "U") marks.underline = true;
  if (style.fontWeight) marks.bold = style.fontWeight === "bold" || Number(style.fontWeight) >= 600;
  if (style.textDecorationLine.includes("underline") || style.textDecoration.includes("underline")) {
    marks.underline = true;
  }
  // A color outside the list means "back to the default".
  const color = element.getAttribute("color") || style.color;
  if (color) marks.color = allowedColor(color);
  return marks;
}

export function blocksFromElement(root: HTMLElement): TextBlock[] {
  const blocks: TextBlock[] = [];
  let current: TextBlock | null = null;
  const close = () => {
    if (current) blocks.push(current);
    current = null;
  };

  const walk = (node: Node, marks: Marks, heading: boolean) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = (node.textContent ?? "").replace(/[​\r\n]/g, "");
      if (!text) return;
      current ??= { heading, runs: [] };
      current.runs.push({ ...marks, text });
      return;
    }
    if (!(node instanceof Element)) return;
    if (SKIPPED_TAGS.has(node.tagName)) return;
    if (node.tagName === "BR") {
      current ??= { heading, runs: [] };
      close();
      return;
    }
    const isHeading = HEADING_TAGS.has(node.tagName);
    const isBlock = isHeading || BLOCK_TAGS.has(node.tagName);
    if (isBlock) close();
    const nextMarks = marksOf(node as HTMLElement, marks);
    node.childNodes.forEach((child) => walk(child, nextMarks, heading || isHeading));
    if (isBlock) close();
  };

  root.childNodes.forEach((child) => walk(child, {}, false));
  close();

  const isEmpty = (block: TextBlock) => !block.runs.some((run) => run.text.trim());
  while (blocks.length && isEmpty(blocks[0])) blocks.shift();
  while (blocks.length && isEmpty(blocks[blocks.length - 1])) blocks.pop();
  return blocks;
}

/** Reads a stored introduction: formatted, or the plain text of older rows. */
export function parseRichText(value: string | null | undefined): TextBlock[] {
  if (!value?.trim()) return [];
  if (!/^<(p|h3)>/.test(value)) {
    return value
      .trim()
      .split(/\r?\n/)
      .map((text) => ({ heading: false, runs: text ? [{ text }] : [] }));
  }
  if (typeof DOMParser === "undefined") return [];
  return blocksFromElement(new DOMParser().parseFromString(value, "text/html").body);
}

const escapeHtml = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function serializeRichText(blocks: TextBlock[]) {
  return blocks
    .map(({ heading, runs }) => {
      const inner = runs
        .map((run) => {
          let html = escapeHtml(run.text);
          if (run.underline) html = `<u>${html}</u>`;
          if (run.bold) html = `<b>${html}</b>`;
          if (run.color) html = `<font color="${run.color}">${html}</font>`;
          return html;
        })
        .join("");
      const tag = heading ? "h3" : "p";
      return `<${tag}>${inner || "<br>"}</${tag}>`;
    })
    .join("");
}

export function richTextLength(blocks: TextBlock[]) {
  return blocks.reduce(
    (sum, block) => sum + block.runs.reduce((length, run) => length + run.text.length, 0),
    0,
  );
}
