import { Link } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";

import { Reveal } from "@/components/Reveal";
import { SUBSCRIPTION_PLANS, annualPrice, type PlanId } from "@/lib/subscription-plans";
import { PlanFinder } from "./PlanFinder";
import { estimatePlans, type Billing } from "./planEstimate";
import { BUTTON, MUTED, SECTION, TITLE, WRAP } from "./ui";
import { ramp } from "./useScrollVars";

export const formatNumber = (value: number) => Math.round(value).toLocaleString("ko-KR");

const BLURB: Record<PlanId, [string, string]> = {
  free: ["부담 없이 시작", "작게 시작하는 첫 시간표"],
  mini: ["나만의 페이스", "소수 회원을 꼼꼼하게"],
  basic: ["균형 잡힌 운영", "꾸준히 늘어나는 수업에"],
  pro: ["넉넉한 사용량", "더 많은 회원과 여유롭게"],
};

/** 요금제 카드, 계산기, 비교표가 같은 결제 주기와 사용량을 함께 쓴다 */
export function Pricing() {
  const [billing, setBilling] = useState<Billing>("monthly");
  const [members, setMembers] = useState(8);
  const [messages, setMessages] = useState(240);
  const result = estimatePlans(members, messages, billing);

  return (
    <>
      <section id="pricing" data-scroll="pass" className={`scroll-mt-4 bg-[#F6F0E7] ${SECTION}`}>
        <div className={WRAP}>
          <div className="flex flex-wrap items-end justify-between gap-6">
            <Reveal>
              <h2 className={TITLE}>
                수업이 늘어도,
                <br />
                <span className="text-[#DB0058]">선택은 가볍게.</span>
              </h2>
              <p className={`mt-4 text-[16px] leading-relaxed [word-break:keep-all] ${MUTED}`}>
                회원 3명까지 무료예요. 규모가 커지면 그때 비교하세요.
              </p>
            </Reveal>
            <div>
              <BillingSwitch billing={billing} onChange={setBilling} />
              <p className={`mt-2.5 text-[13px] ${MUTED}`}>
                {billing === "annual"
                  ? "월 환산 금액이에요. 연간 구독료는 한 번에 결제돼요."
                  : "월마다 결제하는 요금이에요."}
              </p>
            </div>
          </div>

          <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:mt-14 lg:grid-cols-4">
            {SUBSCRIPTION_PLANS.map((plan, i) => {
              const fit = result.best?.plan.id === plan.id;
              const yearly = annualPrice(plan.monthlyPrice);
              const paid = plan.monthlyPrice > 0;
              return (
                <article
                  key={plan.id}
                  className={`flex flex-col rounded-[20px] p-6 transition-[background-color,color] duration-300 ${fit ? "bg-[#21171C] text-white" : "bg-white"}`}
                  style={{
                    transform: `translateY(calc((1 - ${ramp(0.04, 0.22 + i * 0.04)}) * ${70 + i * 60}px))`,
                  }}
                >
                  <div className="flex min-h-[26px] items-center justify-between gap-2">
                    <h3 className="text-[20px] font-semibold">{plan.name}</h3>
                    <span
                      className={`whitespace-nowrap rounded-[6px] px-2 py-1 text-[12px] font-semibold ${fit ? "bg-[#DB0058] text-white" : "bg-[#F6F0E7] text-[#6B5750]"}`}
                    >
                      {fit ? "내 사용량에 추천" : BLURB[plan.id][0]}
                    </span>
                  </div>
                  <p className={`mt-1.5 text-[14px] ${fit ? "text-white/70" : MUTED}`}>
                    {BLURB[plan.id][1]}
                  </p>
                  <p className="mt-6 text-[34px] font-semibold leading-none tracking-[-0.035em] tabular-nums">
                    {paid
                      ? formatNumber(billing === "annual" ? yearly / 12 : plan.monthlyPrice)
                      : "무료"}
                    {paid && (
                      <span className="ml-1 text-[14px] font-normal tracking-normal opacity-70">
                        원 / 월
                      </span>
                    )}
                  </p>
                  <p
                    className={`mt-3 min-h-[42px] text-[13px] leading-relaxed ${fit ? "text-white/70" : MUTED}`}
                  >
                    {!paid ? (
                      "카드 등록 없이 이용"
                    ) : billing === "annual" ? (
                      <>
                        연 {formatNumber(yearly)}원 일시 결제
                        <br />
                        <b className={fit ? "text-white" : "text-[#B80049]"}>
                          연 {formatNumber(plan.monthlyPrice * 12 - yearly)}원 절약
                        </b>
                      </>
                    ) : (
                      "필요할 때 다음 요금제로"
                    )}
                  </p>
                  <dl
                    className={`mt-4 grid grid-cols-2 gap-3 border-y py-4 ${fit ? "border-white/20" : "border-[#EDE3D5]"}`}
                  >
                    <Quota label="PT 중 회원" value={plan.activeStudentLimit} unit="명" />
                    <Quota label="월 알림톡" value={plan.monthlyAlimtalkLimit} unit="건" />
                  </dl>
                  <ul className="mt-4 flex-1 space-y-1.5 text-[14px] opacity-85">
                    <li>예약 링크 무제한</li>
                    <li>
                      {plan.extraAlimtalk100Price
                        ? `추가 100건당 ${formatNumber(plan.extraAlimtalk100Price)}원`
                        : "추가 알림톡 구매 불가"}
                    </li>
                  </ul>
                  <PlanLink plan={plan.id} billing={billing} strong={fit} className="mt-6">
                    {paid ? `${plan.name} 선택하기` : "무료로 시작하기"}
                  </PlanLink>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <PlanFinder
        members={members}
        messages={messages}
        billing={billing}
        result={result}
        onMembers={setMembers}
        onMessages={setMessages}
        onBilling={setBilling}
      />
      <Comparison billing={billing} />
    </>
  );
}

function Quota({ label, value, unit }: { label: string; value: number; unit: string }) {
  return (
    <div>
      <dt className="text-[12px] opacity-70">{label}</dt>
      <dd className="mt-0.5 text-[20px] font-semibold tabular-nums">
        {value}
        <span className="ml-0.5 text-[13px] font-normal">{unit}</span>
      </dd>
    </div>
  );
}

export function PlanLink({
  plan,
  billing,
  strong,
  className,
  children,
}: {
  plan: PlanId;
  billing: Billing;
  strong: boolean;
  className: string;
  children: ReactNode;
}) {
  return (
    <Link
      to="/checkout"
      search={{ plan, billing }}
      className={`${strong ? BUTTON : "inline-flex items-center justify-center rounded-[9px] bg-[#F6F0E7] font-bold transition-colors hover:bg-[#EDE3D5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#21171C]"} h-12 text-[15px] ${className}`}
    >
      {children}
    </Link>
  );
}

export function BillingSwitch({
  billing,
  onChange,
}: {
  billing: Billing;
  onChange: (billing: Billing) => void;
}) {
  return (
    <div
      role="group"
      aria-label="결제 주기"
      className="relative grid w-[264px] grid-cols-2 rounded-[12px] bg-[#EADFD0] p-1 text-[15px] font-semibold"
    >
      <span
        aria-hidden="true"
        className={`absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-[9px] bg-white transition-transform duration-300 ease-out ${billing === "annual" ? "translate-x-full" : ""}`}
      />
      {(["monthly", "annual"] as const).map((value) => (
        <button
          key={value}
          type="button"
          aria-pressed={billing === value}
          onClick={() => onChange(value)}
          className="relative h-10 rounded-[9px] focus-visible:outline-2 focus-visible:outline-[#21171C]"
        >
          {value === "monthly" ? "월 구독" : "연 구독"}
          {value === "annual" && <span className="ml-1 text-[13px] text-[#B80049]">30%↓</span>}
        </button>
      ))}
    </div>
  );
}

function Comparison({ billing }: { billing: Billing }) {
  const [onlyDifferent, setOnlyDifferent] = useState(true);
  const plans = SUBSCRIPTION_PLANS;
  const price = (monthly: number) =>
    monthly
      ? `${formatNumber(billing === "annual" ? annualPrice(monthly) / 12 : monthly)}원`
      : "무료";
  const rows: [string, string[], boolean][] = [
    [
      billing === "annual" ? "기본료 (월 환산)" : "기본료 (월)",
      plans.map((plan) => price(plan.monthlyPrice)),
      true,
    ],
    ["PT 중 회원", plans.map((plan) => `${plan.activeStudentLimit}명`), true],
    ["월 알림톡", plans.map((plan) => `${plan.monthlyAlimtalkLimit}건`), true],
    [
      "추가 100건",
      plans.map((plan) =>
        plan.extraAlimtalk100Price ? `${formatNumber(plan.extraAlimtalk100Price)}원` : "구매 불가",
      ),
      true,
    ],
    ["예약 링크", plans.map(() => "무제한"), false],
  ];

  return (
    <section className={`bg-white ${SECTION}`}>
      <div className={WRAP}>
        <div className="flex flex-wrap items-end justify-between gap-5">
          <Reveal>
            <h2 className={TITLE}>차이는 한눈에.</h2>
          </Reveal>
          <label className="flex cursor-pointer items-center gap-2.5 pb-2 text-[15px] font-semibold">
            <input
              type="checkbox"
              checked={onlyDifferent}
              onChange={(event) => setOnlyDifferent(event.target.checked)}
              className="h-5 w-5 accent-[#DB0058]"
            />
            다른 항목만 보기
          </label>
        </div>
        <div
          className="mt-8 overflow-x-auto"
          tabIndex={0}
          role="region"
          aria-label="요금제 상세 비교표"
        >
          <table className="w-full text-center text-[13px] tabular-nums sm:text-[16px]">
            <thead>
              <tr className="text-[15px] sm:text-[17px]">
                <td />
                {plans.map((plan) => (
                  <th
                    key={plan.id}
                    scope="col"
                    className={`rounded-t-[14px] py-4 font-semibold ${plan.popular ? "bg-[#FFE9F0] text-[#B80049]" : ""}`}
                  >
                    {plan.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows
                .filter((row) => row[2] || !onlyDifferent)
                .map(([label, values]) => (
                  <tr key={label} className="border-t border-[#EDE3D5]">
                    <th scope="row" className={`py-4 text-left font-normal ${MUTED}`}>
                      {label}
                    </th>
                    {values.map((value, i) => (
                      <td
                        key={plans[i].id}
                        className={`py-4 ${plans[i].popular ? "bg-[#FFE9F0] font-semibold" : ""}`}
                      >
                        {value}
                      </td>
                    ))}
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
