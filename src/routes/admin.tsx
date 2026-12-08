import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import {
  BarChart3,
  Dumbbell,
  Trophy,
  Megaphone,
  ShieldAlert,
  Plus,
  Check,
  X,
  Star,
  Loader2,
  Search,
  Save,
  Image as ImageIcon,
  Pencil,
  Wand2,
  Eye,
  EyeOff,
  ChevronDown,
  ChevronUp,
  Building2,
  CalendarRange,
  Banknote,
} from "lucide-react";
import {
  ResponsiveContainer,
  ComposedChart,
  BarChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  Cell,
} from "recharts";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/admin")({
  head: () => ({ meta: [{ title: "관리자 — 픽짐피티" }] }),
  component: AdminPage,
});

function weekStartISO() {
  const monday = new Date();
  const mondayDistance = (monday.getDay() + 6) % 7;
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - mondayDistance);
  return monday.toISOString();
}

const TABS = [
  { key: "metrics", label: "지표", icon: BarChart3 },
  { key: "gyms", label: "헬스장", icon: Dumbbell },
  { key: "trainers", label: "트레이너", icon: Trophy },
  { key: "ads", label: "광고", icon: Megaphone },
] as const;
type TabKey = (typeof TABS)[number]["key"];

function AdminPage() {
  const { user, loading } = useAuth();
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [tab, setTab] = useState<TabKey>("metrics");

  useEffect(() => {
    if (loading) return;
    if (!user) {
      setIsAdmin(false);
      return;
    }
    let cancelled = false;
    supabase
      .rpc("is_admin" as never)
      .then(({ data }) => {
        if (!cancelled) setIsAdmin(Boolean(data));
      });
    return () => {
      cancelled = true;
    };
  }, [user, loading]);

  if (loading || isAdmin === null) {
    return (
      <div className="grid min-h-screen place-items-center bg-surface">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="grid min-h-screen place-items-center bg-surface px-5">
        <div className="w-full max-w-sm rounded-2xl border border-border bg-white p-7 text-center shadow-sm">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-destructive/10 text-destructive">
            <ShieldAlert className="h-5 w-5" />
          </span>
          <h1 className="mt-4 text-[18px] font-black text-ink">접근 권한이 없어요</h1>
          <p className="mt-2 text-[12.5px] text-ink-soft leading-relaxed">
            관리자 계정으로 로그인해야 이 페이지를 볼 수 있어요.
          </p>
          <Link
            to="/"
            className="mt-5 inline-flex h-11 w-full items-center justify-center rounded-xl bg-ink text-[13px] font-extrabold text-white"
          >
            홈으로
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-surface-muted">
      <header className="border-b border-border bg-white px-5 py-4 sm:px-8">
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-primary">Admin</p>
        <h1 className="mt-0.5 text-[22px] font-black text-ink">픽짐피티 관리자</h1>
        <div className="mt-4 flex gap-1.5 overflow-x-auto no-scrollbar">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = tab === t.key;
            return (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className={`inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-4 text-[13px] font-extrabold transition ${
                  active ? "bg-ink text-white" : "bg-surface-muted text-ink-soft hover:bg-muted"
                }`}
              >
                <Icon className="h-4 w-4" /> {t.label}
              </button>
            );
          })}
        </div>
      </header>
      <main className="mx-auto max-w-[1100px] space-y-6 px-5 py-6 sm:px-8">
        {tab === "metrics" && <MetricsSection />}
        {tab === "gyms" && <GymsTab />}
        {tab === "trainers" && <TrainersTab />}
        {tab === "ads" && <AdsSection />}
      </main>
    </div>
  );
}

function Card({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-border bg-white p-5 sm:p-6">
      <div className="flex items-center gap-2">
        <span className="grid h-8 w-8 place-items-center rounded-xl bg-primary/10 text-primary">{icon}</span>
        <h2 className="text-[15px] font-black text-ink">{title}</h2>
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

// ---------- 지표 ----------

function MetricsSection() {
  const [metrics, setMetrics] = useState<{
    trainers: number;
    students: number;
    newThisWeek: number;
    gyms: number;
    pendingRequests: number;
    activeAds: number;
    paidTrainers: number;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const ws = weekStartISO();
      const [trainers, students, newTrainers, gyms, pendingRequests, activeAds, paidSubs] = await Promise.all([
        supabase.from("trainers").select("id", { count: "exact", head: true }),
        supabase.from("user_roles").select("user_id", { count: "exact", head: true }).eq("role", "student"),
        supabase.from("trainers").select("id", { count: "exact", head: true }).gte("created_at", ws),
        supabase.from("gyms").select("id", { count: "exact", head: true }),
        supabase
          .from("gym_requests" as never)
          .select("id", { count: "exact", head: true })
          .eq("status", "pending"),
        supabase.from("app_ads" as never).select("id", { count: "exact", head: true }).eq("is_active", true),
        supabase
          .from("trainer_subscriptions" as never)
          .select("id", { count: "exact", head: true })
          .neq("plan_id", "free")
          .eq("status", "active"),
      ]);
      if (cancelled) return;
      setMetrics({
        trainers: trainers.count ?? 0,
        students: students.count ?? 0,
        newThisWeek: newTrainers.count ?? 0,
        gyms: gyms.count ?? 0,
        pendingRequests: pendingRequests.count ?? 0,
        activeAds: activeAds.count ?? 0,
        paidTrainers: paidSubs.count ?? 0,
      });
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const generalItems = [
    { label: "전체 트레이너", value: metrics?.trainers },
    { label: "전체 학생", value: metrics?.students },
    { label: "이번 주 신규 트레이너", value: metrics?.newThisWeek },
    { label: "등록된 헬스장", value: metrics?.gyms },
    { label: "대기 중인 헬스장 요청", value: metrics?.pendingRequests },
    { label: "활성 광고", value: metrics?.activeAds },
  ];

  return (
    <>
      <Card title="핵심 지표" icon={<BarChart3 className="h-4 w-4" />}>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {generalItems.map((item) => (
            <div key={item.label} className="rounded-xl border border-border bg-surface-muted px-4 py-3">
              <p className="text-[11px] font-bold text-ink-soft">{item.label}</p>
              <p className="mt-1 text-[22px] font-black tabular-nums text-ink">
                {item.value ?? <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
              </p>
            </div>
          ))}
        </div>
        <p className="mt-4 text-[11px] font-extrabold uppercase tracking-wider text-amber-600">유료 지표</p>
        <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border-2 border-amber-400 bg-amber-50 px-4 py-3 col-span-2 sm:col-span-1">
            <p className="text-[11px] font-bold text-amber-700">유료 구독 트레이너</p>
            <p className="mt-1 text-[28px] font-black tabular-nums text-amber-600">
              {metrics ? metrics.paidTrainers : <Loader2 className="h-4 w-4 animate-spin text-amber-400" />}
            </p>
            {metrics && metrics.trainers > 0 && (
              <p className="mt-0.5 text-[11px] font-semibold text-amber-500">
                전체의 {Math.round((metrics.paidTrainers / metrics.trainers) * 100)}%
              </p>
            )}
          </div>
        </div>
      </Card>
      <SignupTrendChart />
      <PaidPlanChart />
    </>
  );
}

const TREND_DAYS = 30;

function dayKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

type TrendPoint = { date: string; newTrainers: number; newStudents: number; cumulative: number };

function SignupTrendChart() {
  const [data, setData] = useState<TrendPoint[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const since = new Date();
      since.setHours(0, 0, 0, 0);
      since.setDate(since.getDate() - (TREND_DAYS - 1));

      const [{ count: baselineTrainers }, { count: baselineStudents }, { data: trainerRows }, { data: studentRows }] =
        await Promise.all([
          supabase.from("trainers").select("id", { count: "exact", head: true }).lt("created_at", since.toISOString()),
          supabase
            .from("user_roles")
            .select("user_id", { count: "exact", head: true })
            .eq("role", "student")
            .lt("created_at", since.toISOString()),
          supabase.from("trainers").select("created_at").gte("created_at", since.toISOString()),
          supabase
            .from("user_roles")
            .select("created_at")
            .eq("role", "student")
            .gte("created_at", since.toISOString()),
        ]);
      if (cancelled) return;

      const byDay = new Map<string, { newTrainers: number; newStudents: number }>();
      for (let i = 0; i < TREND_DAYS; i++) {
        const d = new Date(since);
        d.setDate(d.getDate() + i);
        byDay.set(dayKey(d), { newTrainers: 0, newStudents: 0 });
      }
      for (const row of trainerRows ?? []) {
        const key = dayKey(new Date(row.created_at));
        const bucket = byDay.get(key);
        if (bucket) bucket.newTrainers += 1;
      }
      for (const row of studentRows ?? []) {
        const key = dayKey(new Date(row.created_at));
        const bucket = byDay.get(key);
        if (bucket) bucket.newStudents += 1;
      }

      let cumulative = (baselineTrainers ?? 0) + (baselineStudents ?? 0);
      const points: TrendPoint[] = [];
      for (const [date, { newTrainers, newStudents }] of byDay) {
        cumulative += newTrainers + newStudents;
        points.push({
          date: `${Number(date.split("-")[1])}/${Number(date.split("-")[2])}`,
          newTrainers,
          newStudents,
          cumulative,
        });
      }
      setData(points);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <Card title="가입 추이 (최근 30일)" icon={<BarChart3 className="h-4 w-4" />}>
      <p className="text-[11.5px] text-ink-soft">
        막대는 그날의 신규 가입자 수(트레이너/학생 구분), 선은 서비스 전체 누적 가입자 수예요.
      </p>
      <div className="mt-3 h-72 w-full">
        {data ? (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#eee" />
              <XAxis dataKey="date" tick={{ fontSize: 11 }} interval={Math.ceil(TREND_DAYS / 10)} />
              <YAxis yAxisId="left" tick={{ fontSize: 11 }} allowDecimals={false} />
              <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11 }} allowDecimals={false} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar yAxisId="left" dataKey="newTrainers" name="신규 트레이너" stackId="signup" fill="#FF4E97" radius={[3, 3, 0, 0]} />
              <Bar yAxisId="left" dataKey="newStudents" name="신규 학생" stackId="signup" fill="#FFB4D6" radius={[3, 3, 0, 0]} />
              <Line yAxisId="right" type="monotone" dataKey="cumulative" name="누적 가입자" stroke="#191600" strokeWidth={2} dot={false} />
            </ComposedChart>
          </ResponsiveContainer>
        ) : (
          <div className="grid h-full place-items-center">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        )}
      </div>
    </Card>
  );
}

const PLAN_COLORS: Record<string, string> = {
  free: "#D1D5DB",
  mini: "#93C5FD",
  basic: "#34D399",
  pro: "#F59E0B",
};
const PLAN_LABELS: Record<string, string> = {
  free: "Free",
  mini: "Mini",
  basic: "Basic",
  pro: "Pro",
};

function PaidPlanChart() {
  const [planData, setPlanData] = useState<{ plan: string; count: number; color: string }[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    supabase
      .from("trainer_subscriptions" as never)
      .select("plan_id")
      .eq("status", "active")
      .then(({ data }) => {
        if (cancelled || !data) return;
        const counts: Record<string, number> = {};
        for (const row of data as { plan_id: string }[]) {
          counts[row.plan_id] = (counts[row.plan_id] ?? 0) + 1;
        }
        const order = ["free", "mini", "basic", "pro"];
        setPlanData(
          order
            .filter((p) => counts[p] !== undefined)
            .map((p) => ({ plan: PLAN_LABELS[p] ?? p, count: counts[p], color: PLAN_COLORS[p] ?? "#aaa" })),
        );
      });
    return () => { cancelled = true; };
  }, []);

  return (
    <Card title="유료 플랜 분포 (현재 구독 중)" icon={<BarChart3 className="h-4 w-4" />}>
      <p className="text-[11.5px] text-ink-soft">현재 활성 구독 중인 트레이너의 플랜별 분포예요.</p>
      <div className="mt-3 h-56 w-full">
        {planData ? (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={planData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#eee" />
              <XAxis dataKey="plan" tick={{ fontSize: 12, fontWeight: 700 }} />
              <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
              <Tooltip
                formatter={(value: number, name: string) => [`${value}명`, name]}
                contentStyle={{ fontSize: 12 }}
              />
              <Bar dataKey="count" name="트레이너 수" radius={[4, 4, 0, 0]}>
                {planData.map((entry) => (
                  <Cell key={entry.plan} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <div className="grid h-full place-items-center">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        )}
      </div>
    </Card>
  );
}

// ---------- 헬스장 탭 ----------

function GymsTab() {
  return (
    <>
      <GymRequestsSection />
      <GymListSection />
      <AddGymSection />
    </>
  );
}

type GymRequest = {
  id: string;
  requester_name: string | null;
  requester_phone: string | null;
  requester_email: string | null;
  gym_name: string;
  naver_map_url: string | null;
  status: string;
  created_at: string;
};

function GymRequestsSection() {
  const [requests, setRequests] = useState<GymRequest[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = () => {
    supabase
      .from("gym_requests" as never)
      .select("id,requester_name,requester_phone,requester_email,gym_name,naver_map_url,status,created_at")
      .eq("status", "pending")
      .order("created_at", { ascending: false })
      .then(({ data }) => setRequests((data ?? []) as unknown as GymRequest[]));
  };

  useEffect(() => {
    load();
  }, []);

  const approve = async (req: GymRequest) => {
    setBusyId(req.id);
    try {
      await supabase.from("gyms" as never).insert({
        name: req.gym_name,
        address: req.gym_name,
        naver_map_url: req.naver_map_url,
      } as never);
      await supabase
        .from("gym_requests" as never)
        .update({ status: "approved" } as never)
        .eq("id", req.id);
      load();
    } finally {
      setBusyId(null);
    }
  };

  const reject = async (req: GymRequest) => {
    setBusyId(req.id);
    try {
      await supabase
        .from("gym_requests" as never)
        .update({ status: "rejected" } as never)
        .eq("id", req.id);
      load();
    } finally {
      setBusyId(null);
    }
  };

  if (requests.length === 0) return null;

  return (
    <Card title={`헬스장 등록 요청 (${requests.length})`} icon={<Dumbbell className="h-4 w-4" />}>
      <ul className="divide-y divide-border rounded-xl border border-border">
        {requests.map((req) => (
          <li key={req.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <p className="text-[13px] font-black text-ink">{req.gym_name}</p>
              <p className="mt-0.5 text-[11.5px] text-ink-soft">
                {req.requester_name ?? "이름 없음"} · {req.requester_phone ?? "연락처 없음"}
              </p>
              {req.naver_map_url && (
                <a
                  href={req.naver_map_url}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-0.5 block truncate text-[11px] text-primary underline"
                >
                  {req.naver_map_url}
                </a>
              )}
            </div>
            <div className="flex shrink-0 gap-1.5">
              <button
                onClick={() => approve(req)}
                disabled={busyId === req.id}
                className="inline-flex h-8 items-center gap-1 rounded-full bg-primary px-3 text-[11px] font-extrabold text-white disabled:opacity-40"
              >
                <Check className="h-3.5 w-3.5" /> 승인
              </button>
              <button
                onClick={() => reject(req)}
                disabled={busyId === req.id}
                className="inline-flex h-8 items-center gap-1 rounded-full border border-border-strong bg-white px-3 text-[11px] font-bold text-ink-soft disabled:opacity-40"
              >
                <X className="h-3.5 w-3.5" /> 거절
              </button>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

type GymRow = { id: string; name: string; address: string; district: string | null; popularity_rank: number | null };
const PAGE_SIZE = 20;

function GymListSection() {
  const [query, setQuery] = useState("");
  const [rows, setRows] = useState<GymRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    setPage(0);
  }, [query]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const q = query.trim();
    let req = supabase
      .from("gyms" as never)
      .select("id,name,address,district,popularity_rank", { count: "exact" })
      .order("popularity_rank", { ascending: true, nullsFirst: false })
      .order("name", { ascending: true })
      .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1);
    if (q) req = req.ilike("name", `%${q}%`);
    req.then(({ data, count }) => {
      if (cancelled) return;
      setRows((data ?? []) as unknown as GymRow[]);
      setTotal(count ?? 0);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [query, page]);

  const saveRank = async (gym: GymRow) => {
    const draft = drafts[gym.id];
    const rank = draft === undefined || draft.trim() === "" ? null : Number(draft);
    setSavingId(gym.id);
    setErr(null);
    try {
      const { error } = await supabase
        .from("gyms" as never)
        .update({ popularity_rank: rank } as never)
        .eq("id", gym.id);
      if (error) throw error;
      setRows((prev) => prev.map((g) => (g.id === gym.id ? { ...g, popularity_rank: rank } : g)));
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[gym.id];
        return next;
      });
    } catch {
      setErr("순위 저장에 실패했어요. 다시 시도해주세요.");
    } finally {
      setSavingId(null);
    }
  };

  const maxPage = Math.max(0, Math.ceil(total / PAGE_SIZE) - 1);

  return (
    <Card title={`전체 헬스장 (${total.toLocaleString()})`} icon={<Star className="h-4 w-4" />}>
      <p className="text-[11.5px] text-ink-soft">
        순위를 지정하면 우측 레일 "인기 헬스장 TOP 5"에 그 순서로 노출돼요. 숫자가 낮을수록 먼저 보여요.
      </p>
      <div className="relative mt-3">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="헬스장 이름 검색"
          className="h-10 w-full rounded-xl border border-border bg-surface-muted pl-10 pr-3.5 text-[13px] font-semibold text-ink outline-none focus:border-ink focus:bg-white"
        />
      </div>
      {err && <p className="mt-2 text-[12px] font-bold text-destructive">{err}</p>}

      <div className="mt-3 overflow-hidden rounded-xl border border-border">
        <table className="w-full text-[13px]">
          <thead className="bg-surface-muted">
            <tr className="text-[11px] font-bold uppercase text-ink-soft">
              <th className="px-3 py-2.5 text-left">이름</th>
              <th className="hidden px-3 py-2.5 text-left sm:table-cell">지역</th>
              <th className="px-3 py-2.5 text-center">순위</th>
              <th className="px-3 py-2.5 text-center">저장</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((g) => (
              <tr key={g.id}>
                <td className="px-3 py-2.5">
                  <p className="font-bold text-ink">{g.name}</p>
                  <p className="truncate text-[11px] text-ink-soft sm:hidden">{g.district ?? g.address}</p>
                </td>
                <td className="hidden px-3 py-2.5 text-ink-soft sm:table-cell">{g.district ?? g.address}</td>
                <td className="px-3 py-2.5">
                  <input
                    type="number"
                    min={1}
                    value={drafts[g.id] ?? g.popularity_rank ?? ""}
                    onChange={(e) => setDrafts((prev) => ({ ...prev, [g.id]: e.target.value }))}
                    placeholder="-"
                    className="mx-auto block h-9 w-16 rounded-lg border border-border bg-white px-2 text-center text-[13px] font-bold text-ink outline-none focus:border-ink"
                  />
                </td>
                <td className="px-3 py-2.5 text-center">
                  <button
                    onClick={() => saveRank(g)}
                    disabled={savingId === g.id}
                    className="inline-flex h-8 items-center gap-1 rounded-full bg-ink px-3 text-[11px] font-extrabold text-white disabled:opacity-40"
                  >
                    <Save className="h-3 w-3" /> 저장
                  </button>
                </td>
              </tr>
            ))}
            {!loading && rows.length === 0 && (
              <tr>
                <td colSpan={4} className="px-3 py-8 text-center text-[12px] text-ink-soft">
                  검색 결과가 없어요.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-3 flex items-center justify-center gap-3">
        <button
          onClick={() => setPage((p) => Math.max(0, p - 1))}
          disabled={page <= 0}
          className="h-8 rounded-full border border-border-strong bg-white px-3 text-[11px] font-bold text-ink disabled:opacity-40"
        >
          이전
        </button>
        <span className="text-[11px] font-bold text-ink-soft tabular-nums">
          {page + 1} / {maxPage + 1}
        </span>
        <button
          onClick={() => setPage((p) => Math.min(maxPage, p + 1))}
          disabled={page >= maxPage}
          className="h-8 rounded-full border border-border-strong bg-white px-3 text-[11px] font-bold text-ink disabled:opacity-40"
        >
          다음
        </button>
      </div>
    </Card>
  );
}

function AddGymSection() {
  const [form, setForm] = useState({
    name: "",
    address: "",
    sido: "",
    district: "",
    dong: "",
    naverMapUrl: "",
  });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const submit = async () => {
    if (!form.name.trim() || !form.address.trim()) {
      setMsg("이름과 주소는 필수예요.");
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const { error } = await supabase.from("gyms" as never).insert({
        name: form.name.trim(),
        address: form.address.trim(),
        sido: form.sido.trim() || null,
        district: form.district.trim() || null,
        dong: form.dong.trim() || null,
        naver_map_url: form.naverMapUrl.trim() || null,
      } as never);
      if (error) throw error;
      setMsg("헬스장을 추가했어요.");
      setForm({ name: "", address: "", sido: "", district: "", dong: "", naverMapUrl: "" });
    } catch {
      setMsg("추가에 실패했어요. (이미 등록된 이름+주소 조합일 수 있어요)");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title="헬스장 직접 추가" icon={<Plus className="h-4 w-4" />}>
      <div className="grid gap-2.5 sm:grid-cols-2">
        <input
          value={form.name}
          onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
          placeholder="헬스장 이름 *"
          className="h-10 rounded-xl border border-border bg-surface-muted px-3.5 text-[13px] font-semibold text-ink outline-none focus:border-ink focus:bg-white"
        />
        <input
          value={form.address}
          onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
          placeholder="주소 *"
          className="h-10 rounded-xl border border-border bg-surface-muted px-3.5 text-[13px] font-semibold text-ink outline-none focus:border-ink focus:bg-white"
        />
        <input
          value={form.sido}
          onChange={(e) => setForm((p) => ({ ...p, sido: e.target.value }))}
          placeholder="시/도"
          className="h-10 rounded-xl border border-border bg-surface-muted px-3.5 text-[13px] font-semibold text-ink outline-none focus:border-ink focus:bg-white"
        />
        <input
          value={form.district}
          onChange={(e) => setForm((p) => ({ ...p, district: e.target.value }))}
          placeholder="구/시"
          className="h-10 rounded-xl border border-border bg-surface-muted px-3.5 text-[13px] font-semibold text-ink outline-none focus:border-ink focus:bg-white"
        />
        <input
          value={form.dong}
          onChange={(e) => setForm((p) => ({ ...p, dong: e.target.value }))}
          placeholder="동"
          className="h-10 rounded-xl border border-border bg-surface-muted px-3.5 text-[13px] font-semibold text-ink outline-none focus:border-ink focus:bg-white"
        />
        <input
          value={form.naverMapUrl}
          onChange={(e) => setForm((p) => ({ ...p, naverMapUrl: e.target.value }))}
          placeholder="네이버 지도 링크"
          className="h-10 rounded-xl border border-border bg-surface-muted px-3.5 text-[13px] font-semibold text-ink outline-none focus:border-ink focus:bg-white"
        />
      </div>
      {msg && <p className="mt-2 text-[12px] font-bold text-ink-soft">{msg}</p>}
      <button
        onClick={submit}
        disabled={busy}
        className="mt-3 inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-4 text-[12.5px] font-extrabold text-white shadow-pop disabled:opacity-40"
      >
        <Plus className="h-4 w-4" /> {busy ? "추가 중..." : "헬스장 추가"}
      </button>
    </Card>
  );
}

// ---------- 트레이너 탭 ----------

type TrainerListRow = {
  id: string;
  name: string;
  gym: string | null;
  featured_rank: number | null;
  subscriptionPlan: string | null;
  studentCount: number;
  referredCount: number;
  referredPaidCount: number;
};

// 자동 배치 알고리즘: 관리 회원 수(×2) + 결제 전환(×5) + 추천 트레이너(×1) 가중 합산
function autoScore(t: TrainerListRow) {
  return t.studentCount * 2 + t.referredPaidCount * 5 + t.referredCount;
}

function TrainersTab() {
  const [query, setQuery] = useState("");
  const [rows, setRows] = useState<TrainerListRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [autoRanking, setAutoRanking] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [allRows, setAllRows] = useState<TrainerListRow[]>([]);

  useEffect(() => {
    setPage(0);
  }, [query]);

  const fetchTrainerPage = async (q: string, pg: number, cancelled: () => boolean) => {
    let req = supabase
      .from("trainers")
      .select("id,name,gym,featured_rank,subscription_plan", { count: "exact" })
      .order("featured_rank", { ascending: true, nullsFirst: false })
      .order("name", { ascending: true })
      .range(pg * PAGE_SIZE, pg * PAGE_SIZE + PAGE_SIZE - 1);
    if (q) req = req.ilike("name", `%${q}%`);
    const { data, count } = await req;
    if (cancelled()) return;
    const trainerRows = data ?? [];
    const ids = trainerRows.map((t) => t.id);
    const studentCountByTrainer = new Map<string, number>();
    const referredCountByTrainer = new Map<string, number>();
    const referredPaidCountByTrainer = new Map<string, number>();
    if (ids.length) {
      const [{ data: rosterRows }, { data: referralRows }] = await Promise.all([
        supabase.from("student_rosters").select("trainer_id").in("trainer_id", ids),
        supabase
          .from("trainer_referrals" as never)
          .select("referrer_trainer_id,status")
          .in("referrer_trainer_id", ids),
      ]);
      for (const row of rosterRows ?? []) {
        studentCountByTrainer.set(row.trainer_id, (studentCountByTrainer.get(row.trainer_id) ?? 0) + 1);
      }
      for (const row of (referralRows ?? []) as unknown as { referrer_trainer_id: string; status: string }[]) {
        referredCountByTrainer.set(
          row.referrer_trainer_id,
          (referredCountByTrainer.get(row.referrer_trainer_id) ?? 0) + 1,
        );
        if (row.status === "first_payment_completed" || row.status === "rewarded") {
          referredPaidCountByTrainer.set(
            row.referrer_trainer_id,
            (referredPaidCountByTrainer.get(row.referrer_trainer_id) ?? 0) + 1,
          );
        }
      }
    }
    if (cancelled()) return;
    const mapped = trainerRows.map((t) => ({
      id: t.id,
      name: t.name,
      gym: t.gym,
      featured_rank: t.featured_rank,
      subscriptionPlan: t.subscription_plan ?? "free",
      studentCount: studentCountByTrainer.get(t.id) ?? 0,
      referredCount: referredCountByTrainer.get(t.id) ?? 0,
      referredPaidCount: referredPaidCountByTrainer.get(t.id) ?? 0,
    }));
    setRows(mapped);
    setTotal(count ?? 0);
    setLoading(false);
  };

  useEffect(() => {
    let isCancelled = false;
    setLoading(true);
    void fetchTrainerPage(query.trim(), page, () => isCancelled);
    return () => { isCancelled = true; };
  }, [query, page]); // eslint-disable-line react-hooks/exhaustive-deps

  // 전체 트레이너 데이터 (자동 배치 + 미리보기용)
  const fetchAllForRanking = async () => {
    const { data: allTrainers } = await supabase
      .from("trainers")
      .select("id,name,gym,featured_rank,subscription_plan")
      .order("name", { ascending: true });
    const ids = (allTrainers ?? []).map((t) => t.id);
    if (!ids.length) return [];
    const [{ data: rosterRows }, { data: referralRows }] = await Promise.all([
      supabase.from("student_rosters").select("trainer_id").in("trainer_id", ids),
      supabase
        .from("trainer_referrals" as never)
        .select("referrer_trainer_id,status")
        .in("referrer_trainer_id", ids),
    ]);
    const sc = new Map<string, number>();
    const rc = new Map<string, number>();
    const rpc = new Map<string, number>();
    for (const row of rosterRows ?? []) sc.set(row.trainer_id, (sc.get(row.trainer_id) ?? 0) + 1);
    for (const row of (referralRows ?? []) as unknown as { referrer_trainer_id: string; status: string }[]) {
      rc.set(row.referrer_trainer_id, (rc.get(row.referrer_trainer_id) ?? 0) + 1);
      if (row.status === "first_payment_completed" || row.status === "rewarded")
        rpc.set(row.referrer_trainer_id, (rpc.get(row.referrer_trainer_id) ?? 0) + 1);
    }
    return (allTrainers ?? []).map((t) => ({
      id: t.id,
      name: t.name,
      gym: t.gym,
      featured_rank: t.featured_rank,
      subscriptionPlan: t.subscription_plan ?? "free",
      studentCount: sc.get(t.id) ?? 0,
      referredCount: rc.get(t.id) ?? 0,
      referredPaidCount: rpc.get(t.id) ?? 0,
    }));
  };

  const handleAutoRank = async () => {
    if (!confirm("전체 트레이너를 활동 지표 기반으로 자동 순위 배치합니다. 기존 수동 순위가 모두 초기화돼요. 계속할까요?")) return;
    setAutoRanking(true);
    setErr(null);
    try {
      const all = await fetchAllForRanking();
      const sorted = [...all].sort((a, b) => autoScore(b) - autoScore(a));
      const updates = sorted.map((t, i) => supabase.from("trainers").update({ featured_rank: i + 1 }).eq("id", t.id));
      const results = await Promise.all(updates);
      const failed = results.find((r) => r.error);
      if (failed?.error) throw failed.error;
      setAllRows(sorted.map((t, i) => ({ ...t, featured_rank: i + 1 })));
      setDrafts({});
      // 현재 페이지 새로고침
      let isCancelled = false;
      setLoading(true);
      await fetchTrainerPage(query.trim(), page, () => isCancelled);
    } catch {
      setErr("자동 배치 중 오류가 발생했어요. 다시 시도해주세요.");
    } finally {
      setAutoRanking(false);
    }
  };

  const handleShowPreview = async () => {
    if (showPreview) { setShowPreview(false); return; }
    const all = await fetchAllForRanking();
    setAllRows(all);
    setShowPreview(true);
  };

  const saveRank = async (trainer: TrainerListRow) => {
    const draft = drafts[trainer.id];
    const rank = draft === undefined || draft.trim() === "" ? null : Number(draft);
    setSavingId(trainer.id);
    setErr(null);
    try {
      const { error } = await supabase.from("trainers").update({ featured_rank: rank }).eq("id", trainer.id);
      if (error) throw error;
      setRows((prev) => prev.map((t) => (t.id === trainer.id ? { ...t, featured_rank: rank } : t)));
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[trainer.id];
        return next;
      });
    } catch {
      setErr("순위 저장에 실패했어요. 다시 시도해주세요.");
    } finally {
      setSavingId(null);
    }
  };

  const maxPage = Math.max(0, Math.ceil(total / PAGE_SIZE) - 1);

  return (
    <Card title={`전체 트레이너 (${total.toLocaleString()})`} icon={<Trophy className="h-4 w-4" />}>
      <p className="text-[11.5px] text-ink-soft">
        순위를 지정하면 트레이너 랭킹(우측 레일 "인기 트레이너 TOP 5")에 그 순서대로 노출돼요. 숫자가 낮을수록 먼저 보여요.
        새로 가입한 트레이너는 순위 미지정 시 가입일 최신 순으로 자동 배치됩니다.
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          onClick={handleAutoRank}
          disabled={autoRanking}
          className="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-3.5 text-[12px] font-extrabold text-white shadow-pop disabled:opacity-40"
        >
          <Wand2 className="h-3.5 w-3.5" />
          {autoRanking ? "배치 중..." : "자동 배치"}
        </button>
        <button
          onClick={handleShowPreview}
          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border-strong bg-white px-3.5 text-[12px] font-bold text-ink"
        >
          {showPreview ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          {showPreview ? "미리보기 닫기" : "현재 TOP 5 미리보기"}
        </button>
        <p className="text-[11px] text-ink-soft">자동 배치: 관리 회원 ×2 + 결제 전환 ×5 + 추천 트레이너 ×1</p>
      </div>

      {showPreview && allRows.length > 0 && (
        <div className="mt-3 rounded-xl border border-primary/20 bg-primary/[0.03] p-3">
          <p className="mb-2 text-[11px] font-extrabold uppercase tracking-wider text-primary">인기 트레이너 TOP 5 (현재 랭킹)</p>
          <ol className="space-y-1.5">
            {[...allRows]
              .sort((a, b) => {
                const ar = a.featured_rank ?? 9999;
                const br = b.featured_rank ?? 9999;
                if (ar !== br) return ar - br;
                return autoScore(b) - autoScore(a);
              })
              .slice(0, 5)
              .map((t, i) => (
                <li key={t.id} className="flex items-center gap-2 text-[12px]">
                  <span className="grid h-5 w-5 shrink-0 place-items-center rounded-md bg-white text-[10px] font-black text-ink-soft shadow-sm">
                    {i + 1}
                  </span>
                  <span className="font-bold text-ink">{t.name}</span>
                  <span className="text-ink-soft">{t.gym ?? "소속 미입력"}</span>
                  <span className="ml-auto text-[11px] tabular-nums text-ink-soft">
                    회원 {t.studentCount} · 전환 {t.referredPaidCount}
                  </span>
                </li>
              ))}
          </ol>
        </div>
      )}

      <div className="relative mt-3">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="트레이너 이름 검색"
          className="h-10 w-full rounded-xl border border-border bg-surface-muted pl-10 pr-3.5 text-[13px] font-semibold text-ink outline-none focus:border-ink focus:bg-white"
        />
      </div>
      {err && <p className="mt-2 text-[12px] font-bold text-destructive">{err}</p>}

      <div className="mt-3 overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-[13px]">
          <thead className="bg-surface-muted">
            <tr className="text-[11px] font-bold uppercase text-ink-soft">
              <th className="px-3 py-2.5 text-left">이름</th>
              <th className="hidden px-3 py-2.5 text-left sm:table-cell">소속</th>
              <th className="px-3 py-2.5 text-center">요금제</th>
              <th className="px-3 py-2.5 text-center">관리 회원</th>
              <th className="px-3 py-2.5 text-center">추천 트레이너</th>
              <th className="px-3 py-2.5 text-center">결제 전환</th>
              <th className="px-3 py-2.5 text-center">순위</th>
              <th className="px-3 py-2.5 text-center">저장</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((t) => (
              <tr key={t.id}>
                <td className="px-3 py-2.5">
                  <p className="font-bold text-ink">{t.name}</p>
                  <p className="truncate text-[11px] text-ink-soft sm:hidden">{t.gym ?? "소속 미입력"}</p>
                </td>
                <td className="hidden px-3 py-2.5 text-ink-soft sm:table-cell">{t.gym ?? "소속 미입력"}</td>
                <td className="px-3 py-2.5 text-center">
                  <span className="inline-flex h-6 items-center rounded-full bg-primary/10 px-2.5 text-[11px] font-extrabold capitalize text-primary">
                    {t.subscriptionPlan}
                  </span>
                </td>
                <td className="px-3 py-2.5 text-center font-bold tabular-nums text-ink">{t.studentCount}명</td>
                <td className="px-3 py-2.5 text-center font-bold tabular-nums text-ink">{t.referredCount}명</td>
                <td className="px-3 py-2.5 text-center font-bold tabular-nums text-primary">
                  {t.referredPaidCount}명
                </td>
                <td className="px-3 py-2.5">
                  <input
                    type="number"
                    min={1}
                    value={drafts[t.id] ?? t.featured_rank ?? ""}
                    onChange={(e) => setDrafts((prev) => ({ ...prev, [t.id]: e.target.value }))}
                    placeholder="-"
                    className="mx-auto block h-9 w-16 rounded-lg border border-border bg-white px-2 text-center text-[13px] font-bold text-ink outline-none focus:border-ink"
                  />
                </td>
                <td className="px-3 py-2.5 text-center">
                  <button
                    onClick={() => saveRank(t)}
                    disabled={savingId === t.id}
                    className="inline-flex h-8 items-center gap-1 rounded-full bg-ink px-3 text-[11px] font-extrabold text-white disabled:opacity-40"
                  >
                    <Save className="h-3 w-3" /> 저장
                  </button>
                </td>
              </tr>
            ))}
            {!loading && rows.length === 0 && (
              <tr>
                <td colSpan={8} className="px-3 py-8 text-center text-[12px] text-ink-soft">
                  검색 결과가 없어요.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-3 flex items-center justify-center gap-3">
        <button
          onClick={() => setPage((p) => Math.max(0, p - 1))}
          disabled={page <= 0}
          className="h-8 rounded-full border border-border-strong bg-white px-3 text-[11px] font-bold text-ink disabled:opacity-40"
        >
          이전
        </button>
        <span className="text-[11px] font-bold text-ink-soft tabular-nums">
          {page + 1} / {maxPage + 1}
        </span>
        <button
          onClick={() => setPage((p) => Math.min(maxPage, p + 1))}
          disabled={page >= maxPage}
          className="h-8 rounded-full border border-border-strong bg-white px-3 text-[11px] font-bold text-ink disabled:opacity-40"
        >
          다음
        </button>
      </div>
    </Card>
  );
}

// ---------- 광고 탭 ----------

const AD_AUDIENCE_LABEL: Record<string, string> = { all: "전체", student: "회원", trainer: "트레이너" };
// 우측 레일 광고 카드는 모바일 메뉴 패널(최대 폭 ~384px) 안에서 폭 100%로 렌더링되고,
// 상단에 16:9 비율로 이미지를 보여준다 — 레티나 화면까지 또렷하게 보이도록 1200x675(16:9)를 권장.
const AD_IMAGE_RECOMMENDATION = "권장 이미지 크기: 1200 × 675px (16:9 비율), 5MB 이하";

type Ad = {
  id: string;
  audience: string;
  placement: string;
  label: string;
  title: string;
  description: string;
  cta_label: string;
  cta_href: string;
  tone: string;
  is_active: boolean;
  image_url: string | null;
  starts_at: string | null;
  ends_at: string | null;
  advertiser_name: string | null;
  advertiser_contact: string | null;
  revenue_amount: number | null;
  paid_at: string | null;
};

type AdForm = {
  title: string;
  description: string;
  audience: string;
  placement: string;
  ctaLabel: string;
  ctaHref: string;
  advertiserName: string;
  advertiserContact: string;
  revenueAmount: string;
  paidAt: string;
  startsAt: string;
  endsAt: string;
};

const EMPTY_AD_FORM: AdForm = {
  title: "",
  description: "",
  audience: "all",
  placement: "mobile_menu",
  ctaLabel: "자세히 보기",
  ctaHref: "/pricing",
  advertiserName: "",
  advertiserContact: "",
  revenueAmount: "",
  paidAt: "",
  startsAt: "",
  endsAt: "",
};

function placementLabel(p: string) {
  if (p === "left_rail") return "데스크톱 좌측 사이드바";
  if (p === "mobile_menu") return "모바일 우측 메뉴";
  return p;
}

function AdFormFields({
  form,
  setForm,
  imageFile,
  imagePreview,
  fileInputRef,
  onPickImage,
}: {
  form: AdForm;
  setForm: (fn: (p: AdForm) => AdForm) => void;
  imageFile: File | null;
  imagePreview: string | null;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onPickImage: (f: File) => void;
}) {
  const inp = "h-10 rounded-xl border border-border bg-surface-muted px-3.5 text-[13px] font-semibold text-ink outline-none focus:border-ink focus:bg-white";
  return (
    <div className="grid gap-2.5 sm:grid-cols-2">
      {/* 콘텐츠 */}
      <p className="sm:col-span-2 text-[11px] font-extrabold uppercase tracking-wider text-ink-soft">광고 콘텐츠</p>
      <input value={form.title} onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))} placeholder="제목" className={inp} />
      <select value={form.audience} onChange={(e) => setForm((p) => ({ ...p, audience: e.target.value }))} className={inp}>
        <option value="all">대상: 전체</option>
        <option value="student">대상: 회원</option>
        <option value="trainer">대상: 트레이너</option>
      </select>
      <select value={form.placement} onChange={(e) => setForm((p) => ({ ...p, placement: e.target.value }))} className={inp}>
        <option value="mobile_menu">위치: 모바일 우측 메뉴</option>
        <option value="left_rail">위치: 데스크톱 좌측 사이드바</option>
      </select>
      <input value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} placeholder="내용" className={inp} />
      <input value={form.ctaLabel} onChange={(e) => setForm((p) => ({ ...p, ctaLabel: e.target.value }))} placeholder="버튼 텍스트" className={inp} />
      <input value={form.ctaHref} onChange={(e) => setForm((p) => ({ ...p, ctaHref: e.target.value }))} placeholder="이동 경로 (예: /pricing)" className={inp} />

      {/* 배너 이미지 */}
      <div className="sm:col-span-2 rounded-xl border border-dashed border-border-strong bg-surface-muted p-3">
        <p className="text-[11px] font-extrabold uppercase tracking-wider text-ink-soft">배너 이미지 (선택)</p>
        <p className="mt-0.5 text-[11px] text-ink-soft">{AD_IMAGE_RECOMMENDATION}</p>
        <div className="mt-2 flex items-center gap-3">
          {imagePreview && <img src={imagePreview} alt="" className="h-14 w-24 rounded-lg object-cover" />}
          <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) onPickImage(f); }} />
          <button onClick={() => fileInputRef.current?.click()} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border-strong bg-white px-3.5 text-[12px] font-bold text-ink">
            <ImageIcon className="h-3.5 w-3.5" /> {imageFile ? "이미지 변경" : "이미지 선택"}
          </button>
        </div>
      </div>

      {/* 집행 기간 */}
      <p className="sm:col-span-2 mt-1 text-[11px] font-extrabold uppercase tracking-wider text-ink-soft flex items-center gap-1.5">
        <CalendarRange className="h-3.5 w-3.5" /> 집행 기간
      </p>
      <div>
        <label className="mb-1 block text-[11px] text-ink-soft">시작일</label>
        <input type="datetime-local" value={form.startsAt} onChange={(e) => setForm((p) => ({ ...p, startsAt: e.target.value }))} className={inp + " w-full"} />
      </div>
      <div>
        <label className="mb-1 block text-[11px] text-ink-soft">종료일</label>
        <input type="datetime-local" value={form.endsAt} onChange={(e) => setForm((p) => ({ ...p, endsAt: e.target.value }))} className={inp + " w-full"} />
      </div>

      {/* 광고주 / 결제 정보 */}
      <p className="sm:col-span-2 mt-1 text-[11px] font-extrabold uppercase tracking-wider text-ink-soft flex items-center gap-1.5">
        <Building2 className="h-3.5 w-3.5" /> 광고주 정보
      </p>
      <input value={form.advertiserName} onChange={(e) => setForm((p) => ({ ...p, advertiserName: e.target.value }))} placeholder="업체명" className={inp} />
      <input value={form.advertiserContact} onChange={(e) => setForm((p) => ({ ...p, advertiserContact: e.target.value }))} placeholder="담당자 연락처 (이름/전화/이메일)" className={inp} />

      <p className="sm:col-span-2 mt-1 text-[11px] font-extrabold uppercase tracking-wider text-ink-soft flex items-center gap-1.5">
        <Banknote className="h-3.5 w-3.5" /> 결제 정보
      </p>
      <div>
        <label className="mb-1 block text-[11px] text-ink-soft">광고비 (원)</label>
        <input type="number" value={form.revenueAmount} onChange={(e) => setForm((p) => ({ ...p, revenueAmount: e.target.value }))} placeholder="0" className={inp + " w-full"} />
      </div>
      <div>
        <label className="mb-1 block text-[11px] text-ink-soft">결제일</label>
        <input type="date" value={form.paidAt} onChange={(e) => setForm((p) => ({ ...p, paidAt: e.target.value }))} className={inp + " w-full"} />
      </div>
    </div>
  );
}

async function uploadAdImage(file: File): Promise<string> {
  const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
  const path = `${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from("ad-images").upload(path, file, { cacheControl: "3600", upsert: true });
  if (error) throw error;
  return supabase.storage.from("ad-images").getPublicUrl(path).data.publicUrl;
}

function adFormToPayload(form: AdForm, imageUrl?: string | null) {
  return {
    title: form.title.trim(),
    description: form.description.trim(),
    audience: form.audience,
    placement: form.placement,
    cta_label: form.ctaLabel.trim() || "자세히 보기",
    cta_href: form.ctaHref.trim() || "/",
    advertiser_name: form.advertiserName.trim() || null,
    advertiser_contact: form.advertiserContact.trim() || null,
    revenue_amount: form.revenueAmount ? Number(form.revenueAmount) : null,
    paid_at: form.paidAt || null,
    starts_at: form.startsAt || null,
    ends_at: form.endsAt || null,
    ...(imageUrl !== undefined ? { image_url: imageUrl } : {}),
  };
}

function adToForm(ad: Ad): AdForm {
  return {
    title: ad.title,
    description: ad.description,
    audience: ad.audience,
    placement: ad.placement,
    ctaLabel: ad.cta_label,
    ctaHref: ad.cta_href,
    advertiserName: ad.advertiser_name ?? "",
    advertiserContact: ad.advertiser_contact ?? "",
    revenueAmount: ad.revenue_amount != null ? String(ad.revenue_amount) : "",
    paidAt: ad.paid_at ? ad.paid_at.slice(0, 10) : "",
    startsAt: ad.starts_at ? ad.starts_at.slice(0, 16) : "",
    endsAt: ad.ends_at ? ad.ends_at.slice(0, 16) : "",
  };
}

function AdsSection() {
  const [ads, setAds] = useState<Ad[]>([]);
  const [form, setForm] = useState<AdForm>(EMPTY_AD_FORM);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  // 수정 상태
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<AdForm>(EMPTY_AD_FORM);
  const [editImageFile, setEditImageFile] = useState<File | null>(null);
  const [editImagePreview, setEditImagePreview] = useState<string | null>(null);
  const editFileInputRef = useRef<HTMLInputElement>(null);
  const [editBusy, setEditBusy] = useState(false);
  const [editMsg, setEditMsg] = useState<string | null>(null);

  const load = () => {
    supabase
      .from("app_ads" as never)
      .select("id,audience,placement,label,title,description,cta_label,cta_href,tone,is_active,image_url,starts_at,ends_at,advertiser_name,advertiser_contact,revenue_amount,paid_at")
      .order("priority", { ascending: true })
      .then(({ data }) => setAds((data ?? []) as unknown as Ad[]));
  };

  useEffect(() => { load(); }, []);

  const toggleActive = async (ad: Ad) => {
    await supabase.from("app_ads" as never).update({ is_active: !ad.is_active } as never).eq("id", ad.id);
    load();
  };

  const startEdit = (ad: Ad) => {
    setEditingId(ad.id);
    setEditForm(adToForm(ad));
    setEditImageFile(null);
    setEditImagePreview(ad.image_url);
    setEditMsg(null);
  };

  const cancelEdit = () => { setEditingId(null); setEditMsg(null); };

  const saveEdit = async (ad: Ad) => {
    setEditBusy(true);
    setEditMsg(null);
    try {
      let imageUrl: string | null | undefined = undefined;
      if (editImageFile) imageUrl = await uploadAdImage(editImageFile);
      const payload = adFormToPayload(editForm, imageUrl);
      const { error } = await supabase.from("app_ads" as never).update(payload as never).eq("id", ad.id);
      if (error) throw error;
      setEditingId(null);
      load();
    } catch {
      setEditMsg("저장에 실패했어요. 다시 시도해주세요.");
    } finally {
      setEditBusy(false);
    }
  };

  const addAd = async () => {
    if (!form.title.trim()) { setMsg("제목을 입력해주세요."); return; }
    setBusy(true);
    setMsg(null);
    try {
      let imageUrl: string | null = null;
      if (imageFile) imageUrl = await uploadAdImage(imageFile);
      const { error } = await supabase.from("app_ads" as never).insert(adFormToPayload(form, imageUrl) as never);
      if (error) throw error;
      setForm(EMPTY_AD_FORM);
      setImageFile(null);
      setImagePreview(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      load();
    } catch {
      setMsg("광고 추가에 실패했어요. 다시 시도해주세요.");
    } finally {
      setBusy(false);
    }
  };

  const now = new Date();
  const isLive = (ad: Ad) => {
    if (!ad.is_active) return false;
    if (ad.starts_at && new Date(ad.starts_at) > now) return false;
    if (ad.ends_at && new Date(ad.ends_at) < now) return false;
    return true;
  };

  return (
    <Card title="광고 관리" icon={<Megaphone className="h-4 w-4" />}>
      {/* 노출 위치 안내 */}
      <div className="rounded-xl border border-border bg-surface-muted p-3 text-[11.5px] text-ink-soft space-y-1">
        <p className="font-bold text-ink text-[12px]">광고 노출 위치 안내</p>
        <p>• <span className="font-semibold">데스크톱 좌측 사이드바 (left_rail)</span>: PC 브라우저에서만 보이는 왼쪽 사이드바에 표시됩니다.</p>
        <p>• <span className="font-semibold">모바일 우측 메뉴 (mobile_menu)</span>: 모바일에서 우상단 햄버거(≡) 버튼을 눌렀을 때 열리는 패널에 표시됩니다.</p>
        <p className="text-amber-700 font-semibold">모바일에서 확인하려면 "모바일 우측 메뉴"로 설정하고 활성화해야 합니다.</p>
      </div>

      {/* 광고 목록 */}
      <ul className="mt-3 divide-y divide-border rounded-xl border border-border">
        {ads.map((ad) => (
          <li key={ad.id}>
            <div className="flex items-center gap-3 px-4 py-3">
              {ad.image_url ? (
                <img src={ad.image_url} alt="" className="h-12 w-20 shrink-0 rounded-lg object-cover" />
              ) : (
                <span className="grid h-12 w-20 shrink-0 place-items-center rounded-lg bg-surface-muted text-muted-foreground">
                  <ImageIcon className="h-4 w-4" />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className={`inline-flex h-5 shrink-0 items-center rounded-full px-2 text-[10px] font-extrabold ${isLive(ad) ? "bg-green-100 text-green-700" : "bg-surface-muted border border-border text-ink-soft"}`}>
                    {isLive(ad) ? "집행 중" : ad.is_active ? "활성(기간 외)" : "비활성"}
                  </span>
                  <span className="inline-flex h-5 shrink-0 items-center rounded-full bg-primary/10 px-2 text-[10px] font-extrabold text-primary">
                    {AD_AUDIENCE_LABEL[ad.audience] ?? ad.audience}
                  </span>
                  <span className="inline-flex h-5 shrink-0 items-center rounded-full bg-surface-muted border border-border px-2 text-[10px] font-bold text-ink-soft">
                    {placementLabel(ad.placement)}
                  </span>
                  <p className="truncate text-[13px] font-black text-ink">{ad.title.replace(/\n/g, " ")}</p>
                </div>
                <p className="truncate text-[11.5px] text-ink-soft">{ad.description}</p>
                {(ad.advertiser_name || ad.starts_at) && (
                  <div className="mt-1 flex flex-wrap gap-2 text-[11px] text-ink-soft">
                    {ad.advertiser_name && <span className="flex items-center gap-0.5"><Building2 className="h-3 w-3" />{ad.advertiser_name}</span>}
                    {ad.revenue_amount != null && <span className="flex items-center gap-0.5"><Banknote className="h-3 w-3" />{ad.revenue_amount.toLocaleString()}원</span>}
                    {ad.starts_at && <span className="flex items-center gap-0.5"><CalendarRange className="h-3 w-3" />{ad.starts_at.slice(0, 10)} ~ {ad.ends_at?.slice(0, 10) ?? "∞"}</span>}
                  </div>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  onClick={() => editingId === ad.id ? cancelEdit() : startEdit(ad)}
                  className="inline-flex h-8 items-center gap-1 rounded-full border border-border-strong bg-white px-3 text-[11px] font-extrabold text-ink"
                >
                  {editingId === ad.id ? <ChevronUp className="h-3 w-3" /> : <Pencil className="h-3 w-3" />}
                  {editingId === ad.id ? "닫기" : "수정"}
                </button>
                <button
                  onClick={() => toggleActive(ad)}
                  className={`h-8 rounded-full px-3 text-[11px] font-extrabold ${ad.is_active ? "bg-primary text-white" : "border border-border-strong bg-white text-ink-soft"}`}
                >
                  {ad.is_active ? "활성" : "비활성"}
                </button>
              </div>
            </div>

            {/* 인라인 수정 폼 */}
            {editingId === ad.id && (
              <div className="border-t border-border bg-surface-muted/50 px-4 py-4">
                <AdFormFields
                  form={editForm}
                  setForm={setEditForm}
                  imageFile={editImageFile}
                  imagePreview={editImagePreview}
                  fileInputRef={editFileInputRef}
                  onPickImage={(f) => { setEditImageFile(f); setEditImagePreview(URL.createObjectURL(f)); }}
                />
                {editMsg && <p className="mt-2 text-[12px] font-bold text-destructive">{editMsg}</p>}
                <div className="mt-3 flex gap-2">
                  <button
                    onClick={() => saveEdit(ad)}
                    disabled={editBusy}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full bg-ink px-4 text-[12px] font-extrabold text-white disabled:opacity-40"
                  >
                    <Save className="h-3.5 w-3.5" /> {editBusy ? "저장 중..." : "저장"}
                  </button>
                  <button onClick={cancelEdit} className="inline-flex h-9 items-center rounded-full border border-border px-4 text-[12px] font-bold text-ink-soft">
                    취소
                  </button>
                </div>
              </div>
            )}
          </li>
        ))}
        {ads.length === 0 && (
          <li className="px-4 py-6 text-center text-[12px] text-ink-soft">등록된 광고가 없어요.</li>
        )}
      </ul>

      {/* 새 광고 추가 */}
      <p className="mt-5 text-[11px] font-extrabold uppercase tracking-wider text-ink-soft">새 광고 추가</p>
      <div className="mt-2">
        <AdFormFields
          form={form}
          setForm={setForm}
          imageFile={imageFile}
          imagePreview={imagePreview}
          fileInputRef={fileInputRef}
          onPickImage={(f) => { setImageFile(f); setImagePreview(URL.createObjectURL(f)); }}
        />
      </div>
      {msg && <p className="mt-2 text-[12px] font-bold text-destructive">{msg}</p>}
      <button
        onClick={addAd}
        disabled={busy}
        className="mt-3 inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-4 text-[12.5px] font-extrabold text-white shadow-pop disabled:opacity-40"
      >
        <Plus className="h-4 w-4" /> {busy ? "추가 중..." : "광고 추가"}
      </button>
    </Card>
  );
}
