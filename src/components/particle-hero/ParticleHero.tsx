import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";

import otterSprite from "@/assets/otter-particles.png";
import studentImage from "@/assets/role-student.png";
import trainerImage from "@/assets/role-trainer.png";
import { startParticleScene } from "./particleScene";

const PIXEL_FONT = { fontFamily: "Galmuri11, var(--font-sans)" };

// 각 요소가 보이는 스크롤 구간 [나타나기 시작, 다 보임, 사라지기 시작, 다 사라짐]
type Range = readonly [number, number, number, number];
const HERO: Range = [-1, 0, 0.05, 0.13];
const CARD: Range = [0.17, 0.23, 0.35, 0.41];
const CLOSE: Range = [0.46, 0.53, 0.62, 0.68];
const TABLE: Range = [0.84, 0.92, 2, 3];

const PANEL = "rounded-[14px] bg-white shadow-[0_12px_32px_-12px_rgba(92,58,40,0.28)]";
const HEADING =
  "text-[clamp(26px,3vw,46px)] font-semibold leading-[1.28] tracking-[-0.03em] text-[#21171C] [word-break:keep-all]";
const MUTED = "text-[#7A6A62]";
const BUTTON =
  "inline-flex items-center rounded-[9px] bg-[#DB0058] font-bold text-white transition-colors hover:bg-[#B80049] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#21171C]";

const LESSONS = [
  ["월", 2],
  ["화", 1],
  ["수", 2],
  ["목", 2],
  ["금", 2],
  ["토", 2],
  ["일", 0],
] as const;

const MEMBERS = [
  ["김민지", [1, 0, 1, 0, 1]],
  ["박준호", [0, 1, 0, 1, 0]],
  ["이서연", [1, 1, 0, 0, 1]],
  ["최도윤", [0, 0, 1, 1, 0]],
] as const;

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const smooth = (value: number) => value * value * (3 - 2 * value);

export function ParticleHero() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [unsupported, setUnsupported] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const track = trackRef.current;
    const stage = stageRef.current;
    if (!canvas || !track || !stage) return;

    const items = Array.from(track.querySelectorAll<HTMLElement>("[data-range]")).map(
      (element) => ({
        element,
        range: element.dataset.range!.split(",").map(Number),
        shift: Number(element.dataset.shift ?? 28),
      }),
    );

    const getProgress = () => {
      const distance = track.offsetHeight - window.innerHeight;
      return distance > 0 ? clamp(-track.getBoundingClientRect().top / distance) : 0;
    };

    const update = (progress: number) => {
      // 전체 화면이 카드로 줄었다가 다시 펼쳐진다
      const framed =
        smooth(clamp((progress - 0.06) / 0.14)) * (1 - smooth(clamp((progress - 0.37) / 0.12)));
      stage.style.setProperty("--framed", String(framed));

      for (const { element, range, shift } of items) {
        const [from, full, leave, gone] = range;
        const entering = smooth(clamp((progress - from) / (full - from)));
        const leaving = smooth(clamp((progress - leave) / (gone - leave)));
        const opacity = entering * (1 - leaving);
        element.style.opacity = String(opacity);
        element.style.visibility = opacity < 0.02 ? "hidden" : "visible";
        element.style.transform = `translateY(${((1 - entering) * shift - leaving * shift).toFixed(1)}px)`;
        element.style.filter =
          opacity > 0.99 ? "none" : `blur(${((1 - opacity) * 8).toFixed(1)}px)`;
      }
    };
    update(getProgress());

    let cancelled = false;
    let stop: (() => void) | null = null;

    // 입자를 못 그리는 기기에서도 문구는 스크롤에 맞춰 바뀐다
    const showStillImage = () => {
      if (cancelled) return;
      setUnsupported(true);
      const onScroll = () => update(getProgress());
      window.addEventListener("scroll", onScroll, { passive: true });
      stop = () => window.removeEventListener("scroll", onScroll);
    };

    const sprite = new Image();
    sprite.onload = () => {
      if (cancelled) return;
      stop = startParticleScene(canvas, {
        sprite,
        reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
        getProgress,
        onProgress: update,
      });
      if (!stop) showStillImage();
    };
    sprite.onerror = showStillImage;
    sprite.src = otterSprite;

    return () => {
      cancelled = true;
      stop?.();
    };
  }, []);

  const reveal = (range: Range, shift?: number) => ({
    "data-range": range.join(","),
    "data-shift": shift,
    style: range[1] > 0 ? { opacity: 0, visibility: "hidden" as const } : undefined,
  });

  return (
    <main ref={trackRef} className="relative h-[640svh] bg-white text-[#21171C]">
      <div className="fixed inset-0 overflow-hidden bg-white">
        <div
          ref={stageRef}
          className="absolute inset-0 bg-[#F6F0E7] [--bottom:27] [--side:6] [--top:17] [@media(min-aspect-ratio:11/10)]:[--bottom:22] [@media(min-aspect-ratio:11/10)]:[--side:23] [@media(min-aspect-ratio:11/10)]:[--top:15]"
          style={{
            clipPath:
              "inset(calc(var(--framed, 0) * var(--top) * 1%) calc(var(--framed, 0) * var(--side) * 1%) calc(var(--framed, 0) * var(--bottom) * 1%) round calc(var(--framed, 0) * 22px))",
          }}
        >
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_46%_52%_at_50%_72%,#FFD3E1_0%,#FBE3DF_42%,transparent_100%)]" />

          <div {...reveal(HERO)} className="absolute inset-0">
            <h1
              aria-label="일정은 픽짐피티"
              className="absolute inset-x-6 top-[12svh] flex flex-col text-[17vw] leading-[1.12] text-[#21171C] [@media(min-aspect-ratio:11/10)]:inset-x-[3vw] [@media(min-aspect-ratio:11/10)]:top-[25svh] [@media(min-aspect-ratio:11/10)]:flex-row [@media(min-aspect-ratio:11/10)]:justify-between [@media(min-aspect-ratio:11/10)]:text-[8.3vw] [@media(min-aspect-ratio:11/10)]:leading-none"
              style={PIXEL_FONT}
            >
              <span>일정은</span>
              <span>픽짐피티</span>
            </h1>
          </div>

          {unsupported && (
            <img
              src={trainerImage}
              alt=""
              className="absolute bottom-0 left-1/2 h-[70svh] w-auto max-w-none -translate-x-1/2"
            />
          )}
          <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 h-full w-full" />
        </div>

        <div
          {...reveal(HERO)}
          className="absolute inset-x-6 bottom-[5svh] [@media(min-aspect-ratio:11/10)]:inset-x-auto [@media(min-aspect-ratio:11/10)]:left-[3vw]"
        >
          <p className="text-[19px] font-semibold leading-[1.4] tracking-[-0.02em] [@media(min-aspect-ratio:11/10)]:text-[22px]">
            회원은 가능한 시간만 고르고,
            <br />
            <span className={MUTED}>시간표는 픽짐피티가 만들어요.</span>
          </p>
        </div>

        {/* 카드로 줄어든 장면 */}
        <div
          {...reveal(CARD)}
          className="absolute inset-x-8 top-[20svh] text-center [@media(min-aspect-ratio:11/10)]:top-[19svh]"
        >
          <h2 className={HEADING}>
            흩어진 시간을
            <br />
            <span className={MUTED}>한곳에 모아요.</span>
          </h2>
        </div>
        <div aria-hidden="true">
          <div
            {...reveal(CARD, 70)}
            className="absolute left-[13vw] top-[21svh] hidden w-[14vw] [@media(min-aspect-ratio:11/10)]:block"
          >
            <div className={`${PANEL} overflow-hidden p-2`}>
              <img
                src={studentImage}
                alt=""
                className="aspect-[4/3] w-full rounded-[9px] bg-[#FFE3EC] object-cover object-top"
              />
              <p className="flex justify-between px-1.5 pb-1 pt-2.5 text-[13px] font-semibold">
                회원 <span className={MUTED}>12명</span>
              </p>
            </div>
          </div>
          <div
            {...reveal(CARD, 130)}
            className="absolute left-[9vw] top-[58svh] hidden w-[17vw] [@media(min-aspect-ratio:11/10)]:block"
          >
            <div className={`${PANEL} p-4`}>
              <p className="text-[13px] font-semibold">김민지 님이 고른 시간</p>
              <p className="mt-3 flex flex-wrap gap-1.5 text-[12px] font-semibold">
                {["월 10:00", "수 19:00", "금 20:00"].map((time) => (
                  <span
                    key={time}
                    className="rounded-[6px] bg-[#FFE3EC] px-2 py-1 tabular-nums text-[#B80049]"
                  >
                    {time}
                  </span>
                ))}
              </p>
            </div>
          </div>
          <div
            {...reveal(CARD, 100)}
            className="absolute right-[10vw] top-[27svh] hidden w-[18vw] [@media(min-aspect-ratio:11/10)]:block"
          >
            <div className={`${PANEL} p-4`}>
              <p className="text-[13px] font-semibold">이번 주 수업</p>
              <div className="mt-4 flex h-[11svh] items-end gap-1.5">
                {LESSONS.map(([day, lessons]) => (
                  <span
                    key={day}
                    className={`flex-1 rounded-[3px] ${day === "토" ? "bg-[#F5146E]" : "bg-[#F3C9B4]"}`}
                    style={{ height: `${6 + lessons * 47}%` }}
                  />
                ))}
              </div>
              <p className={`mt-2 flex gap-1.5 text-center text-[11px] ${MUTED}`}>
                {LESSONS.map(([day]) => (
                  <span key={day} className="flex-1">
                    {day}
                  </span>
                ))}
              </p>
            </div>
          </div>
          <div
            {...reveal(CARD, 60)}
            className="absolute inset-x-[10vw] bottom-[15svh] [@media(min-aspect-ratio:11/10)]:inset-x-auto [@media(min-aspect-ratio:11/10)]:left-1/2 [@media(min-aspect-ratio:11/10)]:bottom-[12svh] [@media(min-aspect-ratio:11/10)]:-ml-[15vw] [@media(min-aspect-ratio:11/10)]:w-[30vw]"
          >
            <div className={`${PANEL} p-4`}>
              <p className="text-[15px] font-medium">이번 주 가능한 시간을 골라주세요.</p>
              <div className="mt-5 flex items-center justify-between">
                <span className={`text-[12px] ${MUTED}`}>회원 12명에게</span>
                <span className="rounded-[7px] bg-[#21171C] px-3 py-1.5 text-[12px] font-bold text-white">
                  보내기
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* 얼굴 클로즈업 */}
        <div
          {...reveal(CLOSE, 60)}
          className="absolute inset-x-5 bottom-[4svh] [@media(min-aspect-ratio:11/10)]:inset-x-auto [@media(min-aspect-ratio:11/10)]:bottom-auto [@media(min-aspect-ratio:11/10)]:right-[6vw] [@media(min-aspect-ratio:11/10)]:top-[20svh] [@media(min-aspect-ratio:11/10)]:w-[34vw]"
        >
          <div className="rounded-[18px] bg-white p-5 [@media(min-aspect-ratio:11/10)]:rounded-none [@media(min-aspect-ratio:11/10)]:bg-transparent [@media(min-aspect-ratio:11/10)]:p-0">
            <h2 className={HEADING}>
              누가 언제 되는지,
              <br />
              <span className={MUTED}>다시 묻지 않아도 돼요.</span>
            </h2>
            <div className="mt-5 rounded-[14px] bg-[#FBF7F1] p-4 [@media(min-aspect-ratio:11/10)]:mt-8 [@media(min-aspect-ratio:11/10)]:bg-white [@media(min-aspect-ratio:11/10)]:p-6">
              <div className="grid grid-cols-[4.2em_repeat(5,1fr)] items-center gap-1.5 text-[13px] [@media(min-aspect-ratio:11/10)]:gap-2 [@media(min-aspect-ratio:11/10)]:text-[14px]">
                <span className="font-semibold">가능 시간</span>
                {["월", "화", "수", "목", "금"].map((day) => (
                  <span key={day} className={`text-center ${MUTED}`}>
                    {day}
                  </span>
                ))}
                {MEMBERS.map(([name, days]) => (
                  <div key={name} className="contents">
                    <span>{name}</span>
                    {days.map((open, i) => (
                      <span
                        key={i}
                        className={`h-7 rounded-[5px] [@media(min-aspect-ratio:11/10)]:h-9 ${open ? "bg-[#F5146E]" : "bg-[#F1E8DC]"}`}
                      />
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* 시간표 */}
        <div
          {...reveal(TABLE)}
          className="absolute inset-x-6 bottom-[9svh] [@media(min-aspect-ratio:11/10)]:inset-x-auto [@media(min-aspect-ratio:11/10)]:bottom-auto [@media(min-aspect-ratio:11/10)]:left-[6vw] [@media(min-aspect-ratio:11/10)]:top-[34svh] [@media(min-aspect-ratio:11/10)]:w-[36vw]"
        >
          <h2 className={HEADING}>
            그리고,
            <br />
            하나의 시간표로.
          </h2>
          <p
            className={`mt-4 max-w-[30ch] text-[16px] leading-relaxed [word-break:keep-all] ${MUTED}`}
          >
            겹치는 시간은 피하고, 가장 많은 수업이 들어가도록 맞춰요.
          </p>
          <Link to="/login" className={`${BUTTON} mt-7 h-12 px-6 text-[15px]`}>
            시간표 만들기
          </Link>
        </div>

        <header className="absolute inset-x-0 top-3 flex justify-center">
          <nav className={`${PANEL} flex items-center gap-1 p-1.5 text-[13px] font-semibold`}>
            <img
              src="/pickgympt-touch-transparent.png"
              alt=""
              className="ml-1.5 h-6 w-6 object-contain"
            />
            <span className="ml-1 mr-6 [@media(min-aspect-ratio:11/10)]:mr-16">픽짐피티</span>
            <Link to="/login" className="rounded-[9px] px-3 py-2 hover:bg-[#F6F0E7]">
              로그인
            </Link>
            <Link to="/login" className={`${BUTTON} px-3.5 py-2`}>
              시작하기
            </Link>
          </nav>
        </header>
      </div>
    </main>
  );
}
