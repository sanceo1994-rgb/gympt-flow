import { createFileRoute } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useMemo, useState } from "react";
import {
  BadgeCheck,
  CalendarClock,
  Check,
  Hand,
  RotateCcw,
  Sparkles,
  TriangleAlert,
  UserRound,
  Users,
} from "lucide-react";

export const Route = createFileRoute("/test")({
  head: () => ({
    meta: [{ title: "상태별 수업시간 자동 배분 테스트 | PickGymPT" }],
  }),
  component: SchedulingTestPage,
});

// ---------------------------------------------------------------------------
// 흐름:
//  ① 트레이너가 회원 상태(정식 50분 / OT 20분)를 관리한다.
//  ② 학생은 자기 유저를 고르고, 타임테이블에서 가능 시간을 고른다.
//     - 시간대(hour)를 누르면 그 시간 통째로 선택 (편의)
//     - 시간대 안의 10분 칸을 눌러 세부 조정 (정밀)
//  ③ 서비스가 상태별 수업 길이로 자동 배분한다 — 10분 단위 시작, 백투백 선호.
//     결과는 왼쪽 트레이너 화면에 실시간 반영된다.
// ---------------------------------------------------------------------------

const OPEN = 9 * 60; // 09:00
const CLOSE = 18 * 60; // 18:00
const HOURS = Array.from({ length: (CLOSE - OPEN) / 60 }, (_, i) => OPEN / 60 + i); // 9..17
const SEGMENTS = [0, 10, 20, 30, 40, 50];

type MemberStatus = "regular" | "ot";

const STATUS_META: Record<MemberStatus, { label: string; duration: number; badge: string }> = {
  regular: { label: "정식", duration: 50, badge: "bg-[#E9F8EF] text-[#167349] border-[#BFE8CE]" },
  ot: { label: "OT", duration: 20, badge: "bg-[#FFF2C7] text-[#8A5A00] border-[#F4D56D]" },
};

type Member = { id: string; name: string; color: string; status: MemberStatus };

const INITIAL_MEMBERS: Member[] = [
  { id: "harin", name: "김하린", color: "#E23A8A", status: "regular" },
  { id: "doyun", name: "박도윤", color: "#2563EB", status: "regular" },
  { id: "seoa", name: "이서아", color: "#16A34A", status: "ot" },
  { id: "minjun", name: "최민준", color: "#F59E0B", status: "regular" },
  { id: "yuna", name: "정유나", color: "#8B5CF6", status: "ot" },
];

// 데모가 비어 보이지 않게 두 명은 미리 제출해둔 상태로 시작
const INITIAL_AVAIL: Record<string, number[]> = {
  harin: rangeCells(10 * 60, 12 * 60), // 10:00–12:00
  doyun: rangeCells(10 * 60, 11 * 60), // 10:00–11:00
  seoa: [],
  minjun: [],
  yuna: [],
};

type PlacedSession = { memberId: string; start: number; duration: number };

function rangeCells(start: number, end: number) {
  const cells: number[] = [];
  for (let t = start; t < end; t += 10) cells.push(t);
  return cells;
}

// 상태별 수업 길이로 자동 배분.
// 선택지가 적은 학생부터, 가능한 자리 중 "앞 수업에 딱 붙는 자리"를 우선(백투백),
// 없으면 가장 이른 자리. 시작 시간은 10분 단위 어디든 가능하다.
function allocate(members: Member[], avail: Record<string, Set<number>>) {
  const placed: PlacedSession[] = [];
  const unplaced: string[] = [];
  const submitted = members.filter((m) => (avail[m.id]?.size ?? 0) > 0);
  submitted.sort((a, b) => (avail[a.id]?.size ?? 0) - (avail[b.id]?.size ?? 0));

  for (const member of submitted) {
    const duration = STATUS_META[member.status].duration;
    const cells = avail[member.id];
    const feasible: number[] = [];
    for (let start = OPEN; start + duration <= CLOSE; start += 10) {
      let covered = true;
      for (let t = start; t < start + duration; t += 10) {
        if (!cells.has(t)) {
          covered = false;
          break;
        }
      }
      if (!covered) continue;
      if (placed.some((p) => start < p.start + p.duration && p.start < start + duration)) continue;
      feasible.push(start);
    }
    if (!feasible.length) {
      unplaced.push(member.id);
      continue;
    }
    const ends = new Set(placed.map((p) => p.start + p.duration));
    const backToBack = feasible.find((s) => ends.has(s));
    placed.push({ memberId: member.id, start: backToBack ?? feasible[0], duration });
  }

  return { placed: placed.sort((a, b) => a.start - b.start), unplaced };
}

function SchedulingTestPage() {
  const [members, setMembers] = useState<Member[]>(INITIAL_MEMBERS);
  const [avail, setAvail] = useState<Record<string, Set<number>>>(() =>
    Object.fromEntries(Object.entries(INITIAL_AVAIL).map(([k, v]) => [k, new Set(v)])),
  );
  const [activeId, setActiveId] = useState<string>("minjun");

  const active = members.find((m) => m.id === activeId) ?? members[0];
  const activeCells = avail[active.id] ?? new Set<number>();

  const { placed, unplaced } = useMemo(() => allocate(members, avail), [members, avail]);
  const memberById = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const myPlacement = placed.find((p) => p.memberId === active.id) ?? null;
  const submittedCount = members.filter((m) => (avail[m.id]?.size ?? 0) > 0).length;
  const totalMinutes = placed.reduce((sum, p) => sum + p.duration, 0);

  const setStatus = (memberId: string, status: MemberStatus) => {
    setMembers((prev) => prev.map((m) => (m.id === memberId ? { ...m, status } : m)));
  };

  const toggleCell = (cell: number) => {
    setAvail((prev) => {
      const next = new Set(prev[active.id] ?? []);
      if (next.has(cell)) next.delete(cell);
      else next.add(cell);
      return { ...prev, [active.id]: next };
    });
  };

  const toggleHour = (hour: number) => {
    setAvail((prev) => {
      const next = new Set(prev[active.id] ?? []);
      const cells = SEGMENTS.map((s) => hour * 60 + s);
      const allOn = cells.every((c) => next.has(c));
      cells.forEach((c) => (allOn ? next.delete(c) : next.add(c)));
      return { ...prev, [active.id]: next };
    });
  };

  const resetAll = () => {
    setMembers(INITIAL_MEMBERS);
    setAvail(Object.fromEntries(Object.entries(INITIAL_AVAIL).map(([k, v]) => [k, new Set(v)])));
    setActiveId("minjun");
  };

  return (
    <main className="min-h-screen bg-[#F6F7FB] text-ink">
      <div className="mx-auto flex min-h-screen max-w-[1680px] flex-col">
        <header className="flex flex-col gap-4 border-b border-border bg-white px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-[12px] font-black uppercase tracking-[0.18em] text-primary">Scheduling Lab</p>
            <h1 className="mt-1 text-[24px] font-black leading-tight text-ink sm:text-[30px]">
              회원 상태(정식 50분 · OT 20분)에 따라 자동으로 시간을 배분
            </h1>
            <p className="mt-1 max-w-3xl text-[12.5px] leading-relaxed text-ink-soft">
              오른쪽에서 유저를 골라 가능 시간을 선택하면, 왼쪽 트레이너 화면에 수요와 자동 배분 결과가 즉시
              반영됩니다. 시간대를 누르면 통째로, 10분 칸을 누르면 세밀하게 선택돼요.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2 text-[12px] font-bold text-ink-soft">
            <Metric label="제출" value={`${submittedCount}/5명`} />
            <Metric label="배정" value={`${placed.length}건`} tone={placed.length ? "good" : undefined} />
            <Metric
              label="미배정"
              value={unplaced.length ? `${unplaced.length}명` : "없음"}
              tone={unplaced.length ? "bad" : "good"}
            />
            <Metric label="총 수업" value={`${totalMinutes}분`} />
          </div>
        </header>

        <section className="grid flex-1 lg:grid-cols-2">
          {/* ---------------- 트레이너 화면 ---------------- */}
          <section className="border-b border-border bg-white p-4 lg:border-b-0 lg:border-r lg:p-5">
            <PanelHeader
              icon={<Users className="h-5 w-5" />}
              eyebrow="Trainer"
              title="트레이너 화면"
              desc="회원 상태를 바꾸면 그 학생의 수업 길이(50분/20분)가 바뀌고, 배분 결과가 곧바로 다시 계산됩니다."
            />

            {/* 회원 관리 */}
            <div className="mt-5 rounded-[8px] border border-border bg-[#FAFBFE] p-4">
              <p className="text-[13px] font-black text-ink">회원 관리 — 상태값이 수업 길이를 결정</p>
              <p className="mt-1 text-[12px] text-ink-soft">정식 학생 50분 · OT(체험) 학생 20분</p>
              <div className="mt-3 space-y-2">
                {members.map((member) => {
                  const cells = avail[member.id]?.size ?? 0;
                  const placement = placed.find((p) => p.memberId === member.id);
                  const failed = unplaced.includes(member.id);
                  return (
                    <div key={member.id} className="flex flex-wrap items-center gap-2 rounded-[8px] border border-border bg-white p-2.5">
                      <span
                        className="inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-[11px] font-extrabold text-white"
                        style={{ backgroundColor: member.color }}
                      >
                        {member.name}
                      </span>
                      <div className="flex overflow-hidden rounded-[6px] border border-border">
                        {(Object.keys(STATUS_META) as MemberStatus[]).map((status) => (
                          <button
                            key={status}
                            onClick={() => setStatus(member.id, status)}
                            className={`h-7 px-2.5 text-[11px] font-black transition ${
                              member.status === status ? "bg-ink text-white" : "bg-white text-ink-soft hover:bg-muted"
                            }`}
                          >
                            {STATUS_META[status].label} {STATUS_META[status].duration}분
                          </button>
                        ))}
                      </div>
                      <span className="ml-auto text-right text-[11.5px] font-bold">
                        {placement ? (
                          <span className="inline-flex items-center gap-1 text-[#167349]">
                            <BadgeCheck className="h-3.5 w-3.5" />
                            {formatTime(placement.start)}–{formatTime(placement.start + placement.duration)}
                          </span>
                        ) : failed ? (
                          <span className="inline-flex items-center gap-1 text-[#B91C1C]">
                            <TriangleAlert className="h-3.5 w-3.5" /> 자리 없음
                          </span>
                        ) : cells > 0 ? (
                          <span className="text-ink-soft">계산 중…</span>
                        ) : (
                          <span className="text-ink-soft/60">가능 시간 미제출</span>
                        )}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 수요 현황 */}
            <div className="mt-4 rounded-[8px] border border-border bg-[#FAFBFE] p-4">
              <p className="text-[13px] font-black text-ink">학생별 가능 시간 (실시간 반영)</p>
              <p className="mt-1 text-[12px] text-ink-soft">오른쪽에서 학생이 시간을 고르는 즉시 여기 나타나요.</p>
              <div className="mt-3 space-y-1.5">
                {HOURS.map((hour) => {
                  const rows = members.filter((m) =>
                    SEGMENTS.some((s) => avail[m.id]?.has(hour * 60 + s)),
                  );
                  return (
                    <div key={hour} className="flex items-center gap-2">
                      <span className="w-12 shrink-0 text-right text-[12px] font-black tabular-nums text-ink-soft">
                        {String(hour).padStart(2, "0")}:00
                      </span>
                      <div
                        className={`flex min-h-[30px] flex-1 flex-wrap items-center gap-1 rounded-[8px] px-2 py-1 ${
                          rows.length ? "bg-primary/[0.06]" : "bg-white ring-1 ring-border/60"
                        }`}
                      >
                        {rows.map((m) => {
                          const partial = !SEGMENTS.every((s) => avail[m.id]?.has(hour * 60 + s));
                          return (
                            <span
                              key={m.id}
                              className="inline-flex h-6 items-center gap-1 rounded-full border px-2 text-[10.5px] font-extrabold"
                              style={{ borderColor: m.color, color: m.color }}
                            >
                              {m.name}
                              {partial && <span className="text-[9px] font-bold opacity-70">일부</span>}
                            </span>
                          );
                        })}
                        {!rows.length && <span className="text-[11px] text-ink-soft/40">—</span>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 배분 타임라인 */}
            <div className="mt-4 rounded-[8px] border border-border bg-[#FAFBFE] p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[13px] font-black text-ink">자동 배분 결과</p>
                <button
                  onClick={resetAll}
                  className="grid h-8 w-8 place-items-center rounded-[8px] border border-border text-ink-soft hover:bg-muted"
                  title="전체 초기화"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-1 text-[12px] text-ink-soft">
                선택지가 적은 학생부터, 앞 수업에 딱 붙는 자리를 우선으로 잡아요(10분 단위 시작).
              </p>

              {placed.length ? (
                <>
                  <div className="relative mt-3 h-12 overflow-hidden rounded-[8px] bg-white ring-1 ring-border">
                    {HOURS.map((h) => (
                      <div
                        key={h}
                        className="absolute top-0 h-full border-l border-border/50"
                        style={{ left: `${((h * 60 - OPEN) / (CLOSE - OPEN)) * 100}%` }}
                      >
                        <span className="absolute left-0.5 top-0.5 text-[9px] font-bold text-ink-soft/60">{h}</span>
                      </div>
                    ))}
                    {placed.map((p) => {
                      const m = memberById.get(p.memberId);
                      if (!m) return null;
                      return (
                        <div
                          key={p.memberId}
                          className="absolute top-1/2 flex h-6 -translate-y-1/2 items-center overflow-hidden rounded-[5px] px-1"
                          style={{
                            left: `${((p.start - OPEN) / (CLOSE - OPEN)) * 100}%`,
                            width: `${(p.duration / (CLOSE - OPEN)) * 100}%`,
                            backgroundColor: m.color,
                          }}
                          title={`${m.name} ${formatTime(p.start)}–${formatTime(p.start + p.duration)}`}
                        >
                          <span className="truncate text-[9px] font-black text-white">{m.name}</span>
                        </div>
                      );
                    })}
                  </div>
                  <ul className="mt-3 space-y-1">
                    {placed.map((p) => {
                      const m = memberById.get(p.memberId);
                      if (!m) return null;
                      const prevEnd = placed
                        .filter((x) => x.memberId !== p.memberId)
                        .map((x) => x.start + x.duration)
                        .find((end) => end === p.start);
                      return (
                        <li key={p.memberId} className="flex items-center gap-2 text-[12.5px] font-bold text-ink">
                          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: m.color }} />
                          <span className="tabular-nums">
                            {formatTime(p.start)}–{formatTime(p.start + p.duration)}
                          </span>
                          <span>{m.name}</span>
                          <span
                            className={`rounded-full border px-1.5 py-0.5 text-[10px] font-black ${STATUS_META[m.status].badge}`}
                          >
                            {STATUS_META[m.status].label} {p.duration}분
                          </span>
                          {prevEnd != null && (
                            <span className="rounded-full bg-[#E9F8EF] px-1.5 py-0.5 text-[10px] font-black text-[#167349]">
                              백투백
                            </span>
                          )}
                          {p.start % 60 !== 0 && (
                            <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-black text-amber-800">
                              {p.start % 60}분 시작
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </>
              ) : (
                <div className="mt-3 rounded-[8px] border border-dashed border-border bg-white p-5 text-center text-[12px] text-ink-soft">
                  아직 배분할 수요가 없어요. 오른쪽에서 학생이 시간을 고르면 여기 나타납니다.
                </div>
              )}

              {unplaced.length > 0 && (
                <p className="mt-2 flex items-center gap-1.5 text-[12px] font-bold text-[#B91C1C]">
                  <TriangleAlert className="h-4 w-4" />
                  {unplaced.map((id) => memberById.get(id)?.name).join(", ")} — 선택한 시간 안에서 자리를 만들 수
                  없어요. 가능 시간을 늘려달라고 요청해보세요.
                </p>
              )}
            </div>
          </section>

          {/* ---------------- 학생 화면 ---------------- */}
          <section className="bg-[#FBFCFF] p-4 lg:p-5">
            <PanelHeader
              icon={<UserRound className="h-5 w-5" />}
              eyebrow="Student"
              title="학생 화면 — 유저를 골라 시간을 선택"
              desc="시간대 버튼을 누르면 그 시간 통째로 선택되고, 안의 10분 칸으로 세밀하게 조정할 수 있어요. 선택 즉시 왼쪽에 반영됩니다."
            />

            {/* 유저 스위처 */}
            <div className="mt-5 flex flex-wrap gap-2">
              {members.map((member) => {
                const isActive = member.id === active.id;
                const count = avail[member.id]?.size ?? 0;
                return (
                  <button
                    key={member.id}
                    onClick={() => setActiveId(member.id)}
                    className={`flex items-center gap-2 rounded-[8px] border px-3 py-2 text-left transition ${
                      isActive ? "border-ink bg-white shadow-pop" : "border-border bg-white hover:border-border-strong"
                    }`}
                  >
                    <span
                      className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[12px] font-black text-white"
                      style={{ backgroundColor: member.color }}
                    >
                      {member.name[0]}
                    </span>
                    <span>
                      <span className="flex items-center gap-1 text-[13px] font-black text-ink">
                        {member.name}
                        <span
                          className={`rounded-full border px-1.5 py-0.5 text-[9px] font-black ${STATUS_META[member.status].badge}`}
                        >
                          {STATUS_META[member.status].label}
                        </span>
                      </span>
                      <span className="block text-[10.5px] font-bold text-ink-soft">
                        {count ? `${count * 10}분어치 선택` : "미선택"}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            {/* 안내 */}
            <div className="mt-4 flex items-center gap-2 rounded-[8px] border border-border bg-white px-3 py-2.5 text-[12px] font-bold text-ink-soft">
              <Hand className="h-4 w-4 shrink-0 text-primary" />
              <span>
                <span className="font-black text-ink">{active.name}</span> ·{" "}
                {STATUS_META[active.status].label} 학생이라{" "}
                <span className="font-black text-ink">{STATUS_META[active.status].duration}분 수업</span>이 배정돼요.
                시간대를 누르면 통째로, 10분 칸으로 세밀하게.
              </span>
            </div>

            {/* 타임테이블 */}
            <div className="mt-3 rounded-[8px] border border-border bg-white p-4">
              <div className="space-y-1.5">
                {HOURS.map((hour) => {
                  const cells = SEGMENTS.map((s) => hour * 60 + s);
                  const onCount = cells.filter((c) => activeCells.has(c)).length;
                  const allOn = onCount === 6;
                  return (
                    <div key={hour} className="flex items-center gap-1.5">
                      <button
                        onClick={() => toggleHour(hour)}
                        className={`h-10 w-[76px] shrink-0 rounded-[8px] border text-[13px] font-black tabular-nums transition ${
                          allOn
                            ? "border-primary bg-primary text-white"
                            : onCount > 0
                              ? "border-primary/50 bg-primary/10 text-primary"
                              : "border-border bg-white text-ink hover:border-ink"
                        }`}
                      >
                        {String(hour).padStart(2, "0")}:00
                      </button>
                      <div className="grid flex-1 grid-cols-6 gap-1">
                        {cells.map((cell) => {
                          const on = activeCells.has(cell);
                          return (
                            <button
                              key={cell}
                              onClick={() => toggleCell(cell)}
                              className={`h-10 rounded-[6px] border text-[10.5px] font-black tabular-nums transition ${
                                on
                                  ? "border-primary bg-primary/15 text-primary"
                                  : "border-border/70 bg-[#FAFBFE] text-ink-soft/60 hover:border-border-strong"
                              }`}
                              title={`${formatTime(cell)}부터 10분`}
                            >
                              {String(cell % 60).padStart(2, "0")}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 내 배정 결과 */}
            <div className="mt-4 rounded-[8px] border border-border bg-ink p-4 text-white">
              <div className="flex items-start gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[8px] bg-white/10">
                  {myPlacement ? <CalendarClock className="h-5 w-5" /> : <Sparkles className="h-5 w-5" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[14px] font-black">{active.name}의 배정 결과</p>
                  {myPlacement ? (
                    <p className="mt-1 text-[12.5px] leading-relaxed text-white/80">
                      <Check className="mr-1 inline h-3.5 w-3.5 text-[#7CD8A2]" />
                      {formatTime(myPlacement.start)}–{formatTime(myPlacement.start + myPlacement.duration)} ·{" "}
                      {STATUS_META[active.status].label} {myPlacement.duration}분 수업
                      {myPlacement.start % 60 !== 0 && (
                        <> · 정시가 아닌 {myPlacement.start % 60}분에 시작해 빈틈없이 배치됐어요.</>
                      )}
                    </p>
                  ) : activeCells.size > 0 ? (
                    <p className="mt-1 text-[12.5px] text-white/80">
                      선택한 시간 안에서 {STATUS_META[active.status].duration}분짜리 자리를 만들지 못했어요. 가능
                      시간을 조금 더 열어보세요.
                    </p>
                  ) : (
                    <p className="mt-1 text-[12.5px] text-white/80">
                      위에서 가능 시간을 선택하면 상태값에 맞는 수업이 자동으로 배정돼요.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </section>
        </section>
      </div>
    </main>
  );
}

function PanelHeader({
  desc,
  eyebrow,
  icon,
  title,
}: {
  desc: string;
  eyebrow: string;
  icon: ReactNode;
  title: string;
}) {
  return (
    <div className="flex items-start gap-3">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[8px] bg-primary/10 text-primary">{icon}</span>
      <div>
        <p className="text-[11px] font-black uppercase tracking-[0.16em] text-primary">{eyebrow}</p>
        <h2 className="mt-1 text-[21px] font-black leading-tight text-ink">{title}</h2>
        <p className="mt-1 max-w-2xl text-[12px] leading-relaxed text-ink-soft">{desc}</p>
      </div>
    </div>
  );
}

function Metric({ label, value, tone }: { label: string; value: string; tone?: "good" | "bad" }) {
  return (
    <div
      className={`rounded-[8px] border px-3 py-2 ${
        tone === "bad"
          ? "border-[#FCA5A5] bg-[#FEF2F2]"
          : tone === "good"
            ? "border-[#BFE8CE] bg-[#F0FBF4]"
            : "border-border bg-[#FAFBFE]"
      }`}
    >
      <p className="text-[10px] font-black uppercase tracking-wider text-ink-soft">{label}</p>
      <p className={`mt-0.5 text-[15px] font-black ${tone === "bad" ? "text-[#B91C1C]" : "text-ink"}`}>{value}</p>
    </div>
  );
}

function formatTime(minutes: number) {
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}
