import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { annualPrice, planById } from "@/lib/subscription-plans";
import { useAuth } from "@/hooks/use-auth";
import { ArrowLeft, Check, CreditCard } from "lucide-react";
import { useMemo, useState } from "react";

export const Route = createFileRoute("/checkout")({
  validateSearch: (search: Record<string, unknown>) => ({
    plan: typeof search.plan === "string" ? search.plan : "free",
    billing: search.billing === "annual" ? "annual" : "monthly",
  }),
  head: () => ({ meta: [{ title: "결제하기 — 픽짐피티 PickGymPT" }] }),
  component: Checkout,
});

function Checkout() {
  const { plan: planId, billing } = Route.useSearch();
  const { user } = useAuth();
  const [paid, setPaid] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const plan = planById(planId);
  const isAnnual = billing === "annual";
  const amount = isAnnual ? annualPrice(plan.monthlyPrice) : plan.monthlyPrice;
  const billingEmail = user?.email ?? "";
  const { paymentDate, nextPaymentDate } = useMemo(() => {
    const now = new Date();
    const next = new Date(now);
    if (isAnnual) next.setFullYear(next.getFullYear() + 1);
    else next.setMonth(next.getMonth() + 1);
    return {
      paymentDate: formatDate(now),
      nextPaymentDate: formatDate(next),
    };
  }, [isAnnual]);

  return (
    <AppShell>
      <Link to="/pricing" className="inline-flex items-center gap-1 text-[12px] font-bold text-ink-soft hover:text-ink">
        <ArrowLeft className="h-4 w-4" /> 요금제로 돌아가기
      </Link>

      <div className="mx-auto mt-8 max-w-2xl">
        <div className="rounded-3xl border border-border bg-white p-6 shadow-pop sm:p-8">
          <span className="inline-flex h-9 items-center gap-2 rounded-full bg-primary/10 px-3 text-[12px] font-black text-primary">
            <CreditCard className="h-4 w-4" /> 결제하기
          </span>
          <h1 className="mt-4 text-[28px] font-black leading-tight text-ink">
            픽짐피티 {plan.name} {isAnnual ? "연구독" : "월구독"}
          </h1>
          <p className="mt-2 text-[13px] text-ink-soft">
            포트원 결제 연동 전까지는 가상 결제로 플로우만 확인합니다.
          </p>

          <div className="mt-6 grid gap-3 rounded-2xl bg-surface-muted p-4">
            <Row label="상품" value={`PickGymPT ${plan.name} ${isAnnual ? "연구독" : "월구독"}`} />
            <Row label="청구금액" value={amount === 0 ? "0원" : `${amount.toLocaleString()}원`} strong />
            <Row label="결제일" value={paymentDate} />
            <Row label="다음 결제일" value={amount === 0 ? "-" : nextPaymentDate} />
            <Row label="청구 이메일 주소" value={billingEmail || "로그인 이메일 확인 필요"} />
          </div>

          {amount > 0 && (
            <div className="mt-5 rounded-2xl border border-border p-4 text-[12.5px] leading-relaxed text-ink-soft">
              <p className="text-[13.5px] font-black text-ink">정기결제와 환불 안내</p>
              <ul className="mt-2 list-disc space-y-1 break-keep pl-4">
                <li>
                  해지할 때까지 {isAnnual ? "매년" : "매월"} {amount.toLocaleString()}원(부가세 포함)이 자동 결제돼요. 다음
                  결제일 전까지 해지하면 더 결제되지 않아요.
                </li>
                <li>결제하면 바로 쓸 수 있고, 이용기간은 {isAnnual ? "12개월" : "1개월"}이에요.</li>
                <li>7일 안에 사용하지 않았다면 전액, 사용했다면 이용한 만큼을 빼고 환불해요. 위약금은 없어요.</li>
                <li>내 정보의 ‘해지·환불’에서 신청할 수 있어요.</li>
              </ul>
              <label className="mt-4 flex cursor-pointer items-start gap-2.5 border-t border-border pt-4 font-bold text-ink">
                <input
                  type="checkbox"
                  checked={agreed}
                  onChange={(event) => setAgreed(event.target.checked)}
                  className="mt-0.5 h-4.5 w-4.5 shrink-0 accent-[#FF008C]"
                />
                <span>(필수) 결제 금액과 정기결제, 환불 조건을 확인했고 결제에 동의합니다.</span>
              </label>
              <p className="mt-2 flex gap-3 pl-7">
                <a href="/terms/1" target="_blank" rel="noreferrer" className="underline underline-offset-2">이용약관</a>
                <a href="/terms/4" target="_blank" rel="noreferrer" className="underline underline-offset-2">환불정책</a>
              </p>
            </div>
          )}

          {paid ? (
            <div className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-[13px] font-bold text-emerald-700">
              <Check className="mr-1 inline h-4 w-4" />
              가상 결제가 완료되었어요. 실제 결제 모듈은 포트원 연결 시 이 단계에 붙이면 됩니다.
            </div>
          ) : null}

          <button
            onClick={() => setPaid(true)}
            disabled={amount > 0 && !agreed}
            className="mt-6 h-12 w-full rounded-2xl bg-ink text-[14px] font-extrabold text-white shadow-pop hover:brightness-110 disabled:opacity-40"
          >
            다음
          </button>
        </div>
      </div>
    </AppShell>
  );
}

function Row({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl bg-white px-4 py-3">
      <span className="text-[12px] font-bold text-ink-soft">{label}</span>
      <span className={`text-right text-[13px] ${strong ? "font-black text-primary" : "font-bold text-ink"}`}>
        {value}
      </span>
    </div>
  );
}

function formatDate(date: Date): string {
  return `${date.getFullYear()}.${String(date.getMonth() + 1).padStart(2, "0")}.${String(date.getDate()).padStart(2, "0")}`;
}
