import { Check, Copy, Gift, Share2 } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { inviteLink, invitesForFreeMonth, REFERRAL, won } from "@/lib/referral";

export type CreditRow = {
  kind: string;
  amount: number;
  remaining: number;
  status: string;
  available_at: string;
  expires_at: string;
};

export function creditSummary(rows: CreditRow[], now = Date.now()) {
  const open = rows.filter(
    (row) => row.status === "active" && new Date(row.expires_at).getTime() > now,
  );
  const usable = open.filter((row) => new Date(row.available_at).getTime() <= now);
  const sum = (list: CreditRow[]) => list.reduce((total, row) => total + row.remaining, 0);
  const isReferral = (row: CreditRow) =>
    row.status === "active" && (row.kind === "referral_reward" || row.kind === "referral_bonus");
  return {
    balance: sum(usable),
    pending: sum(open) - sum(usable),
    earned: rows.filter(isReferral).reduce((total, row) => total + row.amount, 0),
    paidInvites: rows.filter((row) => row.status === "active" && row.kind === "referral_reward").length,
  };
}

/** Invite card: what the next invite is worth, and how far the next bonus is. */
export function ReferralPanel({
  code,
  credits,
  waitingInvites,
  monthlyPrice,
  copied,
  onCopy,
  onCopyCode,
  onShare,
}: {
  code: string | null;
  credits: CreditRow[];
  /** Signed up with the code but have not paid yet. */
  waitingInvites: number;
  monthlyPrice: number;
  /** Which button just copied, for its "복사했어요" label. */
  copied: "link" | "code" | null;
  onCopy: () => void;
  onCopyCode: () => void;
  onShare: () => void;
}) {
  const { balance, pending, earned, paidInvites } = creditSummary(credits);
  const inRound = paidInvites % REFERRAL.bonusEvery;
  const untilBonus = REFERRAL.bonusEvery - inRound;
  const freeMonthInvites = invitesForFreeMonth(monthlyPrice);

  return (
    <div className="rounded-2xl border border-primary/30 bg-primary/[0.04] p-5 sm:p-6 lg:col-span-2">
      <div className="flex items-center gap-2">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary text-white">
          <Gift className="h-4 w-4" />
        </span>
        <div>
          <p className="text-[11px] font-bold text-primary">트레이너 초대 · 인원 제한 없음</p>
          <h3 className="text-[18px] font-black leading-tight text-ink">
            한 명 초대할 때마다 <span className="text-primary">{won(REFERRAL.reward)}</span>
          </h3>
        </div>
      </div>
      <p className="mt-3 break-keep text-[13px] leading-relaxed text-ink-soft">
        동료가 내 링크로 가입하면 동료는 바로 <b className="text-ink">{won(REFERRAL.signupGift)}</b>, 동료가 첫 구독료를
        결제하면 나는 <b className="text-ink">{won(REFERRAL.reward)}</b>을 크레딧으로 받아요. 크레딧은 내 구독료에서
        자동으로 빠져요.
        {monthlyPrice > 0 && (
          <>
            {" "}
            <b className="text-primary">{freeMonthInvites}명</b>이면 한 달 구독료를{" "}
            {won(REFERRAL.minimumPayment)}까지 줄일 수 있어요.
          </>
        )}
      </p>

      <div className="mt-4 rounded-xl border border-border bg-white p-4">
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
          <div>
            <p className="text-[11.5px] font-bold text-ink-soft">지금 쓸 수 있는 크레딧</p>
            <p className="text-[28px] font-black leading-tight tabular-nums text-ink">{won(balance)}</p>
          </div>
          {pending > 0 && (
            <p className="text-[12.5px] font-bold tabular-nums text-primary">지급 예정 +{won(pending)}</p>
          )}
        </div>

        <div className="mt-4 border-t border-border pt-4">
          <p className="break-keep text-[13.5px] font-extrabold text-ink">
            {untilBonus}명만 더 결제하면 보너스 <span className="text-primary">+{won(REFERRAL.bonus)}</span>
          </p>
          <div
            className="mt-2.5 flex gap-1.5"
            role="img"
            aria-label={`${REFERRAL.bonusEvery}명 중 ${inRound}명 완료`}
          >
            {Array.from({ length: REFERRAL.bonusEvery }, (_, index) => (
              <span
                key={index}
                className={`grid h-8 flex-1 place-items-center rounded-lg text-[12px] font-black ${
                  index < inRound ? "bg-primary text-white" : "bg-surface-muted text-ink-soft"
                }`}
              >
                {index < inRound ? (
                  <Check className="h-4 w-4" strokeWidth={3.5} />
                ) : index === REFERRAL.bonusEvery - 1 ? (
                  <Gift className="h-4 w-4 text-primary" />
                ) : (
                  index + 1
                )}
              </span>
            ))}
          </div>
          <p className="mt-2 text-[12px] text-ink-soft">
            {REFERRAL.bonusEvery}명을 채울 때마다 계속 받을 수 있어요.
          </p>
        </div>
      </div>

      <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
        {[
          ["가입하고 결제 전", `${waitingInvites}명`],
          ["결제 완료", `${paidInvites}명`],
          ["지금까지 쌓은 보상", won(earned)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl border border-border bg-white px-2 py-3">
            <dt className="break-keep text-[11px] font-bold text-ink-soft">{label}</dt>
            <dd className="mt-1 text-[15px] font-black tabular-nums text-ink">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-3 rounded-xl border border-border bg-white p-3">
        <p className="text-[11.5px] font-bold text-ink-soft">내 초대 링크</p>
        <div className="mt-1.5 flex items-center gap-2">
          <p className="min-w-0 flex-1 truncate rounded-lg bg-surface-muted px-3 py-2.5 text-[12.5px] font-bold text-ink">
            {code ? inviteLink(code).replace(/^https?:\/\//, "") : "링크 만드는 중..."}
          </p>
          <button
            type="button"
            onClick={onCopy}
            disabled={!code}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-ink px-3 text-[12px] font-extrabold text-white disabled:opacity-40"
          >
            {copied === "link" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied === "link" ? "복사했어요" : "링크 복사"}
          </button>
        </div>
        <p className="mt-2 break-keep text-[11.5px] text-ink-soft">
          링크를 연 동료에게는 “OO님이 초대했어요” 화면이 뜨고, 초대 코드가 자동으로 적용돼요.
        </p>
      </div>

      <div className="mt-2 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onShare}
          disabled={!code}
          className="inline-flex h-12 flex-1 basis-48 items-center justify-center gap-2 rounded-xl bg-primary text-[14px] font-extrabold text-white shadow-pop disabled:opacity-40"
        >
          <Share2 className="h-4 w-4" /> 초대 링크 보내기
        </button>
        <button
          type="button"
          onClick={onCopyCode}
          disabled={!code}
          className="inline-flex h-12 flex-1 basis-48 items-center justify-center gap-2 rounded-xl border border-border-strong bg-white text-[13px] font-extrabold tabular-nums text-ink disabled:opacity-40"
        >
          <Copy className="h-4 w-4" /> {copied === "code" ? "코드를 복사했어요" : code ? `코드만 복사 · ${code}` : "코드 발급 중"}
        </button>
      </div>
      <p className="mt-3 break-keep text-[11.5px] leading-relaxed text-ink-soft">
        보상은 동료의 첫 결제 {REFERRAL.holdDays}일 뒤부터 {REFERRAL.expiryMonths}개월 동안 쓸 수 있고, 첫 결제가 환불되면
        취소돼요.{" "}
        <Link to="/terms" className="underline underline-offset-2 hover:text-ink">
          자세한 조건
        </Link>
      </p>
    </div>
  );
}
