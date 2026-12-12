import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import wordmark from "@/assets/pickgympt-wordmark.png";
import { BUTTON, PANEL, StartLink } from "./ui";

const LINK =
  "whitespace-nowrap rounded-[8px] px-2 py-2 transition-colors hover:bg-[#F6F0E7] focus-visible:outline-2 focus-visible:outline-[#21171C] sm:px-3.5";

/** PC에서는 조금만 내리면 짧아진다. 휴대폰은 좌우 여백이 없어 그대로 둔다 */
export function FloatingHeader() {
  const [long, setLong] = useState(true);

  useEffect(() => {
    const update = () => setLong(window.scrollY < 40);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

  const ease = "duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:duration-0";

  return (
    <header className="pointer-events-none fixed inset-x-0 top-3 z-40 flex justify-center px-2.5">
      <nav
        aria-label="주 메뉴"
        className={`${PANEL} pointer-events-auto flex w-full items-center justify-between text-[13px] font-semibold transition-[max-width,padding] sm:text-[14px] ${ease} ${
          long
            ? "max-w-[1080px] p-2 sm:p-2.5 sm:pl-5"
            : "max-w-[1080px] p-2 sm:max-w-[580px] sm:pl-4"
        }`}
      >
        <Link to="/" aria-label="픽짐피티 홈" className="shrink-0">
          <img
            src={wordmark}
            alt=""
            width={640}
            height={181}
            className={`w-auto transition-[height] ${ease} h-[22px] ${long ? "sm:h-[32px]" : "sm:h-[26px]"}`}
          />
        </Link>

        <div className="flex items-center gap-1 sm:gap-3">
          <div
            role="group"
            aria-label="화면 미리보기"
            className="relative flex items-center rounded-[10px] border border-dashed border-[#DB0058]/55 sm:gap-1 sm:px-1"
          >
            <span
              aria-hidden="true"
              className="absolute -top-[7px] left-1/2 -translate-x-1/2 whitespace-nowrap bg-white px-1 text-[10px] leading-[14px] text-[#B80049] sm:text-[11px]"
            >
              화면 미리보기
            </span>
            <Link to="/demo/trainer" className={LINK}>
              트레이너용
            </Link>
            <span aria-hidden="true" className="h-3 w-px bg-[#E9DDCF]" />
            <Link to="/demo/student" className={LINK}>
              학생용
            </Link>
          </div>
          <a href="#pricing" className={LINK}>
            구독제
          </a>
        </div>

        <StartLink
          className={`${BUTTON} shrink-0 whitespace-nowrap px-3 py-2.5 transition-[padding,background-color] ${ease} ${long ? "sm:px-6 sm:py-3" : "sm:px-4"}`}
        >
          시작하기
        </StartLink>
      </nav>
    </header>
  );
}
