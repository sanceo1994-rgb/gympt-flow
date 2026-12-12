import { useState, type ReactNode } from "react";

import { Reveal } from "@/components/Reveal";
import { annualPrice } from "@/lib/subscription-plans";
import { BillingSwitch, PlanLink, formatNumber } from "./Pricing";
import {
  MAX_MEMBERS,
  MAX_MESSAGES,
  type Billing,
  type PlanCost,
  type estimatePlans,
} from "./planEstimate";
import { BUTTON, MUTED, TITLE, WRAP } from "./ui";

const CONTACT = "pickgympt@gmail.com";
const SCENARIOS = [
  ["처음 시작", 3, 20],
  ["꾸준한 운영", 8, 240],
  ["넉넉한 규모", 20, 500],
] as const;

type Props = {
  members: number;
  messages: number;
  billing: Billing;
  result: ReturnType<typeof estimatePlans>;
  onMembers: (value: number) => void;
  onMessages: (value: number) => void;
  onBilling: (value: Billing) => void;
};

/** 회원 수와 알림톡 발송량을 넣으면 맞는 요금제를 찾아준다 */
export function PlanFinder(props: Props) {
  const { members, messages, result } = props;
  return (
    <section id="finder" className="scroll-mt-20 bg-[#F6F0E7] pb-[clamp(88px,12vw,150px)]">
      <div className={WRAP}>
        <Reveal>
          <h2 className={TITLE}>
            두 가지만 알려주세요.
            <br />
            <span className={MUTED}>딱 맞는 요금제를 찾아드려요.</span>
          </h2>
        </Reveal>
        <div className="mt-8 flex flex-wrap gap-2" role="group" aria-label="운영 규모 예시">
          {SCENARIOS.map(([label, m, n]) => (
            <Chip
              key={label}
              active={members === m && messages === n}
              onClick={() => {
                props.onMembers(m);
                props.onMessages(n);
              }}
            >
              {label} · {m}명
            </Chip>
          ))}
        </div>

        <div className="mt-4 grid items-start gap-4 lg:grid-cols-[1.15fr_1fr]">
          <Questions {...props} />
          <Recommendation {...props} />
        </div>

        <CostComparison {...result} />
        <p className={`mt-5 text-[13px] leading-relaxed [word-break:keep-all] ${MUTED}`}>
          추가 알림톡은 100건 묶음으로 올림해 계산한 예상 비용이에요. 최종 결제 금액은 결제 화면에서
          확인하세요.
        </p>
      </div>
    </section>
  );
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`h-10 rounded-[9px] px-3.5 text-[14px] font-semibold tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#21171C] ${active ? "bg-[#21171C] text-white" : "bg-[#EADFD0] hover:bg-[#E0D3C3]"}`}
    >
      {children}
    </button>
  );
}

function Questions({ members, messages, billing, onMembers, onMessages, onBilling }: Props) {
  // 발송량을 모를 때는 한 명당 주간 횟수로 어림한다
  const [weekly, setWeekly] = useState<number | null>(null);
  const guess = (count: number, perWeek: number) =>
    onMessages(Math.min(MAX_MESSAGES, count * perWeek * 4));

  return (
    <div className="min-w-0 rounded-[20px] bg-white p-6 sm:p-8">
      <Amount
        id="landing-members"
        label="지금 PT 중인 회원은 몇 명인가요?"
        unit="명"
        value={members}
        max={MAX_MEMBERS}
        sliderMax={50}
        presets={[3, 5, 10, 20, 30]}
        onChange={(value) => {
          onMembers(value);
          if (weekly !== null) guess(value, weekly);
        }}
      />

      <div className="mt-9 border-t border-[#EDE3D5] pt-8">
        {weekly !== null ? (
          <div>
            <h3 className="text-[18px] font-semibold [word-break:keep-all]">
              회원 한 명에게 한 주에 몇 번 보내나요?
            </h3>
            <div className="mt-4 flex flex-wrap gap-2">
              {[1, 2, 3, 5, 10].map((count) => (
                <Chip
                  key={count}
                  active={weekly === count}
                  onClick={() => {
                    setWeekly(count);
                    guess(members, count);
                  }}
                >
                  {count}건
                </Chip>
              ))}
            </div>
            <p className="mt-4 text-[15px] tabular-nums">
              {members}명 × 주 {weekly}건 × 4주 ={" "}
              <b className="text-[#B80049]">월 {formatNumber(messages)}건</b>
            </p>
          </div>
        ) : (
          <Amount
            id="landing-messages"
            label="한 달에 알림톡을 얼마나 보내나요?"
            unit="건"
            value={messages}
            max={MAX_MESSAGES}
            sliderMax={2000}
            presets={[20, 80, 200, 500, 1000]}
            onChange={onMessages}
          />
        )}
        <button
          type="button"
          onClick={() => {
            if (weekly === null) guess(members, 3);
            setWeekly(weekly === null ? 3 : null);
          }}
          className="mt-4 py-1 text-[14px] font-semibold text-[#B80049] underline underline-offset-4"
        >
          {weekly === null ? "발송량을 잘 모르겠어요" : "발송량 직접 입력하기"}
        </button>
      </div>

      <div className="mt-8 border-t border-[#EDE3D5] pt-8">
        <h3 className="mb-4 text-[18px] font-semibold">어떻게 결제할까요?</h3>
        <BillingSwitch billing={billing} onChange={onBilling} />
      </div>
    </div>
  );
}

function Amount({
  id,
  label,
  unit,
  value,
  max,
  sliderMax,
  presets,
  onChange,
}: {
  id: string;
  label: string;
  unit: string;
  value: number;
  max: number;
  sliderMax: number;
  presets: number[];
  onChange: (value: number) => void;
}) {
  const limit = Math.max(sliderMax, value);
  return (
    <div>
      <div className="flex items-center justify-between gap-4">
        <label htmlFor={id} className="text-[18px] font-semibold [word-break:keep-all]">
          {label}
        </label>
        <span className="flex shrink-0 items-baseline rounded-[10px] bg-[#F6F0E7] px-3 py-2 focus-within:outline-2 focus-within:outline-[#21171C]">
          <input
            id={id}
            type="text"
            inputMode="numeric"
            value={value}
            onChange={(event) => {
              const digits = event.target.value.replace(/\D/g, "").slice(0, 6);
              onChange(Math.min(max, Number(digits)));
            }}
            className="w-[3.2em] bg-transparent text-right text-[20px] font-semibold tabular-nums outline-none"
          />
          <span className="ml-1 text-[14px]">{unit}</span>
        </span>
      </div>
      <input
        type="range"
        aria-label={`${label} 슬라이더`}
        min={0}
        max={limit}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="mt-6 h-2 w-full cursor-pointer appearance-none rounded-full [&::-moz-range-thumb]:h-7 [&::-moz-range-thumb]:w-7 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-[5px] [&::-moz-range-thumb]:border-[#DB0058] [&::-moz-range-thumb]:bg-white [&::-webkit-slider-thumb]:h-7 [&::-webkit-slider-thumb]:w-7 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-[5px] [&::-webkit-slider-thumb]:border-[#DB0058] [&::-webkit-slider-thumb]:bg-white"
        style={{
          background: `linear-gradient(90deg, #DB0058 ${((value / limit) * 100).toFixed(1)}%, #EADFD0 0)`,
        }}
      />
      <div className="mt-5 flex flex-wrap gap-2">
        {presets.map((preset) => (
          <Chip key={preset} active={preset === value} onClick={() => onChange(preset)}>
            {formatNumber(preset)}
            {unit}
          </Chip>
        ))}
      </div>
    </div>
  );
}

function Recommendation({ members, messages, billing, result: { best, next } }: Props) {
  const card = "min-w-0 rounded-[20px] bg-[#21171C] p-6 text-white sm:p-8 lg:sticky lg:top-20";
  if (!best) {
    const subject = encodeURIComponent("픽짐피티 요금제 문의");
    const body = encodeURIComponent(
      `PT 중 회원 ${members}명, 월 예상 알림톡 ${messages}건 기준으로 이용 가능한 요금제를 문의합니다.`,
    );
    return (
      <aside aria-label="추천 요금제" className={card}>
        <h3 className="text-[28px] font-semibold leading-[1.3] tracking-[-0.03em]">
          20명이 넘는다면,
          <br />
          함께 상담해요.
        </h3>
        <p className="mt-4 text-[15px] leading-relaxed text-white/75 [word-break:keep-all]">
          지금 공개된 요금제는 회원 20명까지예요. 운영 규모를 알려주시면 맞는 방법을 안내해
          드릴게요.
        </p>
        <a
          href={`mailto:${CONTACT}?subject=${subject}&body=${body}`}
          className={`${BUTTON} mt-7 h-12 w-full text-[15px]`}
        >
          운영 규모 문의하기
        </a>
      </aside>
    );
  }

  const { plan } = best;
  const yearly = annualPrice(plan.monthlyPrice);
  const saving = plan.monthlyPrice * 12 - yearly;
  const notes = [
    next &&
      next.total > best.total &&
      `${next.plan.name}보다 월 ${formatNumber(next.total - best.total)}원 적어요.`,
    saving > 0 &&
      (billing === "annual"
        ? `기본료는 연 ${formatNumber(yearly)}원을 한 번에 결제해요.`
        : `연 구독이면 1년에 ${formatNumber(saving)}원 아껴요.`),
  ].filter(Boolean);

  return (
    <aside aria-label="추천 요금제" className={card}>
      <p className="text-[14px] text-white/70">예상 비용이 가장 낮은 요금제</p>
      <p aria-live="polite" className="mt-1 text-[44px] font-semibold tracking-[-0.04em]">
        {plan.name}
      </p>
      <Usage label="회원 수" used={members} cap={plan.activeStudentLimit} unit="명" />
      <Usage label="월 알림톡" used={messages} cap={plan.monthlyAlimtalkLimit} unit="건" />
      <dl className="mt-7 space-y-2 border-t border-white/15 pt-5 text-[15px] tabular-nums">
        <div className="flex justify-between">
          <dt className="text-white/70">기본료{billing === "annual" && " (월 환산)"}</dt>
          <dd>{formatNumber(best.base)}원</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-white/70">
            추가 알림톡{best.packs > 0 && ` ${formatNumber(best.packs)}묶음`}
          </dt>
          <dd>{formatNumber(best.extra)}원</dd>
        </div>
      </dl>
      <p className="mt-5 flex items-baseline justify-between">
        <span className="text-[15px]">월 예상 비용</span>
        <span className="text-[34px] font-semibold tracking-[-0.03em] tabular-nums">
          {formatNumber(best.total)}
          <span className="ml-0.5 text-[15px] font-normal">원</span>
        </span>
      </p>
      {notes.length > 0 && (
        <p className="mt-3 text-[14px] leading-relaxed text-white/75 [word-break:keep-all]">
          {notes.join(" ")}
        </p>
      )}
      <PlanLink plan={plan.id} billing={billing} strong className="mt-6 w-full">
        {plan.monthlyPrice ? `${plan.name} 선택하기` : "무료로 시작하기"}
      </PlanLink>
    </aside>
  );
}

function Usage({
  label,
  used,
  cap,
  unit,
}: {
  label: string;
  used: number;
  cap: number;
  unit: string;
}) {
  const over = Math.max(0, used - cap);
  const full = Math.max(used, cap);
  return (
    <div className="mt-5 text-[14px] tabular-nums">
      <p className="flex justify-between">
        <span className="text-white/70">{label}</span>
        <span>
          {formatNumber(used)} / {formatNumber(cap)}
          {unit}
        </span>
      </p>
      <span aria-hidden="true" className="mt-2 flex h-2 overflow-hidden rounded-full bg-white/15">
        <span
          className="bg-[#FF5C9C] transition-[width] duration-300"
          style={{ width: `${(Math.min(used, cap) / full) * 100}%` }}
        />
        <span
          className="bg-[#FFC36B] transition-[width] duration-300"
          style={{ width: `${(over / full) * 100}%` }}
        />
      </span>
      <p className="mt-1.5 text-[13px] text-white/65">
        {over > 0
          ? `추가로 ${formatNumber(over)}${unit}이 필요해요`
          : `${formatNumber(cap - used)}${unit} 여유 있어요`}
      </p>
    </div>
  );
}

function CostComparison({ rows, best, next }: ReturnType<typeof estimatePlans>) {
  const [all, setAll] = useState(false);
  const shown = all || !best ? rows : rows.filter((row) => row === best || row === next);
  const detail = (row: PlanCost) => {
    if (row.reason === "회원 수 초과") return `회원 최대 ${row.plan.activeStudentLimit}명`;
    if (row.reason) return `월 ${row.plan.monthlyAlimtalkLimit}건까지만 보낼 수 있어요`;
    return `기본 ${formatNumber(row.base)} + 추가 ${formatNumber(row.extra)}원`;
  };
  return (
    <div className="mt-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-[22px] font-semibold tracking-[-0.02em]">
          같은 사용량이면 얼마일까요?
        </h3>
        {best && (
          <Chip active={false} onClick={() => setAll(!all)}>
            {all ? "추천 후보만 보기" : "4개 모두 보기"}
          </Chip>
        )}
      </div>
      <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {shown.map((row) => (
          <li
            key={row.plan.id}
            className={`rounded-[16px] p-5 ${row === best ? "bg-[#FFDCE8]" : "bg-white"} ${row.reason ? "text-[#7A6A62]" : ""} ${shown.length <= 2 ? "lg:col-span-2" : ""}`}
          >
            <p className="flex justify-between text-[16px] font-semibold">
              {row.plan.name}
              {row === best && <span className="text-[13px] text-[#B80049]">추천</span>}
            </p>
            <p className="mt-2 text-[24px] font-semibold tracking-[-0.03em] tabular-nums">
              {row.reason ?? `${formatNumber(row.total)}원`}
            </p>
            <p className="mt-1 text-[13px] tabular-nums">{detail(row)}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
