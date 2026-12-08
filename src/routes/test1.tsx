import { createFileRoute } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useMemo, useState } from "react";
import {
  AlarmClockCheck,
  ArrowLeftRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Link2,
  Lock,
  Magnet,
  Plus,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  TriangleAlert,
  UserRound,
  Users,
} from "lucide-react";

export const Route = createFileRoute("/test1")({
  head: () => ({
    meta: [{ title: "확정 단계 분단위 조정 테스트 | PickGymPT" }],
  }),
  component: Test1Page,
});

// ---------------------------------------------------------------------------
// 설계 요지 (fable5 안):
//  - 학생 쪽 선호시간 수집은 지금처럼 "시간(hour) 단위 그리드" 그대로 둔다.
//  - 분(10분) 단위 정보는 트레이너가 확정하는 순간에만 등장한다 → pt_sessions에만 저장.
//  - 겹침 방지는 DB exclusion constraint가 최종 보증 (여기서는 클라이언트로 시뮬레이션).
// ---------------------------------------------------------------------------

const OPEN = 9 * 60; // 09:00
const CLOSE = 18 * 60; // 18:00
const HOURS = Array.from({ length: (CLOSE - OPEN) / 60 }, (_, i) => OPEN / 60 + i); // 9..17

type SessionType = "regular" | "trial";

type DemoStudent = {
  id: string;
  name: string;
  color: string;
  prefs: number[]; // 선호 "시간대"(hour) — 학생은 이 해상도까지만 고른다
};

type Assignment = {
  id: string;
  studentId: string;
  name: string;
  color: string;
  sourceHour: number | null; // 어떤 선호 슬롯에서 배정됐는지 (체험 수업은 null)
  start: number; // 분 단위 실제 시작 — 확정 단계에서만 존재하는 정밀도
  duration: number;
  type: SessionType;
};

const SEED_STUDENTS: DemoStudent[] = [
  { id: "harin", name: "김하린", color: "#E23A8A", prefs: [10, 11, 14] },
  { id: "doyun", name: "박도윤", color: "#2563EB", prefs: [10, 13, 14] },
  { id: "seoa", name: "이서아", color: "#16A34A", prefs: [15, 16] },
];

const ME = { id: "me", name: "최민준", color: "#F59E0B" };

const DURATION_OPTIONS = [20, 30, 50, 60];

function Test1Page() {
  // 학생(나) 화면 상태
  const [myPrefs, setMyPrefs] = useState<Set<number>>(new Set());
  const [mySubmitted, setMySubmitted] = useState(false);

  // 트레이너 화면 상태
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [confirmed, setConfirmed] = useState(false);
  const [defaultDuration, setDefaultDuration] = useState(50);
  const [trialCount, setTrialCount] = useState(0);

  const students: DemoStudent[] = useMemo(
    () =>
      mySubmitted
        ? [...SEED_STUDENTS, { ...ME, prefs: [...myPrefs].sort((a, b) => a - b) }]
        : SEED_STUDENTS,
    [myPrefs, mySubmitted],
  );

  const assignedStudentIds = useMemo(
    () => new Set(assignments.filter((a) => a.type === "regular").map((a) => a.studentId)),
    [assignments],
  );

  // 겹침 검사 — 실제 구현에서는 Postgres exclusion constraint(tstzrange &&)가 최종 보증
  const conflictIds = useMemo(() => {
    const ids = new Set<string>();
    for (let i = 0; i < assignments.length; i++) {
      for (let j = i + 1; j < assignments.length; j++) {
        const a = assignments[i];
        const b = assignments[j];
        if (a.start < b.start + b.duration && b.start < a.start + a.duration) {
          ids.add(a.id);
          ids.add(b.id);
        }
      }
    }
    return ids;
  }, [assignments]);

  const sorted = useMemo(() => [...assignments].sort((a, b) => a.start - b.start), [assignments]);
  const myAssignment = assignments.find((a) => a.studentId === ME.id) ?? null;

  const toggleAssign = (student: DemoStudent, hour: number) => {
    if (confirmed) return;
    const existing = assignments.find((a) => a.studentId === student.id && a.type === "regular");
    if (existing) {
      // 같은 슬롯 클릭 → 배정 해제, 다른 슬롯 클릭 → 그 슬롯으로 이동
      if (existing.sourceHour === hour) {
        setAssignments((prev) => prev.filter((a) => a.id !== existing.id));
      } else {
        setAssignments((prev) =>
          prev.map((a) => (a.id === existing.id ? { ...a, sourceHour: hour, start: hour * 60 } : a)),
        );
      }
      return;
    }
    setAssignments((prev) => [
      ...prev,
      {
        id: `as-${student.id}-${Date.now()}`,
        studentId: student.id,
        name: student.name,
        color: student.color,
        sourceHour: hour,
        start: hour * 60, // 배정 시점엔 정시로 시작 — 이후 10분 스테퍼로 조정
        duration: defaultDuration,
        type: "regular",
      },
    ]);
  };

  const autoAssign = () => {
    if (confirmed) return;
    setAssignments((prev) => {
      const next = prev.filter((a) => a.type === "trial");
      const overlaps = (start: number, duration: number) =>
        next.some((a) => start < a.start + a.duration && a.start < start + duration);
      // 선택지가 적은 학생부터 — 기존 매칭 알고리즘과 같은 휴리스틱
      const ordered = [...students].sort((a, b) => a.prefs.length - b.prefs.length);
      for (const student of ordered) {
        for (const hour of student.prefs) {
          if (!overlaps(hour * 60, defaultDuration)) {
            next.push({
              id: `as-${student.id}-${Date.now()}-${hour}`,
              studentId: student.id,
              name: student.name,
              color: student.color,
              sourceHour: hour,
              start: hour * 60,
              duration: defaultDuration,
              type: "regular",
            });
            break;
          }
        }
      }
      return next;
    });
  };

  const addTrial = () => {
    if (confirmed) return;
    // 빈 구간을 10분 단위로 스캔해서 첫 20분 자리에 자동 배치 (이후 스테퍼로 이동 가능)
    const duration = 20;
    for (let start = OPEN; start + duration <= CLOSE; start += 10) {
      const overlap = assignments.some((a) => start < a.start + a.duration && a.start < start + duration);
      if (!overlap) {
        const n = trialCount + 1;
        setTrialCount(n);
        setAssignments((prev) => [
          ...prev,
          {
            id: `trial-${Date.now()}`,
            studentId: `trial-${n}`,
            name: `체험 신규회원 ${n}`,
            color: "#8B5CF6",
            sourceHour: null,
            start,
            duration,
            type: "trial",
          },
        ]);
        return;
      }
    }
  };

  const nudge = (id: string, delta: number) => {
    if (confirmed) return;
    setAssignments((prev) =>
      prev.map((a) => {
        if (a.id !== id) return a;
        const start = Math.min(Math.max(a.start + delta, OPEN), CLOSE - a.duration);
        return { ...a, start };
      }),
    );
  };

  const snapToPrev = (id: string) => {
    if (confirmed) return;
    setAssignments((prev) => {
      const target = prev.find((a) => a.id === id);
      if (!target) return prev;
      // 현재 시작 이전에 끝나는 수업 중 가장 늦게 끝나는 것 뒤에 딱 붙인다 → 백투백
      const prevEnd = prev
        .filter((a) => a.id !== id)
        .map((a) => a.start + a.duration)
        .filter((end) => end <= target.start)
        .sort((a, b) => b - a)[0];
      if (prevEnd == null) return prev;
      return prev.map((a) => (a.id === id ? { ...a, start: prevEnd } : a));
    });
  };

  const setDuration = (id: string, duration: number) => {
    if (confirmed) return;
    setAssignments((prev) =>
      prev.map((a) => (a.id === id ? { ...a, duration, start: Math.min(a.start, CLOSE - duration) } : a)),
    );
  };

  const removeAssignment = (id: string) => {
    if (confirmed) return;
    setAssignments((prev) => prev.filter((a) => a.id !== id));
  };

  const resetAll = () => {
    setAssignments([]);
    setConfirmed(false);
    setMyPrefs(new Set());
    setMySubmitted(false);
    setTrialCount(0);
  };

  return (
    <main className="min-h-screen bg-[#F6F7FB] text-ink">
      <div className="mx-auto flex min-h-screen max-w-[1680px] flex-col">
        <header className="flex flex-col gap-4 border-b border-border bg-white px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-[12px] font-black uppercase tracking-[0.18em] text-primary">Scheduling Lab · 안 B</p>
            <h1 className="mt-1 text-[24px] font-black leading-tight text-ink sm:text-[30px]">
              학생은 시간 단위 그대로, 분 단위는 확정 순간에만
            </h1>
            <p className="mt-1 max-w-3xl text-[12.5px] leading-relaxed text-ink-soft">
              선호시간 그리드(시간 단위)는 조율용 언어로 유지하고, 10분 단위 시작·50분 백투백·20분 체험은{" "}
              <span className="font-bold text-ink">트레이너 확정 단계와 pt_sessions에만</span> 존재하게 하는
              설계입니다. 오른쪽에서 선호시간을 제출하고, 왼쪽에서 배정→미세조정→확정을 해보세요.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2 text-[12px] font-bold text-ink-soft">
            <Metric label="배정" value={`${assignments.length}건`} />
            <Metric
              label="겹침"
              value={conflictIds.size > 0 ? `${conflictIds.size / 1}건 충돌` : "없음"}
              tone={conflictIds.size > 0 ? "bad" : "good"}
            />
            <Metric label="상태" value={confirmed ? "확정됨" : "조정 중"} tone={confirmed ? "good" : undefined} />
          </div>
        </header>

        <section className="grid flex-1 lg:grid-cols-2">
          {/* ---------------- 트레이너 화면 ---------------- */}
          <section className="border-b border-border bg-white p-4 lg:border-b-0 lg:border-r lg:p-5">
            <PanelHeader
              icon={<Users className="h-5 w-5" />}
              eyebrow="Trainer"
              title="트레이너 확정 화면"
              desc="① 히트맵에서 학생을 눌러 배정하고 ② 10분 스테퍼·붙이기로 실제 시간을 다듬은 뒤 ③ 확정합니다. 겹치면 확정이 막힙니다(DB 제약 시뮬레이션)."
            />

            {/* ① 선호시간 히트맵 */}
            <div className="mt-5 rounded-[8px] border border-border bg-[#FAFBFE] p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[13px] font-black text-ink">① 학생 선호시간 (시간 단위 그대로)</p>
                  <p className="mt-1 text-[12px] text-ink-soft">
                    학생 칩을 누르면 그 시간대 정시로 배정돼요. 배정된 학생을 다시 누르면 해제됩니다.
                  </p>
                </div>
                <button
                  onClick={autoAssign}
                  disabled={confirmed}
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[8px] bg-ink px-3 text-[12px] font-black text-white disabled:opacity-40"
                >
                  <Sparkles className="h-4 w-4" /> 자동 배정
                </button>
              </div>

              <div className="mt-3 space-y-1.5">
                {HOURS.map((hour) => {
                  const wanting = students.filter((s) => s.prefs.includes(hour));
                  return (
                    <div key={hour} className="flex items-center gap-2">
                      <span className="w-12 shrink-0 text-right text-[12px] font-black tabular-nums text-ink-soft">
                        {String(hour).padStart(2, "0")}:00
                      </span>
                      <div
                        className={`flex min-h-[34px] flex-1 flex-wrap items-center gap-1.5 rounded-[8px] px-2 py-1 ${
                          wanting.length ? "bg-primary/[0.06]" : "bg-white ring-1 ring-border/60"
                        }`}
                      >
                        {wanting.map((s) => {
                          const assignment = assignments.find(
                            (a) => a.studentId === s.id && a.type === "regular",
                          );
                          const assignedHere = assignment?.sourceHour === hour;
                          const assignedElsewhere = !!assignment && !assignedHere;
                          return (
                            <button
                              key={s.id}
                              onClick={() => toggleAssign(s, hour)}
                              disabled={confirmed}
                              className={`inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-[11px] font-extrabold transition disabled:cursor-not-allowed ${
                                assignedHere
                                  ? "border-transparent text-white"
                                  : assignedElsewhere
                                    ? "border-border bg-white text-ink-soft/50 line-through"
                                    : "border-border bg-white text-ink hover:border-ink"
                              }`}
                              style={assignedHere ? { backgroundColor: s.color } : undefined}
                            >
                              {assignedHere && <Check className="h-3 w-3" />}
                              {s.name}
                            </button>
                          );
                        })}
                        {!wanting.length && <span className="text-[11px] text-ink-soft/50">—</span>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* ② 배정 목록 + 분 단위 미세 조정 */}
            <div className="mt-4 rounded-[8px] border border-border bg-[#FAFBFE] p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[13px] font-black text-ink">② 실제 시간 다듬기 (여기서만 분 단위)</p>
                  <p className="mt-1 text-[12px] text-ink-soft">
                    ◀▶ 10분 이동 · <Magnet className="inline h-3 w-3" /> 앞 수업에 바로 붙이기(백투백) · 길이 변경
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <label className="flex items-center gap-1.5 text-[11px] font-bold text-ink-soft">
                    기본 길이
                    <select
                      value={defaultDuration}
                      onChange={(e) => setDefaultDuration(Number(e.target.value))}
                      className="h-8 rounded-[8px] border border-border bg-white px-1.5 text-[12px] font-black text-ink"
                    >
                      {[50, 60].map((d) => (
                        <option key={d} value={d}>
                          {d}분
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    onClick={addTrial}
                    disabled={confirmed}
                    className="inline-flex h-8 items-center gap-1 rounded-[8px] border border-[#C4B5FD] bg-[#F5F3FF] px-2.5 text-[11.5px] font-black text-[#6D28D9] disabled:opacity-40"
                  >
                    <Plus className="h-3.5 w-3.5" /> 체험 20분
                  </button>
                </div>
              </div>

              <div className="mt-3 space-y-2">
                {sorted.map((a) => {
                  const conflicted = conflictIds.has(a.id);
                  const prevEnd = sorted
                    .filter((x) => x.id !== a.id)
                    .map((x) => x.start + x.duration)
                    .filter((end) => end <= a.start)
                    .sort((x, y) => y - x)[0];
                  const backToBack = prevEnd != null && prevEnd === a.start;
                  return (
                    <div
                      key={a.id}
                      className={`rounded-[8px] border p-2.5 ${
                        conflicted ? "border-[#F87171] bg-[#FEF2F2]" : "border-border bg-white"
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className="inline-flex h-6 items-center gap-1 rounded-full px-2 text-[11px] font-extrabold text-white"
                          style={{ backgroundColor: a.color }}
                        >
                          {a.name}
                        </span>
                        {a.type === "trial" ? (
                          <span className="rounded-full border border-[#C4B5FD] bg-[#F5F3FF] px-1.5 py-0.5 text-[10px] font-black text-[#6D28D9]">
                            체험
                          </span>
                        ) : a.sourceHour != null && a.start !== a.sourceHour * 60 ? (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-black text-amber-800">
                            <ArrowLeftRight className="h-2.5 w-2.5" />
                            선호 {String(a.sourceHour).padStart(2, "0")}시에서 조정됨
                          </span>
                        ) : null}
                        {backToBack && (
                          <span className="rounded-full bg-[#E9F8EF] px-1.5 py-0.5 text-[10px] font-black text-[#167349]">
                            백투백
                          </span>
                        )}
                        {conflicted && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-[#FEE2E2] px-1.5 py-0.5 text-[10px] font-black text-[#B91C1C]">
                            <TriangleAlert className="h-2.5 w-2.5" /> 겹침
                          </span>
                        )}

                        <div className="ml-auto flex items-center gap-1">
                          <button
                            onClick={() => nudge(a.id, -10)}
                            disabled={confirmed}
                            className="grid h-7 w-7 place-items-center rounded-[6px] border border-border text-ink-soft hover:bg-muted disabled:opacity-40"
                            title="10분 앞으로"
                          >
                            <ChevronLeft className="h-4 w-4" />
                          </button>
                          <span className="w-[104px] text-center text-[13px] font-black tabular-nums text-ink">
                            {formatTime(a.start)}–{formatTime(a.start + a.duration)}
                          </span>
                          <button
                            onClick={() => nudge(a.id, 10)}
                            disabled={confirmed}
                            className="grid h-7 w-7 place-items-center rounded-[6px] border border-border text-ink-soft hover:bg-muted disabled:opacity-40"
                            title="10분 뒤로"
                          >
                            <ChevronRight className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => snapToPrev(a.id)}
                            disabled={confirmed || prevEnd == null || backToBack}
                            className="grid h-7 w-7 place-items-center rounded-[6px] border border-border text-ink-soft hover:bg-muted disabled:opacity-30"
                            title="앞 수업에 붙이기"
                          >
                            <Magnet className="h-4 w-4" />
                          </button>
                          <select
                            value={a.duration}
                            onChange={(e) => setDuration(a.id, Number(e.target.value))}
                            disabled={confirmed}
                            className="h-7 rounded-[6px] border border-border bg-white px-1 text-[11.5px] font-black text-ink disabled:opacity-40"
                          >
                            {DURATION_OPTIONS.map((d) => (
                              <option key={d} value={d}>
                                {d}분
                              </option>
                            ))}
                          </select>
                          <button
                            onClick={() => removeAssignment(a.id)}
                            disabled={confirmed}
                            className="grid h-7 w-7 place-items-center rounded-[6px] border border-border text-ink-soft hover:bg-[#FEF2F2] hover:text-[#B91C1C] disabled:opacity-40"
                            title="삭제"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
                {!sorted.length && (
                  <div className="rounded-[8px] border border-dashed border-border bg-white p-5 text-center text-[12px] text-ink-soft">
                    위 히트맵에서 학생을 눌러 배정을 시작하세요.
                  </div>
                )}
              </div>

              {/* 타임라인 */}
              {sorted.length > 0 && (
                <div className="mt-4">
                  <div className="relative h-12 overflow-hidden rounded-[8px] bg-white ring-1 ring-border">
                    {HOURS.map((h) => (
                      <div
                        key={h}
                        className="absolute top-0 h-full border-l border-border/50"
                        style={{ left: `${((h * 60 - OPEN) / (CLOSE - OPEN)) * 100}%` }}
                      >
                        <span className="absolute left-0.5 top-0.5 text-[9px] font-bold text-ink-soft/60">{h}</span>
                      </div>
                    ))}
                    {sorted.map((a) => (
                      <div
                        key={a.id}
                        className={`absolute top-1/2 flex h-6 -translate-y-1/2 items-center overflow-hidden rounded-[5px] px-1 ${
                          conflictIds.has(a.id) ? "ring-2 ring-[#EF4444]" : ""
                        }`}
                        style={{
                          left: `${((a.start - OPEN) / (CLOSE - OPEN)) * 100}%`,
                          width: `${(a.duration / (CLOSE - OPEN)) * 100}%`,
                          backgroundColor: a.color,
                        }}
                        title={`${a.name} ${formatTime(a.start)}–${formatTime(a.start + a.duration)}`}
                      >
                        <span className="truncate text-[9px] font-black text-white">{a.name}</span>
                      </div>
                    ))}
                  </div>
                  <p className="mt-1.5 text-[11px] text-ink-soft">
                    09:00–18:00 타임라인 · 붙어 있는 블록이 백투백, 빨간 테두리가 겹침이에요.
                  </p>
                </div>
              )}
            </div>

            {/* ③ 확정 */}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {confirmed ? (
                <button
                  onClick={() => setConfirmed(false)}
                  className="inline-flex h-11 items-center gap-2 rounded-[8px] border border-border-strong bg-white px-4 text-[13px] font-black text-ink"
                >
                  <Lock className="h-4 w-4" /> 확정 해제하고 다시 조정
                </button>
              ) : (
                <button
                  onClick={() => setConfirmed(true)}
                  disabled={!assignments.length || conflictIds.size > 0}
                  className="inline-flex h-11 items-center gap-2 rounded-[8px] bg-primary px-5 text-[13px] font-black text-white shadow-pop disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ShieldCheck className="h-4 w-4" />③ 이대로 확정 (분 단위가 pt_sessions에 저장)
                </button>
              )}
              <button
                onClick={resetAll}
                className="grid h-11 w-11 place-items-center rounded-[8px] border border-border text-ink-soft hover:bg-muted"
                title="전체 초기화"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
              {conflictIds.size > 0 && (
                <p className="flex items-center gap-1.5 text-[12px] font-bold text-[#B91C1C]">
                  <TriangleAlert className="h-4 w-4" />
                  겹치는 수업이 있어 확정할 수 없어요 — 실제로는 DB exclusion constraint가 거부합니다.
                </p>
              )}
            </div>
          </section>

          {/* ---------------- 학생 화면 ---------------- */}
          <section className="bg-[#FBFCFF] p-4 lg:p-5">
            <PanelHeader
              icon={<UserRound className="h-5 w-5" />}
              eyebrow="Student"
              title="학생 화면 — 바뀌는 것이 없음"
              desc="학생(최민준)은 지금과 똑같이 시간 단위로만 선호시간을 고릅니다. 10분 단위·수업 길이는 학생이 신경 쓸 필요가 없고, 확정 알림에서 정확한 시간만 받아봅니다."
            />

            {/* 선호시간 제출 */}
            <div className="mt-5 rounded-[8px] border border-border bg-white p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[13px] font-black text-ink">가능한 시간대 선택 (기존 UX 그대로)</p>
                  <p className="mt-1 text-[12px] text-ink-soft">"저녁 7시쯤 가능" 수준의 대략적인 표현이면 충분해요.</p>
                </div>
                {mySubmitted && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#E9F8EF] px-2.5 py-1 text-[11px] font-black text-[#167349]">
                    <Check className="h-3 w-3" /> 제출됨
                  </span>
                )}
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2">
                {HOURS.map((hour) => {
                  const picked = myPrefs.has(hour);
                  return (
                    <button
                      key={hour}
                      onClick={() => {
                        if (mySubmitted) return;
                        setMyPrefs((prev) => {
                          const next = new Set(prev);
                          if (next.has(hour)) next.delete(hour);
                          else next.add(hour);
                          return next;
                        });
                      }}
                      disabled={mySubmitted}
                      className={`h-12 rounded-[8px] border text-[14px] font-black tabular-nums transition disabled:cursor-not-allowed ${
                        picked
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border bg-white text-ink hover:border-ink disabled:opacity-50"
                      }`}
                    >
                      {String(hour).padStart(2, "0")}:00
                    </button>
                  );
                })}
              </div>

              {mySubmitted ? (
                <button
                  onClick={() => {
                    setMySubmitted(false);
                    setAssignments((prev) => prev.filter((a) => a.studentId !== ME.id));
                    setConfirmed(false);
                  }}
                  className="mt-3 inline-flex h-10 w-full items-center justify-center gap-2 rounded-[8px] border border-border-strong bg-white text-[13px] font-black text-ink"
                >
                  선호시간 수정하기
                </button>
              ) : (
                <button
                  onClick={() => myPrefs.size > 0 && setMySubmitted(true)}
                  disabled={!myPrefs.size}
                  className="mt-3 inline-flex h-10 w-full items-center justify-center gap-2 rounded-[8px] bg-ink text-[13px] font-black text-white disabled:opacity-40"
                >
                  <Send className="h-4 w-4" />
                  선호시간 제출 → 트레이너 히트맵에 반영
                </button>
              )}
            </div>

            {/* 확정 알림 */}
            <div className="mt-4 rounded-[8px] border border-border bg-white p-4">
              <p className="text-[13px] font-black text-ink">수업 확정 알림</p>
              {confirmed && myAssignment ? (
                <div className="mt-3 rounded-[8px] bg-ink p-4 text-white">
                  <div className="flex items-start gap-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[8px] bg-white/10">
                      <AlarmClockCheck className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] font-black">
                        수요일 {formatTime(myAssignment.start)}–{formatTime(myAssignment.start + myAssignment.duration)}{" "}
                        확정
                      </p>
                      <p className="mt-1 text-[12px] leading-relaxed text-white/75">
                        {myAssignment.duration}분 수업
                        {myAssignment.sourceHour != null && myAssignment.start !== myAssignment.sourceHour * 60 ? (
                          <>
                            {" "}
                            · 선호하신 {String(myAssignment.sourceHour).padStart(2, "0")}시 근처에서 시작 시간이{" "}
                            {formatTime(myAssignment.start)}로 조정됐어요.
                          </>
                        ) : (
                          " · 선호하신 시간대 그대로예요."
                        )}
                      </p>
                    </div>
                  </div>
                </div>
              ) : confirmed && mySubmitted ? (
                <div className="mt-3 rounded-[8px] border border-dashed border-border bg-muted/40 p-5 text-center">
                  <p className="text-[13px] font-black text-ink">이번 주는 배정되지 않았어요.</p>
                  <p className="mt-1 text-[12px] text-ink-soft">트레이너 화면에서 최민준을 배정한 뒤 확정해보세요.</p>
                </div>
              ) : (
                <div className="mt-3 rounded-[8px] border border-dashed border-border bg-muted/40 p-5 text-center">
                  <p className="text-[13px] font-black text-ink">아직 확정 전이에요.</p>
                  <p className="mt-1 text-[12px] text-ink-soft">
                    {mySubmitted
                      ? "트레이너가 시간을 확정하면 정확한 시작 시간(분 단위)이 여기로 와요."
                      : "먼저 위에서 선호시간을 제출해보세요."}
                  </p>
                </div>
              )}
            </div>

            {/* 체험 수업 링크 (2단계 예고) */}
            <div className="mt-4 rounded-[8px] border border-dashed border-[#C4B5FD] bg-[#F5F3FF]/60 p-4">
              <p className="flex items-center gap-1.5 text-[13px] font-black text-[#6D28D9]">
                <Link2 className="h-4 w-4" /> 신규 회원 체험 예약 링크 (다음 단계)
              </p>
              <p className="mt-1 text-[12px] leading-relaxed text-ink-soft">
                아직 회원이 아닌 사람은 선호시간 플로우를 탈 필요가 없어요. 1단계에서는 트레이너가 왼쪽의 "체험
                20분" 버튼으로 직접 등록하고, 2단계에서 트레이너가 열어둔 체험 슬롯만 보여주는 공유 링크(Calendly
                식)를 붙입니다.
              </p>
            </div>

            {/* 설계 요점 */}
            <div className="mt-4 rounded-[8px] border border-border bg-ink p-4 text-white">
              <p className="text-[13px] font-black">이 설계가 단순한 이유</p>
              <ul className="mt-2 space-y-1.5 text-[12px] leading-relaxed text-white/75">
                <li>
                  · <span className="font-bold text-white">그리드는 조율 언어</span> — 학생 선호 수집과 매칭은 지금의
                  시간 단위 구조(time_slots)를 전혀 건드리지 않아요.
                </li>
                <li>
                  · <span className="font-bold text-white">분 단위는 사실(fact)</span> — 확정된 수업(pt_sessions)에만
                  duration_minutes 하나를 더해 저장해요. scheduled_at은 이미 분 단위를 담을 수 있어요.
                </li>
                <li>
                  · <span className="font-bold text-white">겹침은 DB가 보증</span> — tstzrange exclusion constraint
                  하나로 클라이언트가 놓친 충돌까지 전부 거부돼요.
                </li>
              </ul>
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
