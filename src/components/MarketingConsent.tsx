import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import { recordConsents } from "@/lib/consents";

const formatDay = (value: string | Date) =>
  new Date(value).toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric" });

export function MarketingConsent({ userId }: { userId: string }) {
  const [state, setState] = useState<{ agreed: boolean; at: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void supabase
      .from("user_consents" as never)
      .select("agreed,created_at")
      .eq("user_id", userId)
      .eq("kind", "marketing")
      .order("id", { ascending: false })
      .limit(1)
      .then(({ data, error }) => {
        if (cancelled || error) return;
        const row = (data as unknown as { agreed: boolean; created_at: string }[])[0];
        setState({ agreed: row?.agreed ?? false, at: row?.created_at ?? null });
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  // Not loaded: showing "off" here would be a guess about a legal choice.
  if (!state) return null;

  const change = async (agreed: boolean) => {
    setBusy(true);
    setMessage(null);
    const error = await recordConsents(userId, { marketing: agreed });
    setBusy(false);
    if (error) {
      setMessage("변경하지 못했어요. 잠시 후 다시 시도해주세요.");
      return;
    }
    const now = new Date().toISOString();
    setState({ agreed, at: now });
    setMessage(
      `픽짐피티 마케팅 정보 수신에 ${agreed ? "동의했어요" : "동의한 것을 철회했어요"}. (${formatDay(now)})`,
    );
  };

  return (
    <section className="mt-4 rounded-2xl border border-border bg-white p-5 sm:p-6">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h3 className="text-[15px] font-black text-ink">마케팅 정보 수신</h3>
          <p className="mt-1 break-keep text-[12.5px] leading-relaxed text-ink-soft">
            할인, 이벤트, 새 기능 소식을 보내드려요. 일정과 결제 안내는 꺼도 계속 받아요.{" "}
            <Link to="/terms/$id" params={{ id: "3" }} className="underline underline-offset-2 hover:text-ink">
              내용 보기
            </Link>
          </p>
        </div>
        <Switch
          aria-label="마케팅 정보 수신"
          checked={state.agreed}
          disabled={busy}
          onCheckedChange={(checked) => void change(checked)}
        />
      </div>
      {(message || state.at) && (
        <p role="status" className="mt-3 text-[12px] font-bold text-ink-soft">
          {message ?? `${formatDay(state.at!)}에 ${state.agreed ? "동의" : "거부"}했어요.`}
        </p>
      )}
    </section>
  );
}
