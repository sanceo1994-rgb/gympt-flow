import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowRight, Check, Gift, LoaderCircle, X } from "lucide-react";
import logo from "@/assets/pickgympt-logo.png";
import { supabase } from "@/integrations/supabase/client";
import { LegalLinks } from "@/components/LegalLinks";
import { REFERRAL, won } from "@/lib/referral";
import { trackEvent } from "@/lib/analytics";

export const Route = createFileRoute("/invite/$code")({
  head: () => ({
    meta: [
      { title: "초대장이 도착했어요 — 픽짐피티" },
      {
        name: "description",
        content: `동료 트레이너가 픽짐피티에 초대했어요. 가입하면 ${won(REFERRAL.signupGift)} 크레딧을 바로 받아요.`,
      },
    ],
  }),
  component: InvitePage,
});

type Invite = {
  code: string;
  trainer_name: string | null;
  gym: string | null;
  avatar_url: string | null;
};

// Put a photo in /public and set its path here to use it behind the left panel.
const HERO_PHOTO: string | null = null;

function InvitePage() {
  const { code } = Route.useParams();
  const [invite, setInvite] = useState<Invite | null | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    supabase.rpc("get_referral_invite" as never, { p_code: code } as never).then(({ data }) => {
      if (cancelled) return;
      const row = ((data ?? []) as unknown as Invite[])[0] ?? null;
      setInvite(row);
      trackEvent("Referral Invite Opened", { valid: Boolean(row) });
    });
    return () => {
      cancelled = true;
    };
  }, [code]);

  const name = invite?.trainer_name?.trim() || "동료 트레이너";
  const signupHref = invite ? `/login?invite=${encodeURIComponent(invite.code)}` : "/login";

  return (
    <div className="grid min-h-screen bg-white lg:grid-cols-2">
      {/* LEFT — the invitation */}
      <aside className="relative hidden overflow-hidden bg-ink text-white lg:flex">
        {HERO_PHOTO ? (
          <>
            <img src={HERO_PHOTO} alt="" className="absolute inset-0 h-full w-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/10" />
          </>
        ) : (
          <>
            <div className="absolute -right-24 -top-24 h-[28rem] w-[28rem] rounded-full bg-primary/30 blur-3xl" />
            <div className="absolute -bottom-32 left-10 h-[26rem] w-[26rem] rounded-full bg-[#7c3aed]/25 blur-3xl" />
            <div className="absolute inset-0 bg-grid opacity-[0.07]" />
          </>
        )}

        <div className="relative flex h-full w-full flex-col p-10">
          <Link to="/" className="flex items-center gap-2">
            <div className="grid h-9 w-9 place-items-center rounded-xl bg-primary font-black text-white">
              G
            </div>
            <span className="font-extrabold tracking-tight">픽짐피티 PickGymPT</span>
          </Link>

          <div className="mt-auto max-w-[460px]">
            <p className="text-[13px] font-extrabold text-primary">
              {invite === null ? "PT 일정은 간단하게" : "초대장이 도착했어요"}
            </p>
            <h1 className="mt-2 break-keep text-[40px] font-black leading-[1.12]">
              {invite === null ? (
                <>
                  운동은 선생님이,
                  <br />
                  일정은 픽짐피티가.
                </>
              ) : (
                <>
                  {invite === undefined ? "\u00a0" : `${name}님이`}
                  <br />
                  픽짐피티에 초대했어요
                </>
              )}
            </h1>

            {invite !== null && <InviteTicket invite={invite} name={name} className="mt-8" />}

            {invite && (
              <p className="mt-6 flex items-center gap-2 text-[13px] text-white/75">
                <span className="grid h-5 w-5 place-items-center rounded-full bg-primary text-white">
                  <Gift className="h-3 w-3" />
                </span>
                첫 구독 결제를 하면 {name}님도 {won(REFERRAL.reward)}을 받아요
              </p>
            )}
          </div>
        </div>
      </aside>

      {/* RIGHT — what to do next */}
      <main className="relative flex flex-col px-6 pb-10 pt-6 sm:px-10 lg:pt-10">
        <div className="flex items-center justify-between">
          <Link to="/" className="lg:hidden">
            <img src={logo} alt="픽짐피티" className="h-[52px] w-auto object-contain" />
          </Link>
          <Link
            to="/"
            aria-label="닫기"
            className="ml-auto grid h-10 w-10 place-items-center rounded-full text-ink-soft hover:bg-muted hover:text-ink"
          >
            <X className="h-5 w-5" />
          </Link>
        </div>

        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-8">
          {invite === undefined ? (
            <LoaderCircle className="mx-auto h-6 w-6 animate-spin text-primary" />
          ) : invite === null ? (
            <>
              <h2 className="text-[28px] font-black leading-tight text-ink">
                초대 링크를 확인할 수 없어요
              </h2>
              <p className="mt-3 break-keep text-[14px] leading-relaxed text-ink-soft">
                주소가 잘못됐거나 더 이상 쓰지 않는 초대예요. 초대한 분께 링크를 다시 받아도 되고,
                그냥 가입해도 돼요.
              </p>
              <Link
                to="/login"
                className="mt-8 inline-flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-ink text-[15px] font-extrabold text-white hover:brightness-110"
              >
                픽짐피티 시작하기 <ArrowRight className="h-4 w-4" />
              </Link>
            </>
          ) : (
            <>
              <InviteTicket invite={invite} name={name} className="mb-8 lg:hidden" light />
              <h2 className="break-keep text-[30px] font-black leading-[1.2] text-ink">
                {name}님의 초대로
                <br />
                오셨군요
              </h2>
              <p className="mt-3 break-keep text-[14.5px] leading-relaxed text-ink-soft">
                트레이너로 가입하면 <b className="text-ink">{won(REFERRAL.signupGift)} 크레딧</b>이
                바로 들어와요. 크레딧은 구독료에서 자동으로 빠져요.
              </p>

              <div className="mt-6 flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-[13px] font-bold text-emerald-800">
                <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-emerald-500 text-white">
                  <Check className="h-3 w-3" strokeWidth={4} />
                </span>
                <span className="min-w-0">
                  초대 코드 <span className="tabular-nums">{invite.code}</span> 적용됨 · 가입 선물{" "}
                  {won(REFERRAL.signupGift)}
                </span>
              </div>

              <a
                href={signupHref}
                onClick={() => trackEvent("Referral Invite Accepted", {})}
                className="mt-6 inline-flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-primary text-[15px] font-extrabold text-white shadow-pop hover:brightness-110"
              >
                가입하고 {won(REFERRAL.signupGift)} 받기 <ArrowRight className="h-4 w-4" />
              </a>
              <p className="mt-3 text-center text-[12.5px] text-ink-soft">
                카카오톡이나 이메일로 1분이면 끝나요.
              </p>

              <ul className="mt-8 space-y-2.5 border-t border-border pt-6 text-[13px] text-ink">
                {[
                  "학생은 원하는 시간만 고르고, 시간표는 자동으로 짜여요",
                  "나만의 소개 페이지로 새 회원도 받을 수 있어요",
                  "Free 요금제로 바로 시작할 수 있어요",
                ].map((line) => (
                  <li key={line} className="flex items-start gap-2 break-keep">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" strokeWidth={3} />
                    {line}
                  </li>
                ))}
              </ul>

              <p className="mt-8 text-[13px] text-ink-soft">
                이미 계정이 있나요?{" "}
                <Link to="/login" className="font-extrabold text-ink underline underline-offset-2">
                  로그인
                </Link>
              </p>
            </>
          )}
        </div>

        <LegalLinks />
      </main>
    </div>
  );
}

function InviteTicket({
  invite,
  name,
  className = "",
  light = false,
}: {
  invite: Invite | undefined;
  name: string;
  className?: string;
  light?: boolean;
}) {
  return (
    <div
      className={`relative rounded-2xl p-5 text-ink shadow-pop ${light ? "border border-border bg-[#FFF8FB]" : "bg-[#FFF8FB]"} ${className}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {invite?.avatar_url ? (
            <img
              src={invite.avatar_url}
              alt=""
              className="h-11 w-11 shrink-0 rounded-full object-cover"
            />
          ) : (
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary/15 text-[16px] font-black text-primary">
              {name.slice(0, 1)}
            </span>
          )}
          <div className="min-w-0">
            <p className="text-[10.5px] font-bold tracking-[0.18em] text-ink-soft">FROM</p>
            <p className="truncate text-[15px] font-black">{name}</p>
            {invite?.gym && <p className="truncate text-[12px] text-ink-soft">{invite.gym}</p>}
          </div>
        </div>
        <span className="shrink-0 rounded-md border border-primary/40 px-2 py-0.5 text-[10px] font-extrabold tracking-[0.2em] text-primary">
          INVITATION
        </span>
      </div>

      <p className="mt-4 break-keep text-[13.5px] leading-relaxed text-ink/80">
        “매주 카톡으로 시간 묻는 거, 이제 픽짐피티로 끝내요. 같이 써봐요!”
      </p>

      <div className="relative my-4 border-t border-dashed border-ink/15">
        {!light && (
          <>
            <span className="absolute -left-8 -top-2.5 h-5 w-5 rounded-full bg-ink" />
            <span className="absolute -right-8 -top-2.5 h-5 w-5 rounded-full bg-ink" />
          </>
        )}
      </div>

      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold text-ink-soft">가입 선물</p>
          <p className="text-[28px] font-black leading-none text-primary tabular-nums">
            {won(REFERRAL.signupGift)}
            <span className="ml-1 text-[13px] font-extrabold text-ink">크레딧</span>
          </p>
        </div>
        <p className="text-right text-[12px] font-bold tabular-nums text-ink-soft">
          {invite?.code}
        </p>
      </div>
    </div>
  );
}
