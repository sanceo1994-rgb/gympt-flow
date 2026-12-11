import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { RosterMemberName } from "@/components/RosterMemberName";
import { loadRosterMemberNames } from "@/lib/roster-member-names";
import React, { useState, useEffect } from "react";
import { useAuth } from "@/hooks/use-auth";
import {
  Check,
  Pencil,
  CreditCard,
  Sparkles,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  Clock3,
  UsersRound,
  MessageSquare,
  Receipt,
  Zap,
  X,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Users,
  CalendarHeart,
  Menu,
} from "lucide-react";
import { OnboardingTour, type TourStep } from "@/components/OnboardingTour";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import { supabase } from "@/integrations/supabase/client";
import { getBrowserStorage } from "@/integrations/supabase/auth-storage";
import { normalizeDisplayName, pickDisplayName } from "@/lib/display-name";
import { formatPhoneNumber } from "@/lib/phone";
import { TrainerRankBadge } from "@/components/TrainerRankBadge";
import { useTrainerRank } from "@/hooks/use-trainer-rank";
import { trackEvent } from "@/lib/analytics";
import { annualPrice, SUBSCRIPTION_PLANS, planBadgeClasses, planById, type PlanId } from "@/lib/subscription-plans";
import { COMPANY } from "@/components/LegalPage";
import { MarketingConsent } from "@/components/MarketingConsent";
import { creditSummary, ReferralPanel, type CreditRow } from "@/components/ReferralPanel";
import { REFERRAL, won } from "@/lib/referral";

export const Route = createFileRoute("/profile")({
  head: () => ({ meta: [{ title: "내 정보 — 픽짐피티" }] }),
  component: ProfilePage,
});

type WeeklySession = {
  counterpartProfileName?: string | null;
  id: string;
  scheduledAt: string;
  durationMinutes?: number;
  status: string;
  counterpart: string;
  dayKey?: string;
  timeLabel?: string;
  avatarUrl?: string | null;
  gym?: string | null;
  note?: string | null;
};

type PointsSummary = {
  total: number;
  week: number;
};

type TrainerSubscriptionRow = {
  id: string;
  plan_id: string;
  status: string;
  billing_interval: string;
  current_period_end: string | null;
  trial_ends_at: string | null;
  cancel_at_period_end: boolean;
  provider: string | null;
};

type TrainerBillingEventRow = {
  id: string;
  event_type: string;
  status: string;
  title: string;
  amount: number;
  currency: string;
  occurred_at: string;
  payment_method_label: string | null;
};

type TrainerReferralCodeRow = {
  id: string;
  code: string;
};

type TrainerReferralRow = {
  id: string;
  status: string;
  created_at: string;
};

type PendingRequest = {
  scheduleId: string;
  weekStart: string;
  responded: boolean;
  confirmed: boolean;
  confirmedAt?: string | null;
};

type TrainerSessionRow = {
  id: string;
  roster_id: string;
  scheduled_at: string;
  duration_minutes: number;
  status: string;
  note: string | null;
  student_rosters:
    | { student_name: string; student_user_id?: string | null }
    | { student_name: string; student_user_id?: string | null }[]
    | null;
};

type StudentSessionRow = {
  id: string;
  scheduled_at: string;
  duration_minutes: number;
  status: string;
  note: string | null;
  trainers: { name: string; gym: string | null } | { name: string; gym: string | null }[] | null;
};

function relationOne<T>(value: T | T[] | null): T | null {
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

// Confirmed selections only know the hour; the actual start minute is on the
// session that begins within that hour.
function sessionWithinHour<T extends { scheduled_at: string; status: string }>(
  sessions: T[],
  slotStart: Date,
) {
  return sessions.find((session) => {
    const offset = new Date(session.scheduled_at).getTime() - slotStart.getTime();
    return session.status !== "cancelled" && offset >= 0 && offset < 3_600_000;
  });
}

function effectiveSessionStatus(status: string, scheduledAt: string) {
  if (status === "cancelled") return "cancelled";
  if (status === "completed") return "completed";
  return new Date(scheduledAt).getTime() < Date.now() ? "completed" : "scheduled";
}

function formatLocalDate(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate(),
  ).padStart(2, "0")}`;
}

function formatKoreanDate(value: string | null | undefined) {
  if (!value) return "-";
  return new Intl.DateTimeFormat("ko-KR", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(value));
}

function makeWeekSlotDate(weekStart: Date, dayOfWeek: number, hour: number) {
  const date = new Date(weekStart);
  date.setDate(date.getDate() + dayOfWeek);
  date.setHours(hour, 0, 0, 0);
  return date;
}

const ULTRAWIDE_QUERY = "(min-width: 1720px)";

// On screens under 1720px, the nav links live inside the "메뉴" sheet that's
// closed by default — step 1 explains the trigger button itself (no sheet
// needed), then opens the sheet for the rest. On ultra-wide screens the nav
// links are already visible in the right rail, so that click-the-button step
// doesn't apply at all.
function getTrainerTourSteps(): TourStep[] {
  const isUltrawide = typeof window !== "undefined" && window.matchMedia(ULTRAWIDE_QUERY).matches;
  // RightRail renders twice (the always-in-DOM-but-CSS-hidden ultra-wide
  // aside, and the mobile sheet's copy) with the SAME ids unless suffixed —
  // document.getElementById would otherwise always resolve to the hidden
  // aside's (zero-size) link instead of the one actually visible in the open
  // sheet, which is exactly why the spotlight used to land in the wrong spot.
  const idSuffix = isUltrawide ? "" : "-mobile";
  const navSteps: TourStep[] = [
    {
      targetId: `tour-nav-students${idSuffix}`,
      badge: `STEP ${isUltrawide ? 1 : 2} · 학생 관리`,
      title: "학생은 여기서 추가해요",
      description:
        "회원 등록부터 잔여 횟수·연락처 관리까지, 트레이너님의 학생들을 한곳에서 관리할 수 있어요.",
      icon: <Users className="h-5 w-5" />,
      inMobileMenu: !isUltrawide,
    },
    {
      targetId: `tour-nav-booking${idSuffix}`,
      badge: `STEP ${isUltrawide ? 2 : 3} · 내 예약화면`,
      title: "학생들이 보는 화면, 직접 꾸며보세요",
      description:
        "소개글, 전문 분야·자격·수상, 대표 사진과 컬러까지 — 트레이너님만의 예약 페이지를 완성하면 학생들이 더 신뢰하고 선택해요.",
      icon: <CalendarHeart className="h-5 w-5" />,
      inMobileMenu: !isUltrawide,
    },
    {
      targetId: `tour-nav-schedule${idSuffix}`,
      badge: `STEP ${isUltrawide ? 3 : 4} · 빠른 일정조율`,
      title: "시간 조율부터 카톡 발송까지, 한 번에",
      description:
        "학생들이 고른 가능 시간을 자동으로 모아 보여드려요. 마음에 들면 바로 확정하고, 카카오톡 알림까지 한 번에 보낼 수 있어요.",
      icon: <Zap className="h-5 w-5" />,
      inMobileMenu: !isUltrawide,
    },
  ];
  if (isUltrawide) return navSteps;
  return [
    {
      targetId: "tour-menu-trigger",
      badge: "STEP 1 · 메뉴 열기",
      title: "여기를 눌러보세요",
      description:
        "프로필을 누르면 학생 관리, 내 예약화면, 빠른 일정조율 등 트레이너님의 모든 기능이 한 곳에 모여있어요.",
      icon: <Menu className="h-5 w-5" />,
      inMobileMenu: false,
    },
    ...navSteps,
  ];
}

function ProfilePage() {
  const { user } = useAuth();
  const meta = (user?.user_metadata ?? {}) as {
    name?: string;
    avatar_url?: string;
    role?: string;
    verified?: boolean;
    phone?: string;
  };
  const [role, setRole] = useState<"trainer" | "student">(
    (meta.role as "trainer" | "student" | undefined) ?? "student",
  );
  const [trainerId, setTrainerId] = useState<string | null>(null);
  const trainerRank = useTrainerRank(trainerId);
  const isVerified = meta.verified !== false; // default true (first 100 trainers)
  const [showOnboardingTour, setShowOnboardingTour] = useState(false);

  // Persisted server-side (trainers.onboarding_seen) rather than localStorage,
  // so the tour stays "seen" across devices/browsers and survives clearing
  // site data — only ever shown once per trainer per tour key.
  const finishOnboardingTour = () => {
    setShowOnboardingTour(false);
    if (user) {
      // supabase-js query builders are lazy "thenables" — the request is only
      // actually sent once something calls .then()/await on them, so this
      // .then() isn't just error-handling, it's what makes the call happen.
      supabase
        .rpc("mark_onboarding_seen" as never, { p_user_id: user.id, p_key: "profile" } as never)
        .then(({ error }) => {
          if (error) console.error("[onboarding] mark_onboarding_seen failed", error.message);
        });
    }
  };

  const [editMode, setEditMode] = useState(false);
  const [profileDetailsOpen, setProfileDetailsOpen] = useState(false);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const avatarInputRef = React.useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [gym, setGym] = useState("");
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  const [assignedTrainer, setAssignedTrainer] = useState<{
    id: string;
    name: string;
    gym: string | null;
  } | null>(null);
  const [pendingRequests, setPendingRequests] = useState<PendingRequest[]>([]);
  const [weeklySessions, setWeeklySessions] = useState<WeeklySession[]>([]);
  const [recentSession, setRecentSession] = useState<WeeklySession | null>(null);
  const [recentHistory, setRecentHistory] = useState<WeeklySession[]>([]);
  const [pointsSummary, setPointsSummary] = useState<PointsSummary>({ total: 0, week: 0 });
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [trainerWeekOffset, setTrainerWeekOffset] = useState(0);

  const [planOpen, setPlanOpen] = useState(false);
  const [alimOpen, setAlimOpen] = useState(false);
  const [currentPlan, setCurrentPlan] = useState<PlanId>("free");
  const [subscription, setSubscription] = useState<TrainerSubscriptionRow | null>(null);
  const [billingEvents, setBillingEvents] = useState<TrainerBillingEventRow[]>([]);
  const [referralCode, setReferralCode] = useState<TrainerReferralCodeRow | null>(null);
  const [referrals, setReferrals] = useState<TrainerReferralRow[]>([]);
  const [credits, setCredits] = useState<CreditRow[]>([]);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [alimUsed] = useState(0);
  const [alimQuota, setAlimQuota] = useState<{ monthly: number; extra: number } | null>(null);
  const navigate = useNavigate();
  const [historyToast, setHistoryToast] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const plan = planById(currentPlan);
  const alimMonthly = alimQuota?.monthly ?? plan.monthlyAlimtalkLimit;
  const alimExtra = alimQuota?.extra ?? 0;
  const alimTotal = Math.max(1, alimMonthly);
  const waitingInvites = referrals.filter((referral) =>
    ["signed_up", "first_schedule_created"].includes(referral.status),
  ).length;
  const totalPaid = billingEvents
    .filter((event) => event.status === "succeeded")
    .reduce((sum, event) => sum + Math.max(0, event.amount ?? 0), 0);
  const billingInterval = subscription?.billing_interval === "annual" ? "annual" : "monthly";
  // Same rule as calculate_trainer_subscription_price() in the database.
  const nextPrice = billingInterval === "annual" ? annualPrice(plan.monthlyPrice) : plan.monthlyPrice;
  const creditToUse = Math.min(
    creditSummary(credits).balance,
    Math.max(0, nextPrice - REFERRAL.minimumPayment),
  );
  const ALIM_PACKS = [
    { qty: 100, price: 5000 },
    { qty: 500, price: 19000, badge: "인기" },
    { qty: 1000, price: 35000, badge: "최대 할인" },
  ];

  useEffect(() => {
    setName(meta.name ?? "");
    setEmail(user?.email ?? "");
    setPhone(meta.phone ? formatPhoneNumber(meta.phone) : "");
  }, [user]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    const loadProfile = async () => {
      setSessionsLoading(true);
      const weekStart = new Date();
      const mondayDistance = (weekStart.getDay() + 6) % 7;
      weekStart.setHours(0, 0, 0, 0);
      weekStart.setDate(weekStart.getDate() - mondayDistance);
      const weekEnd = new Date(weekStart);
      weekEnd.setDate(weekEnd.getDate() + 7);
      const weekStartText = formatLocalDate(weekStart);
      const trainerWeekStart = new Date(weekStart);
      trainerWeekStart.setDate(trainerWeekStart.getDate() + trainerWeekOffset * 7);
      const trainerWeekEnd = new Date(trainerWeekStart);
      trainerWeekEnd.setDate(trainerWeekEnd.getDate() + 7);
      const { data: roleRows } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", user.id);
      const dbRole = (roleRows ?? []).some((row) => row.role === "trainer")
        ? "trainer"
        : (roleRows ?? []).some((row) => row.role === "student")
          ? "student"
          : null;

      if (!cancelled && dbRole) {
        setRole(dbRole);
      }

      const { data: profileRow } = await supabase
        .from("profiles")
        .select("display_name,email")
        .eq("id", user.id)
        .maybeSingle();

      if (!cancelled && profileRow) {
        setName(pickDisplayName(profileRow.display_name, meta.name, user.email?.split("@")[0]) ?? "");
        setEmail(profileRow.email ?? user.email ?? "");
      }

      const { data: pointRows } = await supabase
        .from("points" as never)
        .select("amount,week_start")
        .eq("user_id", user.id);
      if (!cancelled) {
        const rows = (pointRows ?? []) as unknown as { amount: number; week_start: string }[];
        setPointsSummary({
          total: rows.reduce((sum, row) => sum + (row.amount ?? 0), 0),
          week: rows
            .filter((row) => row.week_start === weekStartText)
            .reduce((sum, row) => sum + (row.amount ?? 0), 0),
        });
      }

      const { data: trainerRow } = await supabase
        .from("trainers")
        .select("id,name,gym,onboarding_seen,subscription_plan")
        .eq("user_id", user.id)
        .maybeSingle();

      if (!cancelled && trainerRow) {
        setTrainerId(trainerRow.id);
        setRole("trainer");
        setAssignedTrainer(null);
        setCurrentPlan(planById(trainerRow.subscription_plan).id);
        setName(pickDisplayName(trainerRow.name, meta.name, user.email?.split("@")[0]) ?? "");
        setPhone("");
        setGym(trainerRow.gym ?? "");
        if (!(trainerRow.onboarding_seen ?? []).includes("profile")) setShowOnboardingTour(true);
        setRecentSession(null);
        setRecentHistory([]);
        const [
          subscriptionResult,
          billingResult,
          referralCodeResult,
          referralsResult,
          creditsResult,
        ] = await Promise.all([
          supabase
            .from("trainer_subscriptions" as never)
            .select("id,plan_id,status,billing_interval,current_period_end,trial_ends_at,cancel_at_period_end,provider")
            .eq("trainer_id", trainerRow.id)
            .maybeSingle(),
          supabase
            .from("trainer_billing_events" as never)
            .select("id,event_type,status,title,amount,currency,occurred_at,payment_method_label")
            .eq("trainer_id", trainerRow.id)
            .order("occurred_at", { ascending: false })
            .limit(12),
          supabase
            .from("trainer_referral_codes" as never)
            .select("id,code")
            .eq("trainer_id", trainerRow.id)
            .eq("is_active", true)
            .maybeSingle(),
          supabase
            .from("trainer_referrals" as never)
            .select("id,status,created_at")
            .eq("referrer_trainer_id", trainerRow.id)
            .order("created_at", { ascending: false }),
          supabase
            .from("trainer_credits" as never)
            .select("kind,amount,remaining,status,available_at,expires_at")
            .eq("trainer_id", trainerRow.id),
        ]);

        const loadedSubscription = subscriptionResult.data as TrainerSubscriptionRow | null;
        const { data: quotaRows } = await supabase.rpc(
          "get_trainer_alimtalk_quota" as never,
          { p_trainer_id: trainerRow.id } as never,
        );
        const quota = ((quotaRows ?? []) as unknown as { monthly_limit: number; extra_balance: number }[])[0];
        if (!cancelled && quota) setAlimQuota({ monthly: quota.monthly_limit, extra: quota.extra_balance });
        if (!cancelled) {
          setSubscription(loadedSubscription);
          setCurrentPlan(planById(loadedSubscription?.plan_id ?? trainerRow.subscription_plan).id);
          setBillingEvents((billingResult.data ?? []) as unknown as TrainerBillingEventRow[]);
          setReferrals((referralsResult.data ?? []) as unknown as TrainerReferralRow[]);
          setCredits((creditsResult.data ?? []) as unknown as CreditRow[]);
        }

        const loadedReferralCode = referralCodeResult.data as TrainerReferralCodeRow | null;
        if (!cancelled && loadedReferralCode) {
          setReferralCode(loadedReferralCode);
        } else if (!cancelled) {
          const { data: ensuredCode } = await supabase.rpc(
            "ensure_trainer_referral_code" as never,
            { p_trainer_id: trainerRow.id } as never,
          );
          if (!cancelled) setReferralCode(ensuredCode as TrainerReferralCodeRow | null);
        }

        const { data: scheduleTrainer } = await supabase
          .from("trainer_profiles")
          .select("id")
          .eq("user_id", user.id)
          .maybeSingle();

        const schedule = scheduleTrainer
          ? (
              await supabase
                .from("weekly_schedules")
                .select("id")
                .eq("trainer_id", scheduleTrainer.id)
                .eq("week_start", formatLocalDate(trainerWeekStart))
                .maybeSingle()
            ).data
          : null;

        const { data: weekSessionRows } = await supabase
          .from("pt_sessions")
          .select(
            "id,roster_id,scheduled_at,duration_minutes,status,note,student_rosters(student_name,student_user_id)",
          )
          .eq("trainer_id", trainerRow.id)
          .gte("scheduled_at", trainerWeekStart.toISOString())
          .lt("scheduled_at", trainerWeekEnd.toISOString())
          .order("scheduled_at", { ascending: true });
        const weekSessions = (weekSessionRows ?? []) as TrainerSessionRow[];

        const confirmedSessions: WeeklySession[] = [];
        if (schedule) {
          const { data: confirmedSelections } = await supabase
            .from("student_selections")
            .select("id,slot_id,student_user_id,student_name,status")
            .eq("schedule_id", schedule.id)
            .eq("status", "confirmed");

          const studentUserIds = [
            ...new Set(
              (confirmedSelections ?? [])
                .map((selection) => selection.student_user_id)
                .filter((studentUserId): studentUserId is string => Boolean(studentUserId)),
            ),
          ];
          const [{ data: studentProfiles }, memberNames] = await Promise.all([
            studentUserIds.length ? supabase.rpc("get_my_student_avatars") : { data: [] },
            studentUserIds.length ? loadRosterMemberNames() : new Map(),
          ]);
          const avatarByUserId = new Map(
            ((studentProfiles ?? []) as { id: string; avatar_url: string | null }[]).map(
              (profile) => [profile.id, profile.avatar_url],
            ),
          );

          const slotIds = [
            ...new Set(
              (confirmedSelections ?? [])
                .map((selection) => selection.slot_id)
                .filter((slotId): slotId is string => Boolean(slotId)),
            ),
          ];
          const { data: slots } = slotIds.length
            ? await supabase
                .from("time_slots")
                .select("id,day_of_week,hour")
                .in("id", slotIds)
            : { data: [] };

          const slotById = new Map((slots ?? []).map((slot) => [slot.id, slot]));
          const dayKeys = ["월", "화", "수", "목", "금", "토", "일"];
          for (const selection of confirmedSelections ?? []) {
            if (!selection.slot_id) continue;
            const slot = slotById.get(selection.slot_id);
            if (!slot) continue;
            const slotStart = makeWeekSlotDate(trainerWeekStart, slot.day_of_week, slot.hour);
            const session = sessionWithinHour(
              weekSessions.filter(
                (row) =>
                  relationOne(row.student_rosters)?.student_user_id === selection.student_user_id,
              ),
              slotStart,
            );
            const startsAt = session ? new Date(session.scheduled_at) : slotStart;
            confirmedSessions.push({
              id: selection.id,
              scheduledAt: startsAt.toISOString(),
              durationMinutes: session?.duration_minutes,
              status: "scheduled",
              counterpart: (session && relationOne(session.student_rosters)?.student_name) ?? selection.student_name,
              counterpartProfileName: session ? memberNames.get(session.roster_id) : null,
              dayKey: dayKeys[slot.day_of_week],
              timeLabel: `${String(slot.hour).padStart(2, "0")}:${String(startsAt.getMinutes()).padStart(2, "0")}`,
              avatarUrl: avatarByUserId.get(selection.student_user_id) ?? null,
              note: null,
            });
          }
        }

        if (!cancelled) {
          const confirmedNames = new Set(confirmedSessions.map((session) => session.counterpart));
          const unregisteredManualSessions = weekSessions
            .filter((session) => {
              const roster = relationOne(session.student_rosters);
              if (!roster) return true;
              return !roster.student_user_id && !confirmedNames.has(roster.student_name);
            })
            .map((session) => ({
              id: session.id,
              scheduledAt: session.scheduled_at,
              durationMinutes: session.duration_minutes,
              status: session.status,
              counterpart:
                relationOne(session.student_rosters)?.student_name ?? "학생 이름 확인 필요",
              note: session.note,
            }));

          setWeeklySessions(
            [...confirmedSessions, ...unregisteredManualSessions].sort(
              (a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime(),
            ),
          );
        }
      } else if (dbRole !== "trainer") {
        let roster = (
          await supabase
            .from("student_rosters")
            .select("trainer_id")
            .eq("student_user_id", user.id)
            .limit(1)
            .maybeSingle()
        ).data;

        if (!roster && user.email) {
          roster = (
            await supabase
              .from("student_rosters")
              .select("trainer_id")
              .eq("student_email", user.email.toLowerCase())
              .limit(1)
              .maybeSingle()
          ).data;
        }

        if (roster) {
          const { data: assigned } = await supabase
            .from("trainers")
            .select("id,name,gym,user_id")
            .eq("id", roster.trainer_id)
            .maybeSingle();
          if (!cancelled) {
            setAssignedTrainer(
              assigned
                ? { ...assigned, name: pickDisplayName(assigned.name) ?? "트레이너" }
                : null,
            );
          }

          if (assigned?.user_id) {
            const { data: trainerProfile } = await supabase
              .from("trainer_profiles")
              .select("id")
              .eq("user_id", assigned.user_id)
              .maybeSingle();
            if (trainerProfile?.id) {
              const thisWeekMonday = `${weekStart.getFullYear()}-${String(weekStart.getMonth() + 1).padStart(2, "0")}-${String(weekStart.getDate()).padStart(2, "0")}`;
              const { data: requestedSchedules } = await supabase
                .from("weekly_schedules")
                .select("id,week_start")
                .eq("trainer_id", trainerProfile.id)
                .not("request_sent_at", "is", null)
                .gte("week_start", thisWeekMonday)
                .order("week_start", { ascending: true });
              const scheduleIds = (requestedSchedules ?? []).map((s) => s.id);
              const [{ data: recipientRows }, { data: ownSelections }] = scheduleIds.length
                ? await Promise.all([
                    supabase
                      .from("schedule_request_recipients" as never)
                      .select("schedule_id")
                      .eq("student_user_id", user.id)
                      .in("schedule_id", scheduleIds),
                    supabase
                      .from("student_selections")
                      .select("schedule_id,status,slot_id")
                      .eq("student_user_id", user.id)
                      .in("schedule_id", scheduleIds),
                  ])
                : [
                    { data: [] as { schedule_id: string }[] },
                    { data: [] as { schedule_id: string; status: string; slot_id: string | null }[] },
                  ];
              const recipientIds = new Set(
                ((recipientRows ?? []) as unknown as { schedule_id: string }[]).map((s) => s.schedule_id),
              );
              const visibleSchedules = (requestedSchedules ?? []).filter((s) => recipientIds.has(s.id));
              const respondedIds = new Set((ownSelections ?? []).map((s) => s.schedule_id));
              const confirmedRows = (ownSelections ?? []).filter(
                (s) => s.status === "confirmed" && s.slot_id,
              );
              const confirmedSlotIds = [
                ...new Set(confirmedRows.flatMap((s) => (s.slot_id ? [s.slot_id] : []))),
              ];
              const { data: confirmedSlots } = confirmedSlotIds.length
                ? await supabase
                    .from("time_slots")
                    .select("id,day_of_week,hour")
                    .in("id", confirmedSlotIds)
                : { data: [] as { id: string; day_of_week: number; hour: number }[] };
              const slotById = new Map((confirmedSlots ?? []).map((slot) => [slot.id, slot]));
              const { data: ownSessions } = confirmedRows.length
                ? await supabase
                    .from("pt_sessions")
                    .select("scheduled_at,status")
                    .eq("student_user_id", user.id)
                    .gte("scheduled_at", weekStart.toISOString())
                : { data: [] as { scheduled_at: string; status: string }[] };
              const confirmedBySchedule = new Map<string, string>();
              for (const row of confirmedRows) {
                if (!row.slot_id) continue;
                const slot = slotById.get(row.slot_id);
                const schedule = (requestedSchedules ?? []).find((s) => s.id === row.schedule_id);
                if (!slot || !schedule) continue;
                const confirmedDate = makeWeekSlotDate(
                  new Date(`${schedule.week_start}T00:00:00`),
                  slot.day_of_week,
                  slot.hour,
                );
                confirmedBySchedule.set(
                  row.schedule_id,
                  sessionWithinHour(ownSessions ?? [], confirmedDate)?.scheduled_at ??
                    confirmedDate.toISOString(),
                );
              }
              if (!cancelled) {
                setPendingRequests(
                  visibleSchedules.map((s) => ({
                    scheduleId: s.id,
                    weekStart: s.week_start,
                    responded: respondedIds.has(s.id),
                    confirmed: confirmedBySchedule.has(s.id),
                    confirmedAt: confirmedBySchedule.get(s.id) ?? null,
                  })),
                );
              }
            }
          }
        } else if (!cancelled) {
          setAssignedTrainer(null);
          setPendingRequests([]);
        }

        const [{ data: sessions }, { data: recent }] = await Promise.all([
          supabase
            .from("pt_sessions")
            .select("id,scheduled_at,duration_minutes,status,note,trainers(name,gym)")
            .eq("student_user_id", user.id)
            .neq("status", "cancelled")
            .gte("scheduled_at", new Date().toISOString())
            .order("scheduled_at", { ascending: true }),
          supabase
            .from("pt_sessions")
            .select("id,scheduled_at,duration_minutes,status,note,trainers(name,gym)")
            .eq("student_user_id", user.id)
            .lte("scheduled_at", new Date().toISOString())
            .order("scheduled_at", { ascending: false })
            .limit(8),
        ]);
        if (!cancelled) {
          setWeeklySessions(
            ((sessions ?? []) as StudentSessionRow[]).map((session) => {
              const trainer = relationOne(session.trainers);
              return {
                id: session.id,
                scheduledAt: session.scheduled_at,
                durationMinutes: session.duration_minutes,
                status: effectiveSessionStatus(session.status, session.scheduled_at),
                counterpart: pickDisplayName(trainer?.name) ?? "트레이너",
                gym: trainer?.gym ?? null,
                note: session.note,
              };
            }),
          );
          const recentRows = (recent ?? []) as StudentSessionRow[];
          const recentMapped = recentRows.map((recentRow) => {
            const recentTrainer = relationOne(recentRow.trainers);
            return {
              id: recentRow.id,
              scheduledAt: recentRow.scheduled_at,
              durationMinutes: recentRow.duration_minutes,
              status: effectiveSessionStatus(recentRow.status, recentRow.scheduled_at),
              counterpart: pickDisplayName(recentTrainer?.name) ?? "트레이너",
              gym: recentTrainer?.gym ?? null,
              note: recentRow.note,
            };
          });
          setRecentSession(recentMapped.find((s) => s.status !== "cancelled") ?? null);
          setRecentHistory(recentMapped);
        }
      } else if (!cancelled) {
        setAssignedTrainer(null);
        setPendingRequests([]);
        setWeeklySessions([]);
        setRecentSession(null);
        setRecentHistory([]);
      }
      if (!cancelled) setSessionsLoading(false);
    };

    loadProfile();
    return () => {
      cancelled = true;
    };
  }, [user?.id, trainerWeekOffset]);

  const save = async () => {
    const normalizedName = normalizeDisplayName(name);
    if (!normalizedName) {
      setHistoryToast("이름에 손상된 문자가 포함되어 있어요. 이름을 다시 입력해주세요.");
      setTimeout(() => setHistoryToast(null), 3000);
      return;
    }
    try {
      if (user) {
        const normalizedPhone = formatPhoneNumber(phone);
        await supabase.auth.updateUser({
          data: { name: normalizedName, full_name: normalizedName, phone: normalizedPhone },
        });
        await supabase.from("profiles").update({ display_name: normalizedName, email }).eq("id", user.id);

        if (role === "trainer") {
          await supabase
            .from("trainers")
            .upsert(
              {
                user_id: user.id,
                name: normalizedName,
                gym: gym || null,
              },
              { onConflict: "user_id" },
            );
        }
      } else {
        const storage = getBrowserStorage();
        const cur = JSON.parse(storage?.getItem("gympt-user") ?? "{}");
        storage?.setItem("gympt-user", JSON.stringify({ ...cur, name: normalizedName, email }));
        window.dispatchEvent(new Event("gympt-auth"));
      }
      setName(normalizedName);
    } catch {}
    setSaved(true);
    setEditMode(false);
    setTimeout(() => setSaved(false), 2000);
  };

  const handleAvatarFile = async (file: File) => {
    if (!user || String(user.id).startsWith("virtual-")) {
      setHistoryToast("로그인 후 이용해주세요.");
      setTimeout(() => setHistoryToast(null), 2400);
      return;
    }
    if (!file.type.startsWith("image/")) {
      setHistoryToast("이미지 파일만 업로드할 수 있어요.");
      setTimeout(() => setHistoryToast(null), 2400);
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setHistoryToast("5MB 이하의 이미지만 업로드할 수 있어요.");
      setTimeout(() => setHistoryToast(null), 2400);
      return;
    }
    setAvatarUploading(true);
    try {
      const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
      const path = `${user.id}/${Date.now()}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from("avatars")
        .upload(path, file, { cacheControl: "3600", upsert: true });
      if (uploadError) throw uploadError;
      const { data: publicUrlData } = supabase.storage.from("avatars").getPublicUrl(path);
      const publicUrl = publicUrlData.publicUrl;

      await supabase.auth.updateUser({ data: { avatar_url: publicUrl } });
      await supabase.from("profiles").update({ avatar_url: publicUrl }).eq("id", user.id);
      if (role === "trainer") {
        await supabase.from("trainers").update({ avatar_url: publicUrl }).eq("user_id", user.id);
      }
      setAvatarPreview(publicUrl);
      setHistoryToast("프로필 사진을 변경했어요.");
    } catch {
      setHistoryToast("사진 업로드에 실패했어요. 다시 시도해주세요.");
    } finally {
      setAvatarUploading(false);
      setTimeout(() => setHistoryToast(null), 2400);
    }
  };


  const copyInvite = () => {
    const code = referralCode?.code;
    if (!code) {
      setHistoryToast("초대 코드가 아직 준비되지 않았어요");
      setTimeout(() => setHistoryToast(null), 1800);
      return;
    }
    const origin = typeof window !== "undefined" ? window.location.origin : "https://pickgympt.kr";
    const inviteLink = `${origin}/login?invite=${encodeURIComponent(code)}`;
    try {
      navigator.clipboard.writeText(inviteLink);
    } catch {}
    trackEvent("Referral Link Copied", { source: "profile" });
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const shareInvite = async () => {
    const code = referralCode?.code;
    if (!code) return;
    const data = {
      title: "픽짐피티 초대",
      text: `PT 일정 조율은 픽짐피티로! 이 링크로 가입하면 ${won(REFERRAL.signupGift)} 크레딧을 받아요.`,
      url: `${window.location.origin}/login?invite=${encodeURIComponent(code)}`,
    };
    if (!navigator.share) {
      copyInvite();
      return;
    }
    try {
      await navigator.share(data);
      trackEvent("Referral Link Shared", { source: "profile" });
    } catch (error) {
      // Closing the share sheet is not a failure.
      if ((error as Error).name !== "AbortError") copyInvite();
    }
  };

  const changePlan = async (nextPlanId: PlanId) => {
    if (!trainerId) return;
    const next = planById(nextPlanId);
    const resuming =
      next.id === currentPlan && subscription?.cancel_at_period_end === true && next.monthlyPrice > 0;
    if (next.id === currentPlan && !resuming) {
      setPlanOpen(false);
      return;
    }
    // Paid plans change only after the payment goes through.
    if (next.monthlyPrice > 0 && !resuming) {
      setPlanOpen(false);
      void navigate({ to: "/checkout", search: { plan: next.id, billing: billingInterval } });
      return;
    }
    setPlanOpen(false);
    const { data, error } = await supabase.rpc(
      "set_trainer_subscription_plan" as never,
      { p_trainer_id: trainerId, p_plan_id: next.id } as never,
    );
    if (error) {
      setHistoryToast("요금제 변경에 실패했어요. 잠시 후 다시 시도해주세요");
    } else {
      const row = data as TrainerSubscriptionRow;
      setSubscription(row);
      setCurrentPlan(planById(row.plan_id).id);
      setHistoryToast(
        resuming
          ? "해지 예약을 취소했어요. 계속 이용할 수 있어요"
          : row.cancel_at_period_end
            ? "결제한 기간이 끝나면 Free로 바뀌어요"
            : `${planById(row.plan_id).name} 요금제로 변경되었어요`,
      );
    }
    setTimeout(() => setHistoryToast(null), 2200);
  };

  return (
    <AppShell>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-primary">계정</p>
          <h1 className="mt-0.5 text-[22px] sm:text-[28px] font-black text-ink leading-tight">
            내 정보
          </h1>
          <p className="mt-1 text-[12px] sm:text-[13.5px] text-ink-soft">
            기본 정보와 {role === "trainer" ? "결제·초대 내역" : "프로필"}을 한눈에 확인해요.
          </p>
        </div>
        {!editMode && (
          <div className="flex shrink-0 gap-2">
            {role === "trainer" && (
              <Link
                to="/booking"
                className="inline-flex h-9 items-center rounded-full bg-surface-muted px-3.5 text-[11.5px] font-extrabold text-ink hover:bg-muted"
              >
                내 소개 꾸미기
              </Link>
            )}
            <button
              onClick={() => setEditMode(true)}
              className="h-9 shrink-0 px-3.5 rounded-full bg-ink text-white text-[11.5px] font-extrabold inline-flex items-center gap-1.5 hover:brightness-110"
            >
              <Pencil className="h-3.5 w-3.5" /> <span className="hidden sm:inline">정보 수정</span><span className="sm:hidden">수정</span>
            </button>
          </div>
        )}
      </div>

      <div className="mt-2 grid gap-2 lg:grid-cols-[180px_1fr] lg:gap-3">
        {/* Avatar card */}
        <div className="flex items-center gap-3 rounded-2xl border border-border bg-white p-2.5 text-left sm:p-3 lg:block lg:text-center">
          <div className="relative shrink-0 lg:inline-block">
            <div className="relative mx-auto h-14 w-14 sm:h-16 sm:w-16 lg:h-20 lg:w-20">
              {avatarPreview || meta.avatar_url ? (
                <img
                  src={avatarPreview || meta.avatar_url}
                  alt=""
                  className={`h-full w-full rounded-xl object-cover ring-2 ring-border lg:rounded-2xl ${avatarUploading ? "opacity-50" : ""}`}
                />
              ) : (
                <div
                  className={`grid h-full w-full place-items-center rounded-xl bg-primary/15 text-[20px] font-black text-primary sm:text-[24px] lg:rounded-2xl lg:text-[28px] ${avatarUploading ? "opacity-50" : ""}`}
                >
                  {(name || "?")[0]}
                </div>
              )}
              {role === "trainer" && trainerRank && (
                <TrainerRankBadge rank={trainerRank} />
              )}
              {role === "trainer" && isVerified && (
                <VerifiedBadge />
              )}
            </div>
          </div>
          <div className="min-w-0 flex-1 lg:mt-2">
            <p className="truncate text-[14px] font-extrabold text-ink">{name || "이름 없음"}</p>
            <span className="mt-1 inline-flex h-5 items-center rounded-full bg-primary/10 px-2.5 text-[10.5px] font-extrabold text-primary">
              {role === "trainer" ? "트레이너" : "회원"}
            </span>
            {editMode && (
              <>
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleAvatarFile(file);
                    e.target.value = "";
                  }}
                />
                <button
                  onClick={() => avatarInputRef.current?.click()}
                  disabled={avatarUploading}
                  className="mt-2 h-8 w-full rounded-xl border border-border-strong bg-white text-[11.5px] font-bold text-ink hover:bg-muted disabled:opacity-50 lg:mt-3 lg:h-9"
                >
                  {avatarUploading ? "업로드 중..." : "사진 변경"}
                </button>
              </>
            )}
          </div>
        </div>

        {/* Info / Form */}
        <div className="rounded-2xl border border-border bg-white p-2.5 sm:p-5">
          <div className="grid gap-2.5 sm:grid-cols-2 sm:gap-3">
            <div className={!editMode ? "hidden sm:block" : ""}>
              <Field label="이름" value={name} onChange={setName} editable={editMode} />
            </div>
            <div className={!editMode && !profileDetailsOpen ? "hidden sm:block" : ""}>
              <Field
                label="이메일"
                value={email}
                onChange={setEmail}
                type="email"
                editable={editMode}
              />
            </div>
            <div className={!editMode && !profileDetailsOpen ? "hidden sm:block" : ""}>
              <Field
                label="휴대폰"
                value={phone}
                onChange={(v) => setPhone(formatPhoneNumber(v))}
                placeholder="010-0000-0000"
                editable={editMode}
              />
            </div>
            {role === "trainer" && (
              <Field label="소속 헬스장" value={gym} onChange={setGym} editable={editMode} />
            )}
            {role === "student" && (
              <div className="block">
                <span className="text-[11px] font-bold uppercase tracking-wider text-ink-soft">
                  담당 트레이너
                </span>
                {assignedTrainer ? (
                  <div className="mt-1 flex h-10 items-center gap-2.5 rounded-xl border border-border bg-surface-muted px-3">
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white text-[11px] font-black text-primary ring-1 ring-border">
                      {assignedTrainer.name[0]}
                    </span>
                    <div className="min-w-0 flex-1 leading-tight">
                      <Link
                        to="/booking"
                        search={{ trainer: assignedTrainer.id }}
                        className="font-extrabold text-[13px] text-ink hover:text-primary"
                      >
                        {assignedTrainer.name} 트레이너
                      </Link>
                      <p className="mt-0.5 truncate text-[10.5px] text-muted-foreground">
                        {assignedTrainer.gym || "소속 센터 준비 중"}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="mt-1 flex h-10 items-center rounded-xl border border-border bg-surface-muted px-3 text-[12px] text-ink-soft">
                    연결된 담당 트레이너가 없습니다.
                  </div>
                )}
              </div>
            )}
            {role === "student" && (
              <div className="grid grid-cols-2 gap-2 sm:col-span-2">
                <div className="rounded-xl border border-primary/15 bg-primary/[0.04] px-3 py-2">
                  <p className="text-[10.5px] font-bold uppercase tracking-wider text-primary">
                    이번 주 점수
                  </p>
                  <p className="mt-0.5 text-[16px] font-black text-ink tabular-nums">
                    {pointsSummary.week}P
                  </p>
                </div>
                <div className="rounded-xl border border-border bg-surface-muted px-3 py-2">
                  <p className="text-[10.5px] font-bold uppercase tracking-wider text-ink-soft">
                    누적 점수
                  </p>
                  <p className="mt-0.5 text-[16px] font-black text-ink tabular-nums">
                    {pointsSummary.total}P
                  </p>
                </div>
              </div>
            )}
            {!editMode && (
              <button
                type="button"
                onClick={() => setProfileDetailsOpen((open) => !open)}
                className="sm:hidden flex h-8 items-center justify-center gap-1.5 rounded-xl border border-border bg-white text-[11.5px] font-extrabold text-ink-soft"
              >
                {profileDetailsOpen ? "연락처 접기" : "이메일 / 휴대폰 보기"}
                <ChevronDown className={`h-3.5 w-3.5 transition ${profileDetailsOpen ? "rotate-180" : ""}`} />
              </button>
            )}
          </div>
          {editMode && (
            <div className="mt-4 flex items-center gap-2">
              <button
                onClick={save}
                className="h-10 px-4 rounded-full bg-primary text-white text-[12.5px] font-extrabold inline-flex items-center gap-1.5 hover:brightness-110 shadow-pop"
              >
                <Check className="h-4 w-4" /> 저장하기
              </button>
              <button
                onClick={() => setEditMode(false)}
                className="h-10 px-4 rounded-full bg-white border border-border text-ink text-[12.5px] font-bold"
              >
                취소
              </button>
              {saved && <span className="text-[12px] font-bold text-primary">저장되었어요 ✓</span>}
            </div>
          )}
        </div>
      </div>

      {showOnboardingTour && (
        <OnboardingTour steps={getTrainerTourSteps()} onFinish={finishOnboardingTour} />
      )}

      <WeeklyScheduleSummary
        role={role}
        sessions={weeklySessions}
        recentSession={recentSession}
        recentHistory={recentHistory}
        pointsSummary={pointsSummary}
        loading={sessionsLoading}
        pendingRequests={pendingRequests}
        trainerId={assignedTrainer?.id}
        weekOffset={trainerWeekOffset}
        onWeekOffsetChange={setTrainerWeekOffset}
      />

      {/* Trainer-only sections */}
      {role === "trainer" && (
        <div className="mt-4 grid lg:grid-cols-2 gap-4">
          {/* Unified Subscription card (현재구독 + 알림톡 + 결제내역) */}
          <div className="rounded-2xl border border-border bg-white p-5 sm:p-6 lg:col-span-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 min-w-0">
                <span className="h-9 w-9 rounded-xl bg-ink text-white grid place-items-center shrink-0">
                  <CreditCard className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-ink-soft">
                    구독
                  </p>
                  <h3 className="text-[16px] font-black text-ink leading-tight truncate">
                    픽짐피티 {plan.name} · 월 {plan.monthlyPrice.toLocaleString()}원
                  </h3>
                </div>
              </div>
              <span className="shrink-0 inline-flex items-center px-2 h-6 rounded-full bg-primary/10 text-primary text-[10.5px] font-extrabold">
                {subscription?.cancel_at_period_end
                  ? "기간 끝나면 해지"
                  : subscription?.status === "past_due"
                    ? "결제 실패"
                    : subscription?.status === "trialing"
                      ? "체험 중"
                      : subscription?.status === "active" || !subscription
                        ? "구독 활성"
                        : "구독 상태 확인 중"}
              </span>
            </div>

            <div className="mt-5 grid sm:grid-cols-2 gap-4">
              <div className="rounded-xl bg-surface-muted border border-border p-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-ink-soft mb-3">
                  현재 구독
                </p>
                <ul className="space-y-2.5">
                  <BillingRow
                    label="포함 한도"
                    value={`학생 ${plan.activeStudentLimit}명 · 알림톡 월 ${alimMonthly.toLocaleString()}건${alimExtra > 0 ? ` + 추가 ${alimExtra.toLocaleString()}건` : ""}`}
                  />
                  <BillingRow label="다음 결제일" value={formatKoreanDate(subscription?.current_period_end)} />
                  <BillingRow
                    label="누적 결제"
                    value={`${totalPaid.toLocaleString()}원`}
                  />
                  <BillingRow
                    label="다음 결제에 쓸 크레딧"
                    value={won(creditToUse)}
                  />
                  <BillingRow
                    label="다음 결제 예정금액"
                    value={won(nextPrice - creditToUse)}
                  />
                </ul>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    onClick={() => setPlanOpen(true)}
                    className="h-9 px-3 rounded-full bg-primary text-white text-[11.5px] font-extrabold hover:brightness-110"
                  >
                    요금제 변경
                  </button>
                  <button className="h-9 px-3 rounded-full bg-white border border-border-strong text-[11.5px] font-bold text-ink hover:bg-muted">
                    결제 수단
                  </button>
                  <button
                    onClick={() => setCancelOpen(true)}
                    className="h-9 px-3 rounded-full bg-white border border-border text-[11.5px] font-bold text-ink-soft hover:text-ink hover:bg-muted"
                  >
                    해지·환불
                  </button>
                </div>
              </div>

              <div className="rounded-xl bg-surface-muted border border-border p-4">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-1.5">
                    <span className="h-6 w-6 rounded-md bg-[#FEE500] text-[#191600] grid place-items-center">
                      <MessageSquare className="h-3 w-3" />
                    </span>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-ink-soft">
                      알림톡 잔여량
                    </p>
                  </div>
                  <button
                    onClick={() => setAlimOpen(true)}
                    className="h-7 px-2.5 rounded-full bg-ink text-white text-[10.5px] font-extrabold inline-flex items-center gap-1"
                  >
                    <Zap className="h-3 w-3" /> 충전
                  </button>
                </div>
                <p className="text-[20px] font-black text-ink leading-tight">
                  {(Math.max(0, alimMonthly - alimUsed) + alimExtra).toLocaleString()}
                  <span className="text-[12px] text-ink-soft font-bold">건 남음</span>
                </p>
                <div className="mt-3">
                  <div className="flex items-center justify-between text-[11px] font-bold text-ink-soft mb-1.5">
                    <span>이번 달 사용</span>
                    <span className="tabular-nums text-ink">
                      {alimUsed.toLocaleString()} / {alimMonthly.toLocaleString()}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-white border border-border overflow-hidden">
                    <div
                      className="h-full bg-primary rounded-full transition-all"
                      style={{ width: `${Math.min(100, (alimUsed / alimTotal) * 100)}%` }}
                    />
                  </div>
                  <p className="mt-2 text-[11px] text-ink-soft leading-relaxed">
                    매월 1일 {alimMonthly.toLocaleString()}건 자동 충전.
                    {alimExtra > 0 ? ` 추가 ${alimExtra.toLocaleString()}건은 다 쓸 때까지 남아요.` : ""}
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-4 border-t border-border pt-4">
              <button
                onClick={() => setHistoryOpen((v) => !v)}
                className="w-full flex items-center justify-between gap-2 h-10 px-3 rounded-xl bg-white border border-border hover:bg-muted transition"
              >
                <span className="inline-flex items-center gap-2 text-[12.5px] font-extrabold text-ink">
                  <Receipt className="h-4 w-4" /> 결제 내역 보기
                  <span className="text-[11px] font-bold text-ink-soft">({billingEvents.length}건)</span>
                </span>
                <span
                  className={`text-ink-soft text-[11px] font-bold transition-transform ${historyOpen ? "rotate-180" : ""}`}
                >
                  ▾
                </span>
              </button>
              {historyOpen && (
                <ul className="mt-2 divide-y divide-border rounded-xl border border-border bg-white animate-in fade-in slide-in-from-top-1">
                  {billingEvents.length === 0 && (
                    <li className="py-5 px-4 text-[12.5px] font-semibold text-ink-soft">
                      아직 결제 내역이 없어요. 실제 결제가 붙으면 이 영역에 영수증 이벤트가 쌓입니다.
                    </li>
                  )}
                  {billingEvents.map((p) => (
                    <li key={p.id} className="py-3 px-4 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[13px] font-extrabold text-ink truncate">{p.title}</p>
                        <p className="text-[11.5px] text-ink-soft truncate">
                          {formatKoreanDate(p.occurred_at)} · {p.payment_method_label ?? p.status}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-[14px] font-black text-ink tabular-nums">
                          {p.amount.toLocaleString()}원
                        </p>
                        <button className="text-[10.5px] text-ink-soft hover:text-ink underline underline-offset-2">
                          영수증
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <ReferralPanel
            code={referralCode?.code ?? null}
            credits={credits}
            waitingInvites={waitingInvites}
            monthlyPrice={plan.monthlyPrice}
            copied={copied}
            onCopy={copyInvite}
            onShare={() => void shareInvite()}
          />
        </div>
      )}

      {user && <MarketingConsent userId={user.id} />}

      <div className="flex justify-center pb-4 pt-10">
        <Link
          to="/account/delete"
          className="text-[10.5px] font-medium text-muted-foreground/70 underline underline-offset-4 hover:text-destructive"
        >
          회원 탈퇴
        </Link>
      </div>

      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>해지·환불 신청</DialogTitle>
            <DialogDescription>이메일로 신청하면 3영업일 안에 처리해드려요. 위약금은 없어요.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            {[
              ["해지", "다음 결제부터 멈추고, 결제한 기간이 끝날 때까지 계속 써요."],
              ["즉시 해지와 환불", "바로 끝내고, 이용한 만큼을 뺀 금액을 돌려받아요."],
            ].map(([kind, text]) => (
              <a
                key={kind}
                href={`mailto:${COMPANY.email}?subject=${encodeURIComponent(`[픽짐피티] ${kind} 신청`)}&body=${encodeURIComponent(`계정 이메일: ${user?.email ?? ""}\n요금제: ${plan.name}\n결제일:\n신청 사유(선택):`)}`}
                className="rounded-xl border border-border p-4 hover:border-ink"
              >
                <span className="block text-[14px] font-black text-ink">{kind} 신청하기</span>
                <span className="mt-1 block break-keep text-[12.5px] text-ink-soft">{text}</span>
              </a>
            ))}
          </div>
          <p className="text-[12px] text-ink-soft">
            메일 앱이 열리지 않으면 {COMPANY.email}로 보내주세요.{" "}
            <Link to="/refund" className="font-bold underline underline-offset-2">
              환불정책 보기
            </Link>
          </p>
        </DialogContent>
      </Dialog>

      {/* Change plan dialog */}
      <Dialog open={planOpen} onOpenChange={setPlanOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>요금제 변경</DialogTitle>
            <DialogDescription>
              유료 요금제는 결제가 끝나면 바로 바뀌어요. Free로 바꾸면 결제한 기간이 끝난 뒤에 바뀌어요.
            </DialogDescription>
          </DialogHeader>
          <div className="grid sm:grid-cols-3 gap-3 mt-2">
            {SUBSCRIPTION_PLANS.map((p) => {
              const active = p.id === currentPlan;
              return (
                <button
                  key={p.id}
                  onClick={() => void changePlan(p.id)}
                  className={`text-left rounded-2xl border p-4 transition ${active ? "border-primary bg-primary/[0.04] ring-2 ring-primary/30" : "border-border bg-white hover:border-ink"}`}
                >
                  <div className="flex items-center justify-between">
                    <p className="text-[13px] font-black text-ink">{p.name}</p>
                    {active && (
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${planBadgeClasses(p.id)}`}>
                        현재
                      </span>
                    )}
                  </div>
                  <p className="mt-2 text-[20px] font-black text-ink tabular-nums">
                    {p.monthlyPrice.toLocaleString()}
                    <span className="text-[12px] text-ink-soft font-bold">원/월</span>
                  </p>
                  <ul className="mt-3 space-y-1.5">
                    {[
                      `학생 ${p.activeStudentLimit}명까지`,
                      `알림톡 ${p.monthlyAlimtalkLimit.toLocaleString()}건`,
                      p.extraPurchaseEnabled ? "추가 알림톡 구매 가능" : "추가 알림톡 구매 불가",
                    ].map((perk) => (
                      <li key={perk} className="flex items-start gap-1.5 text-[12px] text-ink">
                        <Check className="h-3.5 w-3.5 text-primary mt-0.5 shrink-0" />
                        {perk}
                      </li>
                    ))}
                  </ul>
                </button>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>

      {/* Alimtalk top-up dialog */}
      <Dialog open={alimOpen} onOpenChange={setAlimOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>알림톡 추가 구매</DialogTitle>
            <DialogDescription>
              구독 한도와 별개로 즉시 충전돼요. 사용 기한은 12개월.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2 mt-2">
            {ALIM_PACKS.map((pack) => (
              <button
                key={pack.qty}
                onClick={() => {
                  setAlimOpen(false);
                  setHistoryToast("실제 결제 연동 후 충전할 수 있어요");
                  setTimeout(() => setHistoryToast(null), 2200);
                }}
                className="w-full flex items-center justify-between gap-3 rounded-xl border border-border bg-white hover:border-ink p-4 transition"
              >
                <div className="text-left">
                  <p className="text-[14px] font-black text-ink flex items-center gap-2">
                    {pack.qty.toLocaleString()}건
                    {pack.badge && (
                      <span className="px-1.5 h-4 inline-flex items-center rounded-full bg-primary text-white text-[9.5px] font-extrabold">
                        {pack.badge}
                      </span>
                    )}
                  </p>
                  <p className="text-[11.5px] text-ink-soft mt-0.5">
                    건당 {Math.round(pack.price / pack.qty)}원
                  </p>
                </div>
                <p className="text-[16px] font-black text-ink tabular-nums">
                  {pack.price.toLocaleString()}원
                </p>
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {historyToast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[80] bg-ink text-white text-[12.5px] font-bold px-4 h-11 rounded-full shadow-pop inline-flex items-center gap-2">
          <Check className="h-4 w-4 text-primary" /> {historyToast}
          <button
            onClick={() => setHistoryToast(null)}
            className="ml-1 opacity-70 hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </AppShell>
  );
}

function WeeklyScheduleSummary({
  role,
  sessions,
  recentSession,
  recentHistory,
  pointsSummary,
  loading,
  pendingRequests,
  trainerId,
  weekOffset,
  onWeekOffsetChange,
}: {
  role: "trainer" | "student";
  sessions: WeeklySession[];
  recentSession: WeeklySession | null;
  recentHistory: WeeklySession[];
  pointsSummary: PointsSummary;
  loading: boolean;
  pendingRequests: PendingRequest[];
  trainerId?: string;
  weekOffset: number;
  onWeekOffsetChange: (next: number) => void;
}) {
  if (loading) {
    return (
      <section className="mt-4 rounded-2xl border border-border bg-white p-5 sm:p-6">
        <div className="grid gap-3 sm:grid-cols-3">
          {[0, 1, 2].map((item) => (
            <div key={item} className="h-24 animate-pulse rounded-xl bg-surface-muted" />
          ))}
        </div>
      </section>
    );
  }

  return role === "trainer" ? (
    <TrainerWeeklySchedule
      sessions={sessions}
      weekOffset={weekOffset}
      onWeekOffsetChange={onWeekOffsetChange}
    />
  ) : (
    <StudentWeeklyInsight
      sessions={sessions}
      recentSession={recentSession}
      recentHistory={recentHistory}
      pointsSummary={pointsSummary}
      pendingRequests={pendingRequests}
      trainerId={trainerId}
    />
  );
}

const WEEK_OFFSET_LABELS = ["이번 주", "다음 주", "다다음 주", "3주 뒤", "4주 뒤"];

function TrainerWeeklySchedule({
  sessions,
  weekOffset,
  onWeekOffsetChange,
}: {
  sessions: WeeklySession[];
  weekOffset: number;
  onWeekOffsetChange: (next: number) => void;
}) {
  const activeSessions = sessions.filter((session) => session.status !== "cancelled");
  const completedCount = activeSessions.filter((session) => session.status === "completed").length;
  const upcomingCount = activeSessions.filter((session) => session.status === "scheduled").length;
  const dayKeys = ["월", "화", "수", "목", "금", "토", "일"];
  const sessionByCell = new Map<string, WeeklySession[]>();
  const times = new Set<string>();

  activeSessions.forEach((session) => {
    const date = new Date(session.scheduledAt);
    const day = session.dayKey ?? ["일", "월", "화", "수", "목", "금", "토"][date.getDay()];
    const time =
      session.timeLabel ??
      `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
    times.add(time);
    const key = `${day}-${time}`;
    sessionByCell.set(key, [...(sessionByCell.get(key) ?? []), session]);
  });

  const sortedTimes = [...times].sort();

  const now = Date.now();
  const todayKey = dayKeys[(new Date().getDay() + 6) % 7];
  const todayIndex = dayKeys.indexOf(todayKey);
  const monday = new Date();
  const mondayDistance = (monday.getDay() + 6) % 7;
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - mondayDistance + weekOffset * 7);
  const weekDayDates = dayKeys.map((_, i) => makeWeekSlotDate(monday, i, 0));
  return (
    <section className="mt-4 overflow-hidden rounded-2xl border border-black bg-ink text-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-4 sm:px-6">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary">
            <CalendarDays className="h-5 w-5" />
          </span>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-white/55">
              {WEEK_OFFSET_LABELS[weekOffset] ?? `${weekOffset}주 뒤`}
            </p>
            <h2 className="text-[16px] font-black text-white">수업 운영 요약</h2>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-full border border-white/15 bg-white/5">
            <button
              onClick={() => onWeekOffsetChange(Math.max(0, weekOffset - 1))}
              disabled={weekOffset <= 0}
              className="grid h-9 w-9 place-items-center rounded-full text-white/60 hover:bg-white/10 disabled:opacity-30"
              aria-label="이전 주"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="px-1 text-[11.5px] font-extrabold text-white tabular-nums">
              {WEEK_OFFSET_LABELS[weekOffset] ?? `${weekOffset}주 뒤`}
            </span>
            <button
              onClick={() => onWeekOffsetChange(Math.min(4, weekOffset + 1))}
              disabled={weekOffset >= 4}
              className="grid h-9 w-9 place-items-center rounded-full text-white/60 hover:bg-white/10 disabled:opacity-30"
              aria-label="다음 주"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <Link
            to="/schedule"
            search={{ week: weekOffset }}
            className="inline-flex h-9 items-center rounded-full border border-white/15 px-3.5 text-[11.5px] font-extrabold text-white hover:bg-white/10"
          >
            자세히 보기
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 p-5 sm:p-6">
        <ScheduleMetric label="확정" value={`${activeSessions.length}회`} icon={<CalendarClock className="h-3.5 w-3.5" />} />
        <ScheduleMetric label="완료" value={`${completedCount}회`} icon={<Check className="h-3.5 w-3.5" />} />
        <ScheduleMetric label="예정" value={`${upcomingCount}회`} icon={<Clock3 className="h-3.5 w-3.5" />} accent />
      </div>

      <div className="border-t border-white/10 px-5 pb-6 pt-4 sm:px-6">
        <div className="mb-3 flex items-center gap-2">
          <UsersRound className="h-4 w-4 text-primary" />
          <h3 className="text-[13px] font-black text-white">
            확정된 <span className="text-primary">{WEEK_OFFSET_LABELS[weekOffset] ?? `${weekOffset}주 뒤`}</span> 타임테이블
          </h3>
        </div>
        {sortedTimes.length ? (
          <div className="-mx-3 overflow-hidden rounded-lg border border-white/10 bg-white/[0.03] sm:mx-0 sm:overflow-x-auto sm:rounded-xl">
            <div className="relative min-w-0 [--time-col:36px] sm:min-w-[680px] sm:[--time-col:54px]">
              {weekOffset === 0 && todayIndex >= 0 && (
                <div
                  className="pointer-events-none absolute inset-y-0 z-10 rounded-lg border-2 border-primary"
                  style={{
                    left: `calc(var(--time-col) + ((100% - var(--time-col)) / 7) * ${todayIndex})`,
                    width: "calc((100% - var(--time-col)) / 7)",
                  }}
                />
              )}
              <div className="grid grid-cols-[36px_repeat(7,minmax(0,1fr))] border-b border-white/10 bg-white/5 sm:grid-cols-[54px_repeat(7,minmax(76px,1fr))]">
                <div className="px-1 py-2 text-center text-[9px] font-bold text-white/50 sm:px-2 sm:py-2.5 sm:text-[10px]">시간</div>
                {dayKeys.map((day, i) => (
                  <div
                    key={day}
                    className={`border-l px-0.5 py-2 text-center text-[9px] font-black leading-tight sm:px-2 sm:py-2.5 sm:text-[11px] ${
                      weekOffset === 0 && day === todayKey
                        ? "border-white/10 text-primary"
                        : "border-white/10 text-white/90"
                    }`}
                  >
                    <p>{day}</p>
                    <p className="text-[8px] font-bold tabular-nums opacity-60 sm:text-[9px]">
                      {weekDayDates[i].getMonth() + 1}/{weekDayDates[i].getDate()}
                    </p>
                  </div>
                ))}
              </div>
              {sortedTimes.map((time) => (
                <div key={time} className="grid min-h-10 grid-cols-[36px_repeat(7,minmax(0,1fr))] border-b border-white/10 last:border-b-0 sm:min-h-12 sm:grid-cols-[54px_repeat(7,minmax(76px,1fr))]">
                  <div className="grid place-items-center bg-white/5 text-[9px] font-bold text-white/50 sm:text-[11px]">{time}</div>
                  {dayKeys.map((day) => {
                    const cellSessions = sessionByCell.get(`${day}-${time}`) ?? [];
                    return (
                      <div
                        key={day}
                        className="flex flex-col justify-center gap-0.5 border-l border-white/10 p-0.5 sm:gap-1 sm:p-1.5"
                      >
                        {cellSessions.map((session) => (
                          <span
                            key={session.id}
                            className={`inline-flex min-w-0 items-center justify-center gap-0.5 rounded-md px-0.5 py-0.5 text-[7.5px] font-extrabold sm:gap-1.5 sm:px-1.5 sm:py-1 sm:text-[10.5px] ${
                              new Date(session.scheduledAt).getTime() < now
                                ? "bg-white/5 text-white/50"
                                : "bg-primary/15 text-primary"
                            }`}
                            title={`${session.counterpart} 회원${session.durationMinutes ? ` · ${session.durationMinutes}분` : ""}`}
                          >
                            {session.avatarUrl ? (
                              <img
                                src={session.avatarUrl}
                                alt=""
                                className="h-3 w-3 shrink-0 rounded-full object-cover sm:h-4 sm:w-4"
                              />
                            ) : (
                              <span className="grid h-3 w-3 shrink-0 place-items-center rounded-full bg-white/15 text-[7px] text-white sm:h-4 sm:w-4 sm:text-[8px]">
                                {session.counterpart[0]}
                              </span>
                            )}
                            <span className="truncate">
                              <RosterMemberName name={session.counterpart} profileName={session.counterpartProfileName} />
                            </span>
                          </span>
                        ))}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex min-h-24 items-center justify-center gap-2 rounded-xl bg-white/5 px-4 text-[12px] font-semibold text-white/55">
            <CalendarClock className="h-4 w-4" />{" "}
            {WEEK_OFFSET_LABELS[weekOffset] ?? `${weekOffset}주 뒤`}에 확정된 수업이 없습니다.
          </div>
        )}
      </div>
    </section>
  );
}

function relativeWeekLabel(weekStart: string) {
  const target = new Date(`${weekStart}T00:00:00`);
  const monday = new Date();
  const mondayDistance = (monday.getDay() + 6) % 7;
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - mondayDistance);
  const diffWeeks = Math.round((target.getTime() - monday.getTime()) / (7 * 86_400_000));
  const labels = ["이번 주", "다음 주", "다다음 주", "3주 뒤", "4주 뒤"];
  return labels[diffWeeks] ?? `${diffWeeks}주 뒤`;
}

function StudentWeeklyInsight({
  sessions,
  recentSession,
  recentHistory,
  pointsSummary,
  pendingRequests,
  trainerId,
}: {
  sessions: WeeklySession[];
  recentSession: WeeklySession | null;
  recentHistory: WeeklySession[];
  pointsSummary: PointsSummary;
  pendingRequests: PendingRequest[];
  trainerId?: string;
}) {
  const now = Date.now();
  const upcoming = sessions
    .filter((session) => session.status === "scheduled" && new Date(session.scheduledAt).getTime() >= now)
    .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime());
  const visiblePendingRequests = pendingRequests.filter(
    (req) => !(req.confirmed && req.confirmedAt && new Date(req.confirmedAt).getTime() < now),
  );
  const nextSession = upcoming[0] ?? null;
  const nextDate = nextSession ? new Date(nextSession.scheduledAt) : null;
  const recentDate = recentSession ? new Date(recentSession.scheduledAt) : null;
  const daysUntil = nextDate ? Math.max(0, Math.ceil((nextDate.getTime() - now) / 86_400_000)) : null;
  const intervalDays = nextDate && recentDate
    ? Math.max(0, Math.round((nextDate.getTime() - recentDate.getTime()) / 86_400_000))
    : null;
  const daysUntilLabel =
    daysUntil === null ? null : daysUntil === 0 ? "오늘" : `${daysUntil}일 뒤`;
  const formatLong = (date: Date) =>
    new Intl.DateTimeFormat("ko-KR", {
      month: "long",
      day: "numeric",
      weekday: "long",
      hour: "numeric",
      minute: "2-digit",
    }).format(date);

  return (
    <section className="mt-4 overflow-hidden rounded-2xl border border-border bg-white">
      <div className="relative overflow-hidden bg-ink px-5 py-5 text-white sm:px-7 sm:py-6">
        <div className="absolute right-0 top-0 h-full w-40 bg-primary/20 blur-3xl" />
        <div className="relative flex items-start justify-between gap-4 pr-12 sm:pr-0">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[10.5px] font-bold text-white/80">
              <CalendarDays className="h-3.5 w-3.5 text-primary" /> 다음 PT 일정
            </span>
            {nextDate ? (
              <>
                <h2 className="mt-3 max-w-xl text-[20px] font-black leading-snug sm:text-[23px]">
                  다음 PT는 <span className="text-primary">{formatLong(nextDate)}</span>에<br className="hidden sm:block" /> 예정되어 있어요.
                </h2>
                <p className="mt-2 text-[12.5px] text-white/65">
                  {nextSession?.counterpart} 트레이너{nextSession?.gym ? ` · ${nextSession.gym}` : ""}
                  {nextSession?.durationMinutes ? ` · ${nextSession.durationMinutes}분 수업` : ""}
                </p>
              </>
            ) : (
              <h2 className="mt-3 text-[20px] font-black">예정된 PT가 없어요.</h2>
            )}
          </div>
          {daysUntilLabel && (
            <span className="absolute right-0 top-0 grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary px-1 text-center text-[10px] font-black leading-tight shadow-pop sm:static sm:h-16 sm:w-16 sm:text-[13px]">
              {daysUntilLabel}
            </span>
          )}
        </div>
      </div>

      <div className="px-5 py-5 sm:px-6 sm:py-6">
        <div className="flex items-center gap-2">
          <Clock3 className="h-4 w-4 text-primary" />
          <p className="text-[14px] font-black text-ink">최근 PT · 운동 기록</p>
        </div>
        {recentDate && intervalDays !== null && nextDate && (
          <p className="mt-1 ml-6 text-[12px] font-extrabold text-primary">
            최근 PT로부터 {intervalDays}일 만에 다시 PT를 해요!
          </p>
        )}
        {recentHistory.length === 0 ? (
          <p className="mt-3 ml-6 text-[13px] font-bold text-ink-soft">아직 완료된 PT 기록이 없습니다.</p>
        ) : (
          <ol className="relative mt-5 ml-2 space-y-0 border-l-2 border-border">
            {recentHistory.map((session, index) => {
              const sessionDate = new Date(session.scheduledAt);
              const isLast = index === recentHistory.length - 1;
              const isCancelled = session.status === "cancelled";
              const sessionDay = new Date(sessionDate);
              sessionDay.setHours(0, 0, 0, 0);
              const today = new Date();
              today.setHours(0, 0, 0, 0);
              const cancelLabel = isCancelled
                ? sessionDay.getTime() === today.getTime()
                  ? "당일 취소"
                  : "취소"
                : null;
              return (
                <li key={session.id} className={`relative pl-7 ${isLast ? "pb-1" : "pb-6"}`}>
                  <span
                    className={`absolute -left-[7px] top-1.5 h-3 w-3 rounded-full border-[3px] border-white ring-2 ${
                      isCancelled ? "bg-destructive ring-destructive/20" : "bg-primary ring-primary/20"
                    }`}
                  />
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[15px] font-black leading-tight text-ink sm:text-[16px]">
                        {formatLong(sessionDate)}
                        {cancelLabel && <span className="text-destructive"> ({cancelLabel})</span>}
                      </p>
                      <p className="mt-1.5 text-[12.5px] font-semibold text-ink-soft">
                        {session.counterpart} 트레이너
                        {session.gym ? ` · ${session.gym}` : ""}
                        {session.durationMinutes ? ` · ${session.durationMinutes}분` : ""}
                      </p>
                    </div>
                    {index === 0 && (
                      <span className="inline-flex h-7 shrink-0 items-center rounded-full bg-primary/[0.08] px-2.5 text-[11.5px] font-extrabold text-primary">
                        가장 최근
                      </span>
                    )}
                  </div>
                  {!isCancelled && (
                    <div className="mt-2.5 flex items-start gap-2 rounded-xl border border-primary/15 bg-primary/[0.04] px-3 py-2.5">
                      <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                      {session.note?.trim() ? (
                        <p className="text-[12.5px] font-semibold leading-relaxed text-ink">{session.note}</p>
                      ) : (
                        <p className="text-[12.5px] font-semibold leading-relaxed text-ink-soft">
                          트레이너가 운동 기록을 남기면 여기에 표시됩니다.
                        </p>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </div>

      {upcoming.length > 1 && (
        <div className="border-t border-border px-5 py-5 sm:px-6 sm:py-6">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-primary" />
            <p className="text-[14px] font-black text-ink">다른 예정된 일정</p>
          </div>
          <ol className="relative mt-5 ml-2 space-y-0 border-l-2 border-border">
            {upcoming.slice(1).map((session, index) => {
              const sessionDate = new Date(session.scheduledAt);
              const daysAway = Math.max(
                0,
                Math.ceil((sessionDate.getTime() - now) / 86_400_000),
              );
              const relativeLabel = daysAway === 0 ? "오늘" : `${daysAway}일 뒤`;
              return (
                <li
                  key={session.id}
                  className={`relative pl-7 ${index < upcoming.length - 2 ? "pb-6" : "pb-1"}`}
                >
                  <span className="absolute -left-[7px] top-1.5 h-3 w-3 rounded-full border-[3px] border-white bg-primary ring-2 ring-primary/20" />
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[15px] font-black leading-tight text-ink sm:text-[16px]">
                        {formatLong(sessionDate)}
                      </p>
                      <p className="mt-1.5 text-[12.5px] font-semibold text-ink-soft">
                        {session.counterpart} 트레이너
                        {session.gym ? ` · ${session.gym}` : ""}
                        {session.durationMinutes ? ` · ${session.durationMinutes}분` : ""}
                      </p>
                    </div>
                    <span className="inline-flex h-7 shrink-0 items-center rounded-full bg-primary/[0.08] px-2.5 text-[11.5px] font-extrabold text-primary">
                      {relativeLabel}
                    </span>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      )}

      {visiblePendingRequests.length > 0 && (
        <div className="border-t border-border px-5 py-5 sm:px-6">
          <p className="text-[11px] font-bold uppercase tracking-wider text-ink-soft">
            트레이너가 보낸 시간 선택 요청
          </p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {visiblePendingRequests.map((req) => {
              const d = new Date(`${req.weekStart}T00:00:00`);
              const end = new Date(d);
              end.setDate(end.getDate() + 6);
              const fmt = (x: Date) => `${x.getMonth() + 1}.${x.getDate()}`;
              const confirmedDate = req.confirmedAt ? new Date(req.confirmedAt) : null;
              const confirmedLabel = confirmedDate
                ? confirmedDate.toLocaleString("ko-KR", {
                    month: "numeric",
                    day: "numeric",
                    weekday: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                    hour12: false,
                  })
                : null;
              return (
                <Link
                  key={req.scheduleId}
                  to="/booking"
                  search={{ trainer: trainerId, week: req.weekStart }}
                  className="group relative mt-2 min-h-[154px] rounded-2xl border border-border bg-white px-5 pb-5 pt-8 shadow-[0_8px_24px_rgba(17,24,39,0.07)] transition hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-[0_12px_30px_rgba(17,24,39,0.10)]"
                >
                  <span
                    className={`absolute left-1/2 top-0 inline-flex h-7 min-w-28 -translate-x-1/2 -translate-y-1/2 items-center justify-center gap-1.5 rounded-full px-4 text-[10.5px] font-black text-white shadow-sm ${
                      req.confirmed ? "bg-primary" : req.responded ? "bg-emerald-500" : "bg-amber-500"
                    }`}
                  >
                    {req.confirmed ? (
                      <>
                        <CalendarCheck className="h-3 w-3" />
                        PT 일정 확정
                      </>
                    ) : req.responded ? (
                      <>
                        <Check className="h-3 w-3" />
                        시간 선택 완료
                      </>
                    ) : (
                      <>
                        <CalendarClock className="h-3 w-3" />
                        시간 선택 필요
                      </>
                    )}
                  </span>
                  <div className="flex items-center gap-3 border-b border-border pb-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/[0.08]">
                      <CalendarDays className="h-5 w-5 text-primary" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[17px] font-black leading-tight text-ink">
                        {relativeWeekLabel(req.weekStart)} 가능 시간
                      </p>
                      <p className="mt-1 text-[12px] font-bold text-ink-soft tabular-nums">
                        {fmt(d)} – {fmt(end)}
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      {confirmedLabel && (
                        <div className="mb-2 rounded-xl border border-primary/20 bg-primary/[0.06] px-3 py-2">
                          <p className="text-[10.5px] font-black uppercase tracking-wider text-primary">
                            확정 시간
                          </p>
                          <p className="mt-0.5 text-[14px] font-black text-ink tabular-nums">
                            {confirmedLabel}
                          </p>
                        </div>
                      )}
                      <p className="text-[12px] font-semibold leading-relaxed text-ink-soft">
                        {req.confirmed
                          ? "확정된 PT 일정을 확인해 주세요."
                          : req.responded
                            ? "선택한 시간을 다시 확인하거나 수정할 수 있어요."
                            : "가능한 시간을 선택해 트레이너에게 알려주세요."}
                      </p>
                    </div>
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-surface-muted text-ink transition group-hover:bg-primary group-hover:text-white">
                      <ChevronRight className="h-4 w-4" />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      )}

      <div className="border-t border-border px-5 py-4 text-right sm:px-6">
        <Link to="/pt-history" className="text-[11.5px] font-extrabold text-primary hover:underline">
          전체 PT 내역 보기
        </Link>
      </div>
    </section>
  );
}

function ScheduleMetric({
  label,
  value,
  icon,
  accent = false,
}: {
  label: string;
  value: string;
  icon: React.ReactNode;
  accent?: boolean;
}) {
  return (
    <div className={`rounded-xl px-2 py-2 sm:px-3 sm:py-3 ${accent ? "bg-primary text-white" : "bg-white/5 text-white"}`}>
      <div className={`flex items-center gap-1 text-[9.5px] font-bold sm:text-[10.5px] ${accent ? "text-white/80" : "text-white/55"}`}>
        {icon} {label}
      </div>
      <p className="mt-1 text-[15px] font-black tabular-nums sm:text-[18px]">{value}</p>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  type = "text",
  editable,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
  editable: boolean;
}) {
  return (
    <label className="block">
      <span className="text-[11px] font-bold uppercase tracking-wider text-ink-soft">{label}</span>
      {editable ? (
        <input
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="mt-1 h-10 w-full px-3 rounded-xl bg-surface-muted border border-border focus:bg-white focus:border-ink outline-none text-[13px] font-semibold text-ink"
        />
      ) : (
        <p className="mt-1 h-10 px-3 rounded-xl bg-surface-muted border border-border flex items-center text-[13px] font-semibold text-ink">
          {value || <span className="text-ink-soft font-normal">—</span>}
        </p>
      )}
    </label>
  );
}

function BillingRow({ label, value }: { label: string; value: string }) {
  return (
    <li className="flex items-center justify-between gap-2 text-[13px]">
      <span className="text-ink-soft">{label}</span>
      <span className="font-extrabold text-ink tabular-nums">{value}</span>
    </li>
  );
}

