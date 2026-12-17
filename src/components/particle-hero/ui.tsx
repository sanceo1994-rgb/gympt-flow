import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { useAuth } from "@/hooks/use-auth";

/** Giants (Lotte Giants, OFL) for the big landing headings; @font-face is in styles.css. */
export const DISPLAY_FONT = { fontFamily: "Giants, var(--font-sans)" };

export const PANEL = "rounded-[14px] bg-white shadow-[0_12px_32px_-12px_rgba(92,58,40,0.28)]";
export const HEADING =
  "[font-family:Giants,var(--font-sans)] text-[clamp(26px,3vw,46px)] font-semibold leading-[1.28] tracking-[-0.03em] text-[#21171C] [word-break:keep-all]";
export const WRAP = "mx-auto w-full max-w-[1180px] px-5 sm:px-6";
export const SECTION = "py-[clamp(88px,12vw,160px)]";
export const TITLE =
  "[font-family:Giants,var(--font-sans)] text-[clamp(30px,4.2vw,54px)] font-semibold leading-[1.22] tracking-[-0.035em] [word-break:keep-all]";
export const MUTED = "text-[#7A6A62]";
export const BUTTON =
  "inline-flex items-center justify-center rounded-[9px] bg-[#DB0058] font-bold text-white transition-colors hover:bg-[#B80049] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#21171C]";
export const BUTTON_LIGHT =
  "inline-flex items-center justify-center rounded-[9px] bg-white font-bold text-[#21171C] transition-colors hover:bg-[#F3EADF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#21171C]";

export const clamp = (value: number) => Math.min(1, Math.max(0, value));
export const smooth = (value: number) => value * value * (3 - 2 * value);
/** 전체 진행도에서 한 구간만 떼어 0~1로 바꾼다 */
export const span = (value: number, from: number, to: number) =>
  clamp((value - from) / (to - from));

export function StartLink({ className, children }: { className: string; children: ReactNode }) {
  const { user } = useAuth();
  return (
    <Link to={user ? "/profile" : "/login"} className={className}>
      {children}
    </Link>
  );
}
