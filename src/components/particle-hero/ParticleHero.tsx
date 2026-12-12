import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";

import otterSprite from "@/assets/otter-particles.png";
import studentImage from "@/assets/role-student.png";
import trainerImage from "@/assets/role-trainer.png";
import { FloatingHeader } from "./FloatingHeader";
import { HowItWorks, createHowDriver } from "./HowItWorks";
import { LandingSections } from "./LandingSections";
import { MemberPick, createMemberDriver } from "./MemberPick";
import { startParticleScene } from "./particleScene";
import { BUTTON, HEADING, MUTED, PANEL, PIXEL_FONT, StartLink, clamp, smooth, span } from "./ui";

// 각 요소가 화면을 지나가는 스크롤 구간 [들어오기 시작, 다 나감].
// 이웃한 구간을 겹쳐서 멈추는 순간 없이 이어지게 한다.
// 수달의 움직임(particleScene.ts 의 createPoses)과 맞춰져 있다
type Range = readonly [number, number];
const HERO: Range = [-0.051, 0.051];
const CARD: Range = [0.036, 0.211];
const MEMBER: Range = [0.175, 0.636];
const TRAINER: Range = [0.629, 0.935];
const TABLE: Range = [0.905, 1.095];

const MESSAGE = "이번 주 가능한 시간을 골라주세요.";

const LESSONS = [
  ["월", 2],
  ["화", 1],
  ["수", 2],
  ["목", 2],
  ["금", 2],
  ["토", 2],
  ["일", 0],
] as const;

export function ParticleHero() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [unsupported, setUnsupported] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const track = trackRef.current;
    if (!canvas || !track) return;

    const items = Array.from(track.querySelectorAll<HTMLElement>("[data-range]")).map((element) => {
      const [from, to] = element.dataset.range!.split(",").map(Number);
      return {
        element,
        middle: (from + to) / 2,
        half: (to - from) / 2,
        depth: Number(element.dataset.depth ?? 1),
        sheet: element.dataset.sheet,
      };
    });
    const halves = Array.from(track.querySelectorAll<HTMLElement>("[data-split]")).map(
      (element) => ({ element, direction: Number(element.dataset.split) }),
    );
    const wide = window.matchMedia("(min-aspect-ratio: 11/10)");

    const driveMember = createMemberDriver(track);
    const driveHow = createHowDriver(track);
    const bars = Array.from(track.querySelectorAll<HTMLElement>("[data-lessons]"));
    const typed = track.querySelector<HTMLElement>("[data-typed]")!;

    const getProgress = () => {
      // 마지막 한 화면은 아래 내용이 장면 위로 덮이며 올라오는 구간이다
      const distance = track.offsetHeight - window.innerHeight * 2;
      return distance > 0 ? clamp(-track.getBoundingClientRect().top / distance) : 0;
    };

    const update = (progress: number) => {
      // 전체 화면이 카드로 줄었다가 다시 펼쳐진다
      const framed =
        smooth(span(progress, 0.007, 0.109)) * (1 - smooth(span(progress, 0.131, 0.24)));
      track.style.setProperty("--framed", String(framed));

      // 첫 문구는 좌우로 갈라지며 사라진다
      const apart = Math.pow(span(progress, 0, 0.087), 1.5);
      for (const { element, direction } of halves) {
        element.style.transform = `translateX(${(direction * apart * 110).toFixed(2)}vw)`;
        element.style.visibility = apart === 1 ? "hidden" : "visible";
      }

      // 카드 안의 막대와 문장은 스크롤에 맞춰 채워진다
      for (const bar of bars) {
        bar.style.transform = `scaleY(${smooth(span(progress, 0.065, 0.145)).toFixed(3)})`;
      }
      typed.textContent = MESSAGE.slice(
        0,
        Math.round(span(progress, 0.073, 0.153) * MESSAGE.length),
      );
      driveMember(span(progress, 0.22, 0.54));
      driveHow(span(progress, 0.666, 0.884));

      const swap = smooth(span(progress, 0.593, 0.68));
      for (const { element, middle, half, depth, sheet } of items) {
        // -1(아래에서 들어옴) → 0(제자리) → 1(위로 나감). 가운데에서도 천천히 흐른다
        const u = Math.max(-1, Math.min(1, (progress - middle) / half));
        const rush = Math.pow(u, 5);
        let x = 0;
        let y = -(u * 5 + rush * 68) * depth;
        let opacity = 1 - smooth(span(Math.abs(u), 0.72, 1));
        if (sheet && !wide.matches) {
          // 휴대폰: 회원 카드가 왼쪽으로 빠지며 트레이너 카드가 이어 들어온다
          const member = sheet === "member";
          x = (member ? -swap : 1 - swap) * 100;
          y = member ? (1 - smooth(span(u, -1, -0.7))) * 90 : smooth(span(u, 0.75, 1)) * 90;
          opacity = (member ? swap < 1 && u > -1 : swap > 0 && u < 1) ? 1 : 0;
        }
        element.style.opacity = opacity.toFixed(3);
        element.style.visibility = opacity < 0.02 ? "hidden" : "visible";
        element.style.transform = `translate3d(${x.toFixed(2)}vw, ${y.toFixed(2)}svh, 0)`;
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

  const pass = (range: Range, depth?: number) => ({
    "data-range": range.join(","),
    "data-depth": depth,
    style: range[0] > 0 ? { opacity: 0, visibility: "hidden" as const } : undefined,
  });

  return (
    <main data-landing className="bg-white text-[#21171C]">
      {/* 휴대폰 주소창이 접힐 때 장면 아래로 드러나는 띠도 같은 색으로 이어진다 */}
      <div
        ref={trackRef}
        className="relative h-[1300svh]"
        style={{
          backgroundColor:
            "color-mix(in srgb, #fff calc(min(1, var(--framed, 0) * 4) * 100%), #F6F0E7)",
        }}
      >
        <div className="sticky top-0 h-svh overflow-hidden bg-white">
          <div
            className="absolute inset-0 bg-[#F6F0E7] [--bottom:27] [--side:6] [--top:17] wide:[--bottom:22] wide:[--side:23] wide:[--top:15]"
            style={{
              clipPath:
                "inset(calc(var(--framed, 0) * var(--top) * 1%) calc(var(--framed, 0) * var(--side) * 1%) calc(var(--framed, 0) * var(--bottom) * 1%) round calc(var(--framed, 0) * 22px))",
            }}
          >
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_46%_52%_at_50%_72%,#FFD3E1_0%,#FBE3DF_42%,transparent_100%)]" />

            <div className="absolute inset-0">
              <h1
                aria-label="흩어진 시간이 꽉 찬 한 주로"
                className="absolute inset-x-6 top-[13svh] text-[13.2vw] leading-[1.16] wide:inset-x-[2.5vw] wide:top-[13svh] wide:text-[min(10vw,19svh)] wide:leading-[1.22] wide:[mask-image:linear-gradient(90deg,#000_34%,rgba(0,0,0,0.25)_46%,rgba(0,0,0,0.25)_54%,#000_66%)]"
                style={PIXEL_FONT}
              >
                <span className="flex gap-[0.4em] text-[#21171C]/85 wide:flex-row wide:justify-between">
                  <span data-split={-1}>흩어진</span>
                  <span data-split={1}>시간이</span>
                </span>
                <span className="flex gap-[0.4em] text-[#F5146E]/80 wide:flex-row wide:justify-between">
                  <span data-split={-1}>꽉 찬</span>
                  <span data-split={1}>한 주로</span>
                </span>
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
            {...pass(HERO)}
            className="absolute inset-x-6 bottom-[5svh] wide:inset-x-auto wide:left-[3vw]"
          >
            <p className="text-[19px] font-semibold leading-[1.4] tracking-[-0.02em] wide:text-[22px]">
              PT 일정, 이제 묻지 말고 모으세요.
              <br />
              <span className={MUTED}>시간표는 픽짐피티가 짜드려요.</span>
            </p>
          </div>

          {/* 카드로 줄어든 장면 */}
          <div
            {...pass(CARD, 0.15)}
            className="absolute inset-x-8 top-[20svh] text-center wide:top-[19svh]"
          >
            <h2 className={HEADING}>
              흩어진 시간을
              <br />
              <span className={MUTED}>한곳에 모아요.</span>
            </h2>
          </div>
          <div aria-hidden="true">
            <div
              {...pass(CARD, 1.5)}
              className="absolute left-[13vw] top-[21svh] hidden w-[14vw] wide:block"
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
              {...pass(CARD, 0.8)}
              className="absolute left-[9vw] top-[58svh] hidden w-[17vw] wide:block"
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
              {...pass(CARD, 1.25)}
              className="absolute right-[10vw] top-[27svh] hidden w-[18vw] wide:block"
            >
              <div className={`${PANEL} p-4`}>
                <p className="text-[13px] font-semibold">이번 주 수업</p>
                <div className="mt-4 flex h-[11svh] items-end gap-1.5">
                  {LESSONS.map(([day, lessons]) => (
                    <span
                      key={day}
                      data-lessons
                      className={`flex-1 origin-bottom rounded-[3px] ${day === "토" ? "bg-[#F5146E]" : "bg-[#F3C9B4]"}`}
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
              {...pass(CARD, 1.1)}
              className="absolute inset-x-[10vw] bottom-[15svh] wide:inset-x-auto wide:left-1/2 wide:bottom-[12svh] wide:-ml-[15vw] wide:w-[30vw]"
            >
              <div className={`${PANEL} p-4`}>
                <p className="h-[1.5em] text-[15px] font-medium">
                  <span data-typed />
                  <span className="ml-0.5 inline-block h-[1.1em] w-px translate-y-[0.2em] bg-[#21171C]" />
                </p>
                <div className="mt-5 flex items-center justify-between">
                  <span className={`text-[12px] ${MUTED}`}>회원 12명에게</span>
                  <span className="rounded-[7px] bg-[#21171C] px-3 py-1.5 text-[12px] font-bold text-white">
                    보내기
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* 오른쪽을 볼 때: 회원 */}
          <div
            {...pass(MEMBER)}
            data-sheet="member"
            className="absolute inset-x-0 bottom-0 rounded-t-[22px] bg-[#F6F0E7] px-5 pb-[72px] pt-5 wide:inset-x-auto wide:bottom-auto wide:rounded-none wide:bg-transparent wide:p-0 wide:right-[6vw] wide:top-[17svh] wide:w-[35vw]"
          >
            <MemberPick />
          </div>

          {/* 왼쪽을 볼 때: 트레이너 */}
          <div
            {...pass(TRAINER)}
            data-sheet="trainer"
            className="absolute inset-x-0 bottom-0 rounded-t-[22px] bg-[#F6F0E7] px-5 pb-[72px] pt-5 wide:inset-x-auto wide:bottom-auto wide:rounded-none wide:bg-transparent wide:p-0 wide:left-[6vw] wide:top-[11svh] wide:w-[40vw]"
          >
            <HowItWorks />
          </div>

          {/* 시간표 */}
          <div
            {...pass(TABLE)}
            className="absolute inset-x-6 bottom-[9svh] wide:inset-x-auto wide:bottom-auto wide:left-[6vw] wide:top-[34svh] wide:w-[36vw]"
          >
            <h2 className={HEADING}>
              카톡방을 뒤지던 일,
              <br />
              <span className={MUTED}>시간표 한 장이면 돼요.</span>
            </h2>
            <div className="mt-6 flex flex-wrap gap-2.5 text-[15px]">
              <StartLink className={`${BUTTON} h-12 px-6`}>무료로 시작하기</StartLink>
              <Link
                to="/demo/trainer"
                className={`${PANEL} inline-flex h-12 items-center px-5 font-bold hover:bg-[#F6F0E7]`}
              >
                미리 체험하기
              </Link>
            </div>
          </div>
        </div>
      </div>

      <LandingSections />

      <FloatingHeader />
    </main>
  );
}
