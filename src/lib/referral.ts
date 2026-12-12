/**
 * Referral credits in KRW. The database grants them, so keep these numbers in
 * step with `referral_settings()` in the migrations. The published terms quote
 * them too: changing a number means publishing a new version of the terms.
 */
export const REFERRAL = {
  /** To the inviter, for every invited trainer who makes a first payment. */
  reward: 10_000,
  /** To the invited trainer, on signup. */
  signupGift: 5_000,
  /** Extra for the inviter each time this many invited trainers have paid. */
  bonusEvery: 5,
  bonus: 10_000,
  /** Days after the first payment until the reward can be used. */
  holdDays: 7,
  expiryMonths: 12,
  /** Credits never bring a payment below this amount. */
  minimumPayment: 1_000,
} as const;

/** The link a trainer shares: opens the "OO님이 초대했어요" page. */
export function inviteLink(code: string, origin = typeof window !== "undefined" ? window.location.origin : "https://www.pickgympt.kr") {
  return `${origin}/invite/${encodeURIComponent(code)}`;
}

export const won = (amount: number) => `${amount.toLocaleString("ko-KR")}원`;

/** Invited trainers needed until credits cover one month, down to the minimum payment. */
export function invitesForFreeMonth(monthlyPrice: number) {
  const target = monthlyPrice - REFERRAL.minimumPayment;
  let invites = 0;
  let credit = 0;
  while (credit < target) {
    invites += 1;
    credit += REFERRAL.reward + (invites % REFERRAL.bonusEvery === 0 ? REFERRAL.bonus : 0);
  }
  return invites;
}
