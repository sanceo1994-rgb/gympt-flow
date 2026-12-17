import { useEffect, useState } from "react";

/**
 * Temporary: compare display fonts on the /test2 landing draft. The choice
 * fills --landing-display, which the big headings and the former pixel-font
 * spots read. Remove once a font is chosen.
 */
const CDN = "https://fastly.jsdelivr.net/gh/projectnoonnu";
const FONT_FACES = `
@font-face { font-family: "KBO Dia Gothic"; src: url("${CDN}/noonfonts_2304-2@1.0/KBO-Dia-Gothic_bold.woff") format("woff"); font-weight: 700; font-display: swap; }
@font-face { font-family: "Giants"; src: url("${CDN}/noonfonts_2307-1@1.1/Giants-Bold.woff2") format("woff2"); font-weight: 700; font-display: swap; }
@font-face { font-family: "GmarketSans"; src: url("${CDN}/noonfonts_2001@1.1/GmarketSansBold.woff") format("woff"); font-weight: 700; font-display: swap; }
`;

const OPTIONS = [
  { key: "now", label: "지금(갈무리)", family: null },
  { key: "kbo", label: "KBO 다이아고딕", family: '"KBO Dia Gothic"' },
  { key: "giants", label: "자이언츠체", family: "Giants" },
  { key: "gmarket", label: "G마켓 산스", family: "GmarketSans" },
] as const;

type Key = (typeof OPTIONS)[number]["key"];
const STORAGE_KEY = "pickgympt-test2-font";

export function FontPicker() {
  const [choice, setChoice] = useState<Key>("now");

  useEffect(() => {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (OPTIONS.some((option) => option.key === saved)) setChoice(saved as Key);
  }, []);

  useEffect(() => {
    const family = OPTIONS.find((option) => option.key === choice)?.family;
    const root = document.documentElement;
    if (family) root.style.setProperty("--landing-display", family);
    else root.style.removeProperty("--landing-display");
    window.localStorage.setItem(STORAGE_KEY, choice);
    return () => {
      root.style.removeProperty("--landing-display");
    };
  }, [choice]);

  return (
    <>
      <style>{FONT_FACES}</style>
      <div
        role="radiogroup"
        aria-label="글꼴 비교"
        className="fixed bottom-4 left-1/2 z-[60] flex max-w-[calc(100vw-24px)] -translate-x-1/2 gap-1 overflow-x-auto rounded-full bg-[#21171C]/90 p-1 text-[13px] font-bold text-white shadow-[0_12px_32px_-8px_rgba(0,0,0,0.45)] backdrop-blur"
      >
        <span className="hidden shrink-0 items-center px-3 text-white/60 sm:flex">글꼴 비교</span>
        {OPTIONS.map((option) => (
          <button
            key={option.key}
            type="button"
            role="radio"
            aria-checked={choice === option.key}
            onClick={() => setChoice(option.key)}
            className={`h-9 shrink-0 rounded-full px-3.5 transition-colors ${
              choice === option.key ? "bg-[#DB0058]" : "hover:bg-white/10"
            }`}
            style={option.family ? { fontFamily: option.family } : undefined}
          >
            {option.label}
          </button>
        ))}
      </div>
    </>
  );
}
