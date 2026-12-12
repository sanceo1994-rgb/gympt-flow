import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";

import studentImage from "@/assets/role-student.png";
import trainerImage from "@/assets/role-trainer.png";
import { LegalLinks } from "@/components/LegalLinks";
import { Reveal } from "@/components/Reveal";
import { REFERRAL, won } from "@/lib/referral";
import { Benefits } from "./Benefits";
import { Pricing } from "./Pricing";
import { TryPicking } from "./TryPicking";
import {
  BUTTON,
  BUTTON_LIGHT,
  MUTED,
  PIXEL_FONT,
  SECTION,
  StartLink,
  TITLE,
  WRAP,
  clamp,
} from "./ui";
import { ramp, useScrollVars } from "./useScrollVars";

export function LandingSections() {
  const rootRef = useRef<HTMLDivElement>(null);
  useScrollVars(rootRef);

  return (
    // 고정된 장면 위로 한 장이 덮이듯 올라온다
    <div
      ref={rootRef}
      className="relative z-10 -mt-[100svh] overflow-clip rounded-t-[clamp(28px,4vw,56px)] bg-white shadow-[0_-30px_60px_-30px_rgba(92,58,40,0.25)]"
    >
      <Story />
      <Ribbon />
      <Benefits />
      <TimeCost />
      <Fairness />
      <Demo />
      <Pricing />
      <Invite />
      <Questions />
      <Closing />
    </div>
  );
}

const STORY =
  "매주 일요일 밤, 카톡으로 한 명씩 시간을 묻고, 겹치면 다시 묻고, 선착순에 밀린 회원은 결국 PT를 쉬었습니다.".split(
    " ",
  );
const STORY_END = "이제 그 일은 픽짐피티가 합니다.".split(" ");

/** 스크롤하면 한 단어씩 진해진다 */
function Story() {
  const trackRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const words = Array.from(track.querySelectorAll<HTMLElement>("[data-word]"));
    const update = () => {
      // 아래에서 덮여 올라올 때부터 글자가 진해지기 시작한다
      const { top, height } = track.getBoundingClientRect();
      const start = window.innerHeight * 0.45;
      const progress = clamp((start - top) / (height - window.innerHeight + start));
      const lit = progress * 1.2 * words.length;
      words.forEach((word, i) => {
        word.style.opacity = (0.14 + 0.86 * clamp((lit - i) / 2)).toFixed(3);
      });
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  return (
    <section ref={trackRef} className="relative h-[190svh]">
      <div className="sticky top-0 flex h-svh items-center">
        <p
          className={`${WRAP} text-[clamp(27px,4.3vw,58px)] font-semibold leading-[1.38] tracking-[-0.035em] [word-break:keep-all]`}
        >
          {STORY.map((word, i) => (
            <span key={i} data-word>
              {word}{" "}
            </span>
          ))}
          <span className="text-[#DB0058]">
            {STORY_END.map((word, i) => (
              <span key={i} data-word>
                {word}{" "}
              </span>
            ))}
          </span>
        </p>
      </div>
    </section>
  );
}

/** 스크롤한 만큼 옆으로 흐르는 큰 글씨 */
function Ribbon() {
  const line = (words: string) =>
    [0, 1, 2].map((i) => (
      <span key={i} className="mr-[0.5em] inline-block">
        {words}
      </span>
    ));
  return (
    <div
      data-scroll="pass"
      aria-hidden="true"
      className="overflow-hidden py-10 text-[clamp(54px,11vw,170px)] leading-[1.2]"
      style={PIXEL_FONT}
    >
      <p
        className="w-max whitespace-nowrap will-change-transform"
        style={{ transform: "translateX(calc(var(--t, 0.5) * -60vw))" }}
      >
        {line("카톡은 줄이고")}
      </p>
      <p
        className="w-max whitespace-nowrap text-[#F5146E] will-change-transform"
        style={{ transform: "translateX(calc(var(--t, 0.5) * 60vw - 75vw))" }}
      >
        {line("수업은 늘리고")}
      </p>
    </div>
  );
}

function Choice({
  label,
  values,
  unit,
  value,
  onChange,
}: {
  label: string;
  values: number[];
  unit: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <div>
      <p className="text-[15px] font-semibold">{label}</p>
      <div role="group" aria-label={label} className="mt-3 flex flex-wrap gap-2">
        {values.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={option === value}
            onClick={() => onChange(option)}
            className={`h-11 min-w-[64px] rounded-[9px] px-4 text-[15px] font-semibold tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#21171C] ${option === value ? "bg-[#21171C] text-white" : "bg-[#F6F0E7] hover:bg-[#EDE3D5]"}`}
          >
            {option}
            {unit}
          </button>
        ))}
      </div>
    </div>
  );
}

/** 지금 일정 맞추는 데 쓰는 시간을 직접 계산해 본다 */
function TimeCost() {
  const [members, setMembers] = useState(10);
  const [minutes, setMinutes] = useState(5);
  const total = members * minutes * 4;
  const hours = Math.floor(total / 60);
  const rest = total % 60;

  return (
    <section data-scroll="pass" className={SECTION}>
      <div className={`${WRAP} grid items-end gap-12 lg:grid-cols-[1fr_1.1fr]`}>
        <div>
          <Reveal>
            <h2 className={TITLE}>
              매주 흩어지는 시간,
              <br />
              <span className={MUTED}>한 달이면 얼마나 될까요?</span>
            </h2>
          </Reveal>
          <div className="mt-10 space-y-7">
            <Choice
              label="일정을 맞추는 회원"
              values={[3, 5, 10, 20]}
              unit="명"
              value={members}
              onChange={setMembers}
            />
            <Choice
              label="한 명당 한 주에 쓰는 시간"
              values={[3, 5, 10, 15]}
              unit="분"
              value={minutes}
              onChange={setMinutes}
            />
          </div>
        </div>
        <div
          className="lg:text-right"
          style={{ transform: "translateY(calc((0.5 - var(--t, 0.5)) * 90px))" }}
        >
          <p className={`text-[17px] ${MUTED}`}>지금 일정 맞추는 데 쓰는 시간</p>
          <output
            aria-live="polite"
            className="mt-2 block whitespace-nowrap text-[clamp(44px,7.6vw,104px)] leading-[1.15] text-[#F5146E]"
            style={PIXEL_FONT}
          >
            {[hours && `${hours}시간`, rest && `${rest}분`].filter(Boolean).join(" ")}
          </output>
          <p className={`mt-3 text-[14px] ${MUTED}`}>
            {members}명 × {minutes}분 × 4주로 계산했어요
          </p>
        </div>
      </div>
    </section>
  );
}

const PRINCIPLES = [
  ["한 명이라도 더", "가장 많은 회원이 들어가는 조합을 먼저 찾아요."],
  ["겹침 없이", "같은 시간에 두 수업이 잡히지 않게 막아요."],
  ["빈 시간까지", "PT를 먼저 채우고, 남은 시간에 OT를 넣어요."],
] as const;

function Fairness() {
  return (
    <section data-scroll="pass" className={`bg-[#F6F0E7] ${SECTION}`}>
      <div className={WRAP}>
        <div className="grid items-center gap-12 lg:grid-cols-[1fr_1.05fr] lg:gap-20">
          <Reveal>
            <h2 className={TITLE}>
              빨리 누른 사람 말고,
              <br />
              <span className="text-[#DB0058]">모두를 위한 시간표.</span>
            </h2>
            <p
              className={`mt-6 max-w-[34em] text-[17px] leading-[1.75] [word-break:keep-all] ${MUTED}`}
            >
              누가 먼저 골랐는지는 보지 않아요. 모든 회원의 가능 시간을 한꺼번에 맞춰서, 한 명이라도
              더 PT를 받는 조합을 찾아드려요.
            </p>
          </Reveal>
          <div className="rounded-[20px] bg-white p-6 sm:p-9">
            <p className={`text-[14px] ${MUTED}`}>같은 회원 14명, 같은 가능 시간 (예시)</p>
            <Seats label="선착순 예약" filled={9} color="bg-[#21171C]" />
            <Seats label="픽짐피티" filled={14} color="bg-[#F5146E]" strong />
            <p className="mt-7 text-[17px] font-semibold [word-break:keep-all]">
              <span className="text-[#DB0058]">5명</span>이 이번 주 PT를 쉬지 않아도 돼요.
            </p>
          </div>
        </div>
        <dl className="mt-16 grid gap-x-10 gap-y-8 border-t border-[#E0D3C3] pt-8 sm:grid-cols-3 lg:mt-24">
          {PRINCIPLES.map(([title, text], i) => (
            <Reveal key={title} delay={i * 90}>
              <dt className="text-[21px] font-semibold tracking-[-0.02em]">{title}</dt>
              <dd className={`mt-2 text-[16px] leading-relaxed [word-break:keep-all] ${MUTED}`}>
                {text}
              </dd>
            </Reveal>
          ))}
        </dl>
      </div>
    </section>
  );
}

/** 스크롤하는 동안 한 칸씩 차오른다 */
function Seats({
  label,
  filled,
  color,
  strong,
}: {
  label: string;
  filled: number;
  color: string;
  strong?: boolean;
}) {
  return (
    <div className="mt-7">
      <p className="flex justify-between text-[16px]">
        <span className={strong ? "font-semibold" : MUTED}>{label}</span>
        <span className={`tabular-nums ${strong ? "font-semibold text-[#B80049]" : MUTED}`}>
          14명 중 {filled}명
        </span>
      </p>
      <div aria-hidden="true" className="mt-3 grid grid-cols-[repeat(14,1fr)] gap-1 sm:gap-1.5">
        {Array.from({ length: 14 }, (_, i) => (
          <span key={i} className="aspect-[3/4] overflow-hidden rounded-[5px] bg-[#F1E8DC]">
            {i < filled && (
              <span
                className={`block h-full origin-bottom ${color}`}
                style={{ transform: `scaleY(${ramp(0.2 + i * 0.015, 0.26 + i * 0.015)})` }}
              />
            )}
          </span>
        ))}
      </div>
    </div>
  );
}

const DEMOS = [
  {
    to: "/demo/trainer",
    image: trainerImage,
    title: "트레이너 화면",
    text: "응답을 모아 시간표를 확정해 보세요.",
    tone: "bg-[#FFDCE8]",
  },
  {
    to: "/demo/student",
    image: studentImage,
    title: "회원 화면",
    text: "실제 화면 그대로 체험해 보세요.",
    tone: "bg-[#FBE7D3]",
  },
] as const;

function Demo() {
  return (
    <section id="preview" className={SECTION}>
      <div className={WRAP}>
        <Reveal>
          <h2 className={TITLE}>
            말보다 빠르게,
            <br />
            <span className="text-[#DB0058]">직접 눌러보세요.</span>
          </h2>
        </Reveal>
        <div data-scroll="pass" className="mt-10 grid gap-4 lg:mt-14 lg:grid-cols-[1.15fr_1fr]">
          <TryPicking />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
            {DEMOS.map((demo, i) => (
              <Link
                key={demo.to}
                to={demo.to}
                className={`group relative block h-[250px] overflow-hidden rounded-[20px] p-6 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#21171C] sm:p-7 ${demo.tone}`}
              >
                <h3 className="text-[24px] font-semibold tracking-[-0.03em]">{demo.title}</h3>
                <p className="mt-1 max-w-[11em] text-[15px] leading-relaxed text-[#6B5750] [word-break:keep-all]">
                  {demo.text}
                </p>
                <span className="absolute bottom-6 left-6 z-10 inline-flex h-11 items-center rounded-[9px] bg-white px-5 text-[15px] font-bold sm:left-7">
                  체험하기
                </span>
                <span
                  className="absolute -bottom-12 right-0 h-full sm:right-3"
                  style={{
                    transform: `translateY(calc((0.5 - var(--t, 0.5)) * ${110 + i * 60}px))`,
                  }}
                >
                  <img
                    src={demo.image}
                    alt=""
                    loading="lazy"
                    className="h-full w-auto max-w-none transition-transform duration-300 ease-out group-hover:-translate-y-2"
                  />
                </span>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function Invite() {
  return (
    <section data-scroll="pass" className="pb-[clamp(88px,12vw,160px)]">
      <div className={WRAP}>
        <div
          className="grid items-center gap-8 rounded-[20px] bg-[#DB0058] p-8 text-white sm:p-12 lg:grid-cols-[1.4fr_1fr]"
          style={{ transform: `scale(calc(0.88 + 0.12 * ${ramp(0.05, 0.45)}))` }}
        >
          <div>
            <h2 className="text-[clamp(26px,3vw,40px)] font-semibold leading-[1.28] tracking-[-0.03em] [word-break:keep-all]">
              동료쌤 한 명마다 {won(REFERRAL.reward)}씩,
              <br />
              제한 없이 쌓여요.
            </h2>
            <p className="mt-4 max-w-[36em] text-[16px] leading-relaxed text-white/90 [word-break:keep-all]">
              초대받은 쌤은 가입하면 {won(REFERRAL.signupGift)}, 그 쌤이 첫 구독료를 내면 초대한
              쌤은 {won(REFERRAL.reward)}을 크레딧으로 받아요. 크레딧은 구독료에서 자동으로 빠져요.
            </p>
          </div>
          <div className="lg:justify-self-end">
            <p className="text-[16px] leading-relaxed">
              {REFERRAL.bonusEvery}명이 결제할 때마다
              <br />
              <b className="text-[24px]">{won(REFERRAL.bonus)} 추가</b>
            </p>
            <StartLink className={`${BUTTON_LIGHT} mt-5 h-12 px-6 text-[15px]`}>
              동료쌤 초대하기
            </StartLink>
          </div>
        </div>
      </div>
    </section>
  );
}

const FAQ = [
  [
    "회원도 가입해야 하나요?",
    "앱을 설치할 필요는 없어요. 선생님이 보낸 링크를 열고 카카오 또는 이메일로 로그인하면 바로 시간을 고를 수 있어요.",
  ],
  [
    "시간표가 자동으로 확정되나요?",
    "아니요. 픽짐피티는 가장 많은 수업이 들어가는 시간표를 추천하고, 마지막 확정은 선생님이 해요. 직접 옮길 수도 있어요.",
  ],
  [
    "모든 회원이 원하는 시간에 배정되나요?",
    "더 많은 회원이 수업받는 조합을 찾지만, 되는 시간이 모두 겹치면 배정되지 않는 회원이 있을 수 있어요. 시간을 여러 개 고를수록 잘 맞아요.",
  ],
  [
    "무료로 어디까지 쓸 수 있나요?",
    "Free는 회원 3명, 월 알림톡 20건까지예요. 카드를 등록하지 않아도 시작할 수 있어요.",
  ],
  [
    "알림톡을 기본 제공량보다 많이 보내면요?",
    "Mini, Basic, Pro는 100건 단위로 추가할 수 있어요. Free는 추가 구매가 되지 않아요.",
  ],
  [
    "연 구독은 매달 결제하나요?",
    "아니요. 1년 구독료를 30% 할인된 금액으로 한 번에 결제해요. 화면의 월 금액은 비교하기 쉽게 12로 나눈 값이에요.",
  ],
] as const;

function Questions() {
  return (
    <section className={`bg-[#F6F0E7] ${SECTION}`}>
      <div className={`${WRAP} grid gap-10 lg:grid-cols-[1fr_1.5fr]`}>
        <div>
          <h2 className={`${TITLE} lg:sticky lg:top-28`}>
            시작 전,
            <br />
            궁금한 것들.
          </h2>
        </div>
        <div>
          {FAQ.map(([question, answer]) => (
            <details key={question} className="group border-b border-[#E0D3C3]">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-5 py-5 text-[18px] font-semibold [word-break:keep-all] [&::-webkit-details-marker]:hidden">
                {question}
                <span
                  aria-hidden="true"
                  className="text-[26px] font-normal leading-none text-[#DB0058] transition-transform duration-200 group-open:rotate-45"
                >
                  +
                </span>
              </summary>
              <p
                className={`max-w-[40em] pb-6 text-[16px] leading-[1.75] [word-break:keep-all] ${MUTED}`}
              >
                {answer}
              </p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

function Closing() {
  return (
    <section data-scroll="pass" className="pb-28 pt-[clamp(100px,14vw,190px)] text-center">
      <div className={WRAP}>
        <h2
          className="text-[clamp(32px,8.4vw,118px)] leading-[1.25] [word-break:keep-all]"
          style={{ ...PIXEL_FONT, transform: `scale(calc(0.72 + 0.28 * ${ramp(0.05, 0.42)}))` }}
        >
          운동은 선생님이,
          <br />
          <span
            className="bg-clip-text text-transparent"
            style={{
              backgroundImage: `linear-gradient(90deg, #F5146E calc(${ramp(0.18, 0.46)} * 100%), #E3D6C6 0)`,
            }}
          >
            일정은 픽짐피티가.
          </span>
        </h2>
        <div className="mt-10 flex flex-wrap justify-center gap-2.5 text-[16px]">
          <StartLink className={`${BUTTON} h-[52px] px-7`}>무료로 시작하기</StartLink>
          <a
            href="#finder"
            className="inline-flex h-[52px] items-center rounded-[9px] bg-[#F6F0E7] px-6 font-bold transition-colors hover:bg-[#EDE3D5]"
          >
            내 요금제 찾기
          </a>
        </div>
        <p className={`mt-5 text-[15px] ${MUTED}`}>카드 등록 없이, 회원 3명까지 무료예요.</p>
        <footer className="mt-28">
          <LegalLinks />
        </footer>
      </div>
    </section>
  );
}
