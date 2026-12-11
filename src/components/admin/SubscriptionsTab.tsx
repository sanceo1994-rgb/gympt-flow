import { useEffect, useMemo, useState } from "react";
import { CreditCard, Loader2, Pencil, Search } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";

type SubscriptionRow = {
  trainer_id: string;
  trainer_name: string;
  gym: string | null;
  email: string | null;
  joined_at: string;
  plan_id: string;
  plan_name: string;
  monthly_price: number;
  status: Status;
  billing_interval: "monthly" | "annual";
  current_period_start: string | null;
  current_period_end: string | null;
  trial_ends_at: string | null;
  cancel_at_period_end: boolean;
  provider: string | null;
  credit_balance: number;
  last_payment_at: string | null;
  last_payment_amount: number | null;
  last_payment_status: string | null;
  admin_log: AdminLogEntry[];
  updated_at: string;
};

type AdminLogEntry = {
  at: string;
  note: string | null;
  to: { plan_id: string; status: Status };
};

type BillingEvent = {
  id: string;
  event_type: string;
  status: string;
  title: string;
  amount: number;
  occurred_at: string;
};

type Status = "trialing" | "active" | "past_due" | "cancelled" | "incomplete";

const PLANS = [
  { id: "free", label: "Free" },
  { id: "mini", label: "Mini" },
  { id: "basic", label: "Basic" },
  { id: "pro", label: "Pro" },
];

const STATUS: Record<Status, { label: string; tone: string }> = {
  trialing: { label: "체험 중", tone: "bg-sky-50 text-sky-700" },
  active: { label: "이용 중", tone: "bg-emerald-50 text-emerald-700" },
  past_due: { label: "결제 실패", tone: "bg-red-50 text-red-600" },
  cancelled: { label: "해지됨", tone: "bg-zinc-100 text-zinc-500" },
  incomplete: { label: "결제 미완료", tone: "bg-amber-50 text-amber-700" },
};

const EVENT_LABELS: Record<string, string> = {
  subscription_payment: "구독 결제",
  alimtalk_topup: "알림톡 충전",
  referral_credit: "추천 크레딧",
  manual_adjustment: "수동 조정",
};

type Filter = "all" | "paid" | "free" | "past_due" | "cancelling" | "renewing";

const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "전체" },
  { key: "paid", label: "유료" },
  { key: "free", label: "무료" },
  { key: "renewing", label: "7일 내 갱신" },
  { key: "cancelling", label: "해지 예정" },
  { key: "past_due", label: "결제 실패" },
];

const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;
const day = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("ko-KR", { year: "2-digit", month: "2-digit", day: "2-digit" }) : "—";
const isPaid = (row: SubscriptionRow) => row.plan_id !== "free" && row.status !== "cancelled";
const renewsSoon = (row: SubscriptionRow) => {
  if (!isPaid(row) || row.cancel_at_period_end || !row.current_period_end) return false;
  const left = new Date(row.current_period_end).getTime() - Date.now();
  return left >= 0 && left <= 7 * 24 * 60 * 60 * 1000;
};
// Annual plans are 30% off (see calculate_trainer_subscription_price).
const monthlyValue = (row: SubscriptionRow) =>
  row.billing_interval === "annual" ? Math.round(row.monthly_price * 0.7) : row.monthly_price;

function toDateInput(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function SubscriptionsTab() {
  const [rows, setRows] = useState<SubscriptionRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<SubscriptionRow | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    supabase.rpc("admin_trainer_subscriptions" as never).then(({ data, error: loadError }) => {
      if (cancelled) return;
      if (loadError) {
        setError(
          loadError.code === "PGRST202" || loadError.code === "42883"
            ? "구독 관리 기능이 아직 이 DB에 적용되지 않았어요."
            : "구독 정보를 불러오지 못했어요.",
        );
        setRows([]);
        return;
      }
      setError(null);
      setRows((data ?? []) as unknown as SubscriptionRow[]);
    });
    return () => {
      cancelled = true;
    };
  }, [version]);

  const summary = useMemo(() => {
    const list = rows ?? [];
    const paid = list.filter(isPaid);
    return {
      paid: paid.length,
      mrr: paid.filter((r) => r.status === "active").reduce((sum, r) => sum + monthlyValue(r), 0),
      renewing: list.filter(renewsSoon).length,
      cancelling: list.filter((r) => isPaid(r) && r.cancel_at_period_end).length,
      pastDue: list.filter((r) => r.status === "past_due").length,
    };
  }, [rows]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (rows ?? []).filter((row) => {
      if (filter === "paid" && !isPaid(row)) return false;
      if (filter === "free" && isPaid(row)) return false;
      if (filter === "past_due" && row.status !== "past_due") return false;
      if (filter === "cancelling" && !(isPaid(row) && row.cancel_at_period_end)) return false;
      if (filter === "renewing" && !renewsSoon(row)) return false;
      if (!q) return true;
      return [row.trainer_name, row.gym, row.email].some((v) => v?.toLowerCase().includes(q));
    });
  }, [rows, filter, query]);

  return (
    <section className="rounded-2xl border border-border bg-white p-5 shadow-sm sm:p-6">
      <div className="flex items-center gap-2">
        <CreditCard className="h-4 w-4 text-primary" />
        <h2 className="text-[16px] font-black text-ink">트레이너 구독 관리</h2>
      </div>
      <p className="mt-1 text-[12.5px] text-ink-soft">
        요금제·결제 상태·다음 결제일을 보고, 필요하면 직접 바꿀 수 있어요. 바꾼 내용은 기록으로 남아요.
      </p>

      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
        <Stat label="유료 트레이너" value={`${summary.paid}명`} />
        <Stat label="월 환산 매출" value={won(summary.mrr)} hint="이용 중인 유료 구독 기준" />
        <Stat label="7일 내 갱신" value={`${summary.renewing}명`} />
        <Stat label="해지 예정" value={`${summary.cancelling}명`} />
        <Stat label="결제 실패" value={`${summary.pastDue}명`} danger={summary.pastDue > 0} />
      </div>

      <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilter(f.key)}
              className={`h-8 shrink-0 rounded-full px-3 text-[12px] font-extrabold transition ${
                filter === f.key ? "bg-ink text-white" : "bg-surface-muted text-ink-soft hover:bg-muted"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="relative sm:w-64">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="이름·헬스장·이메일 검색"
            className="h-9 w-full rounded-xl border border-border bg-surface-muted pl-10 pr-3 text-[13px] font-semibold text-ink outline-none focus:border-ink focus:bg-white"
          />
        </div>
      </div>

      {error && <p className="mt-3 text-[12px] font-bold text-destructive">{error}</p>}

      <div className="mt-3 overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[880px] text-[13px]">
          <thead className="bg-surface-muted">
            <tr className="text-[11px] font-bold text-ink-soft [&>th]:whitespace-nowrap">
              <th className="px-3 py-2.5 text-left">트레이너</th>
              <th className="px-3 py-2.5 text-center">요금제</th>
              <th className="px-3 py-2.5 text-center">상태</th>
              <th className="px-3 py-2.5 text-center">결제 주기</th>
              <th className="px-3 py-2.5 text-center">다음 결제일</th>
              <th className="px-3 py-2.5 text-right">크레딧</th>
              <th className="px-3 py-2.5 text-right">최근 결제</th>
              <th className="px-3 py-2.5 text-center">관리</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows === null ? (
              <tr>
                <td colSpan={8} className="py-10 text-center">
                  <Loader2 className="mx-auto h-5 w-5 animate-spin text-primary" />
                </td>
              </tr>
            ) : visible.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-10 text-center text-[12.5px] font-semibold text-ink-soft">
                  해당하는 트레이너가 없어요.
                </td>
              </tr>
            ) : (
              visible.map((row) => (
                <tr key={row.trainer_id} className="align-middle">
                  <td className="px-3 py-2.5">
                    <p className="whitespace-nowrap font-bold text-ink">{row.trainer_name}</p>
                    <p className="max-w-[220px] truncate text-[11px] text-ink-soft">
                      {[row.gym ?? "소속 미입력", row.email].filter(Boolean).join(" · ")}
                    </p>
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    <span
                      className={`inline-flex h-6 items-center whitespace-nowrap rounded-full px-2.5 text-[11px] font-extrabold ${
                        row.plan_id === "free" ? "bg-zinc-100 text-zinc-500" : "bg-primary/10 text-primary"
                      }`}
                    >
                      {row.plan_name}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    <span
                      className={`inline-flex h-6 items-center whitespace-nowrap rounded-full px-2.5 text-[11px] font-extrabold ${STATUS[row.status]?.tone ?? ""}`}
                    >
                      {STATUS[row.status]?.label ?? row.status}
                    </span>
                    {row.cancel_at_period_end && row.plan_id !== "free" && (
                      <p className="mt-1 whitespace-nowrap text-[10.5px] font-bold text-amber-700">기간 끝나면 해지</p>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-center text-ink-soft">
                    {row.plan_id === "free" ? "—" : row.billing_interval === "annual" ? "연간" : "월간"}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-center tabular-nums text-ink">
                    {row.plan_id === "free" ? "—" : day(row.current_period_end)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-ink">
                    {row.credit_balance > 0 ? won(row.credit_balance) : "—"}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">
                    {row.last_payment_at ? (
                      <>
                        <p className={row.last_payment_status === "failed" ? "font-bold text-red-600" : "font-bold text-ink"}>
                          {won(row.last_payment_amount ?? 0)}
                        </p>
                        <p className="text-[11px] text-ink-soft">{day(row.last_payment_at)}</p>
                      </>
                    ) : (
                      <span className="text-ink-soft">—</span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    <button
                      type="button"
                      onClick={() => setEditing(row)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-ink text-white hover:brightness-110"
                      title="구독 관리"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {editing && (
        <EditSubscriptionDialog
          row={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            setVersion((v) => v + 1);
          }}
        />
      )}
    </section>
  );
}

function Stat({ label, value, hint, danger }: { label: string; value: string; hint?: string; danger?: boolean }) {
  return (
    <div className="rounded-xl bg-surface-muted px-3.5 py-3" title={hint}>
      <p className="text-[11px] font-bold text-ink-soft">{label}</p>
      <p className={`mt-1 text-[18px] font-black tabular-nums ${danger ? "text-red-600" : "text-ink"}`}>{value}</p>
    </div>
  );
}

function EditSubscriptionDialog({
  row,
  onClose,
  onSaved,
}: {
  row: SubscriptionRow;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [planId, setPlanId] = useState(row.plan_id);
  const [status, setStatus] = useState<Status>(row.status);
  const [billingInterval, setBillingInterval] = useState(row.billing_interval);
  const [periodEnd, setPeriodEnd] = useState(toDateInput(row.current_period_end));
  const [cancelAtEnd, setCancelAtEnd] = useState(row.cancel_at_period_end);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [events, setEvents] = useState<BillingEvent[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    supabase
      .from("trainer_billing_events" as never)
      .select("id,event_type,status,title,amount,occurred_at")
      .eq("trainer_id", row.trainer_id)
      .order("occurred_at", { ascending: false })
      .limit(8)
      .then(({ data }) => {
        if (!cancelled) setEvents((data ?? []) as unknown as BillingEvent[]);
      });
    return () => {
      cancelled = true;
    };
  }, [row.trainer_id]);

  const save = async () => {
    setSaving(true);
    setError(null);
    const { error: saveError } = await supabase.rpc(
      "admin_update_trainer_subscription" as never,
      {
        p_trainer_id: row.trainer_id,
        p_plan_id: planId,
        p_status: status,
        p_billing_interval: billingInterval,
        // End of the chosen day, in the admin's time zone.
        p_current_period_end:
          planId === "free" || !periodEnd ? null : new Date(`${periodEnd}T23:59:59`).toISOString(),
        p_cancel_at_period_end: planId === "free" ? false : cancelAtEnd,
        p_note: note.trim() || null,
      } as never,
    );
    setSaving(false);
    if (saveError) {
      setError("저장하지 못했어요. 잠시 후 다시 시도해주세요.");
      return;
    }
    onSaved();
  };

  const field = "mt-1.5 h-10 w-full rounded-xl bg-surface-muted/80 px-3 text-[14px] font-bold text-ink outline-none focus:bg-white focus:ring-2 focus:ring-primary";
  const log = [...(row.admin_log ?? [])].reverse().slice(0, 5);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-[520px] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{row.trainer_name} 구독 관리</DialogTitle>
          <DialogDescription>
            실제 결제는 일어나지 않아요. 체험 제공, 결제 문제 해결, 수동 연장처럼 직접 바꿔야 할 때 써요.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="text-[12px] font-bold text-ink/65">요금제</span>
            <select value={planId} onChange={(e) => setPlanId(e.target.value)} className={field}>
              {PLANS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-[12px] font-bold text-ink/65">상태</span>
            <select value={status} onChange={(e) => setStatus(e.target.value as Status)} className={field}>
              {(Object.keys(STATUS) as Status[]).map((s) => (
                <option key={s} value={s}>
                  {STATUS[s].label}
                </option>
              ))}
            </select>
          </label>
          {planId !== "free" && (
            <>
              <label className="block">
                <span className="text-[12px] font-bold text-ink/65">결제 주기</span>
                <select
                  value={billingInterval}
                  onChange={(e) => setBillingInterval(e.target.value as "monthly" | "annual")}
                  className={field}
                >
                  <option value="monthly">월간</option>
                  <option value="annual">연간</option>
                </select>
              </label>
              <label className="block">
                <span className="text-[12px] font-bold text-ink/65">다음 결제일 (이용 기간 끝)</span>
                <input type="date" value={periodEnd} onChange={(e) => setPeriodEnd(e.target.value)} className={field} />
              </label>
              <label className="col-span-2 flex items-center gap-2 text-[13px] font-bold text-ink">
                <input
                  type="checkbox"
                  checked={cancelAtEnd}
                  onChange={(e) => setCancelAtEnd(e.target.checked)}
                  className="h-4 w-4 accent-[var(--color-primary)]"
                />
                이용 기간이 끝나면 해지
              </label>
            </>
          )}
          <label className="col-span-2 block">
            <span className="text-[12px] font-bold text-ink/65">바꾸는 이유 (기록용)</span>
            <input
              value={note}
              maxLength={300}
              onChange={(e) => setNote(e.target.value)}
              placeholder="예: 결제 오류로 1주일 연장"
              className={field}
            />
          </label>
        </div>

        <div className="mt-2 rounded-xl bg-surface-muted/60 p-3">
          <p className="text-[12px] font-extrabold text-ink">결제 기록</p>
          {events === null ? (
            <Loader2 className="mt-2 h-4 w-4 animate-spin text-ink-soft" />
          ) : events.length === 0 ? (
            <p className="mt-1 text-[12px] text-ink-soft">아직 결제 기록이 없어요.</p>
          ) : (
            <ul className="mt-1.5 space-y-1">
              {events.map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-3 text-[12px]">
                  <span className="truncate text-ink">
                    {day(e.occurred_at)} · {EVENT_LABELS[e.event_type] ?? e.event_type}
                    {e.status !== "succeeded" && (
                      <span className="ml-1 font-bold text-red-600">({e.status})</span>
                    )}
                  </span>
                  <span className="shrink-0 font-bold tabular-nums text-ink">{won(e.amount)}</span>
                </li>
              ))}
            </ul>
          )}
          {log.length > 0 && (
            <>
              <p className="mt-3 text-[12px] font-extrabold text-ink">관리자 변경 기록</p>
              <ul className="mt-1.5 space-y-1">
                {log.map((entry, index) => (
                  <li key={`${entry.at}-${index}`} className="text-[12px] text-ink-soft">
                    {day(entry.at)} · {PLANS.find((p) => p.id === entry.to?.plan_id)?.label ?? entry.to?.plan_id} /{" "}
                    {STATUS[entry.to?.status]?.label ?? entry.to?.status}
                    {entry.note && ` · ${entry.note}`}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>

        {error && <p className="text-[12px] font-bold text-destructive">{error}</p>}

        <DialogFooter>
          <button type="button" onClick={onClose} className="h-10 rounded-full bg-surface-muted/80 px-4 text-[12px] font-bold">
            취소
          </button>
          <button
            type="button"
            onClick={save}
            disabled={saving}
            className="h-10 rounded-full bg-primary px-4 text-[12px] font-extrabold text-white shadow-pop disabled:opacity-40"
          >
            {saving ? "저장 중..." : "저장"}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
