import { SUBSCRIPTION_PLANS, annualPrice, type SubscriptionPlan } from "@/lib/subscription-plans";

export type Billing = "monthly" | "annual";
export const MAX_MEMBERS = 500;
export const MAX_MESSAGES = 50_000;

export type PlanCost = {
  plan: SubscriptionPlan;
  /** 고를 수 없는 이유. 고를 수 있으면 null */
  reason: string | null;
  packs: number;
  base: number;
  extra: number;
  total: number;
};

/** 회원 수를 감당하는 요금제 중 기본료 + 추가 알림톡(100건 묶음 올림)이 가장 싼 것을 찾는다 */
export function estimatePlans(members: number, messages: number, billing: Billing) {
  const rows = SUBSCRIPTION_PLANS.map((plan): PlanCost => {
    const packs = Math.ceil(Math.max(0, messages - plan.monthlyAlimtalkLimit) / 100);
    const base = billing === "annual" ? annualPrice(plan.monthlyPrice) / 12 : plan.monthlyPrice;
    const extra = packs * (plan.extraAlimtalk100Price ?? 0);
    const reason =
      members > plan.activeStudentLimit
        ? "회원 수 초과"
        : packs && !plan.extraPurchaseEnabled
          ? "추가 발송 불가"
          : null;
    return { plan, reason, packs, base, extra, total: base + extra };
  });
  const ranked = rows
    .filter((row) => !row.reason)
    .sort((a, b) => a.total - b.total || a.plan.monthlyPrice - b.plan.monthlyPrice);
  return { rows, best: ranked[0] ?? null, next: ranked[1] ?? null };
}
