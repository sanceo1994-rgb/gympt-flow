import { createFileRoute } from "@tanstack/react-router";
import { loadMemberNotes } from "@/lib/member-notes";
import { saveOperatingHours } from "@/lib/operating-hours";
import { RosterMemberName } from "@/components/RosterMemberName";
import { loadRosterMemberNames } from "@/lib/roster-member-names";
import { AppShell } from "@/components/AppShell";
import React, { useEffect, useMemo, useState } from "react";
import {
  Send,
  Sparkles,
  Check,
  ChevronLeft,
  ChevronRight,
  Ban,
  Lock,
  Users,
  MailCheck,
  CalendarCheck,
  Pencil,
  MessageCircle,
  X,
  Activity,
  ChevronUp,
  ChevronDown,
  UserRoundSearch,
  Inbox,
  OctagonAlert,
  UserX,
  UserPlus,
  Clock3,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import {
  allocateSessions,
  cellKey,
  defaultSessionMinutes,
  formatClock,
  formatClockRange,
  formatHourPick,
  HOUR_CELLS,
  isOtMember,
  SESSION_LENGTH_OPTIONS,
  sessionCells,
  sessionsOverlap,
  START_STEP_MINUTES,
  type TimedSession,
} from "@/lib/maximize-schedule";
import { RecipientTable } from "@/components/RecipientTable";
import { pickDisplayName } from "@/lib/display-name";
import { trackEvent } from "@/lib/analytics";
import { OnboardingTour, type TourStep } from "@/components/OnboardingTour";

export const Route = createFileRoute("/schedule")({
  validateSearch: (search: Record<string, unknown>): { week?: number } => {
    const week = Number(search.week);
    return Number.isFinite(week) ? { week } : {};
  },
  head: () => ({
    meta: [
      { title: "트레이너 일정 조율 — 픽짐피티 PickGymPT" },
      {
        name: "description",
        content:
          "달력으로 학생 응답을 한눈에 확인하고, 안되는 시간만 닫으면 AI가 최적 시간표를 만들어드려요.",
      },
    ],
  }),
  component: Schedule,
});

const DAYS = ["월", "화", "수", "목", "금", "토", "일"];
const HOURS = Array.from({ length: 24 }, (_, i) => i);

const SCHEDULE_TOUR_STEPS: TourStep[] = [
  {
    targetId: "tour-floating-cta",
    badge: "STEP 1 · 시간 선택 요청",
    title: "여기서 학생들에게 요청을 보내요",
    description:
      "버튼 하나로 학생 전체(또는 일부)에게 이번 주 가능한 시간을 골라달라고 카카오톡으로 요청할 수 있어요.",
    icon: <Send className="h-5 w-5" />,
  },
  {
    targetId: "schedule-demand-grid",
    badge: "STEP 2 · 학생 선택 현황",
    title: "학생들이 고른 시간이 여기 모여요",
    description:
      "색이 진할수록 많이 선택된 시간이에요. 셀을 눌러 안 되는 시간을 미리 막아두면 그 시간엔 아무도 선택할 수 없어요.",
    icon: <Lock className="h-5 w-5" />,
  },
  {
    targetId: "tour-pending-card",
    badge: "STEP 3 · 미응답 회원",
    title: "응답 안 한 학생, 바로 재알림",
    description: "아직 응답하지 않은 학생을 한눈에 보고, 개별 또는 전체로 다시 알림을 보낼 수 있어요.",
    icon: <UserRoundSearch className="h-5 w-5" />,
  },
  {
    targetId: "tour-activity-card",
    badge: "STEP 4 · 최근 활동",
    title: "확정하고 카톡까지, 한 번에",
    description:
      "여기서 누가 언제 응답했는지 확인하고, 다 모이면 일정을 확정해 카카오톡 알림까지 바로 보낼 수 있어요.",
    icon: <Activity className="h-5 w-5" />,
  },
];

const PICKS: Record<string, string[]> = {
  "월-19": ["김지원", "한승호", "최유나", "이도현"],
  "월-20": ["김지원", "한승호", "박서윤", "최유나", "정수민"],
  "화-7": ["박서윤", "정수민"],
  "화-19": ["김지원", "한승호", "최유나"],
  "수-9": ["최유나", "정수민"],
  "수-19": ["김지원", "한승호", "최유나", "이도현", "박서윤"],
  "수-20": ["김지원", "한승호", "박서윤"],
  "목-7": ["박서윤"],
  "목-19": ["김지원", "이도현"],
  "금-19": ["김지원", "한승호", "최유나", "이도현", "박서윤"],
  "금-20": ["김지원", "한승호", "박서윤", "최유나"],
  "토-9": ["최유나", "정수민"],
  "토-11": ["정수민", "박서윤", "이도현"],
};

function heatLevel(n: number) {
  if (n <= 0) return 0;
  if (n === 1) return 1;
  if (n === 2) return 2;
  if (n === 3) return 3;
  return 4;
}

function getWeekLabel(offset: number) {
  const base = new Date();
  const mondayDistance = (base.getDay() + 6) % 7;
  base.setHours(0, 0, 0, 0);
  base.setDate(base.getDate() - mondayDistance + offset * 7);
  const end = new Date(base);
  end.setDate(end.getDate() + 6);
  const f = (d: Date) => `${d.getMonth() + 1}.${d.getDate()}`;
  return `${f(base)} – ${f(end)}`;
}

function getWeekDates(offset: number) {
  const monday = new Date();
  const mondayDistance = (monday.getDay() + 6) % 7;
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - mondayDistance + offset * 7);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(d.getDate() + i);
    return d;
  });
}

// Saturday (index 5) is blue, Sunday (index 6) is red, weekdays use the default ink color.
function dayHeaderColor(i: number, dark?: boolean) {
  if (i === 5) return dark ? "text-blue-300" : "text-blue-600";
  if (i === 6) return dark ? "text-red-300" : "text-red-600";
  return "";
}

function DayHeaderLabel({
  day,
  date,
  i,
  dark,
  className,
}: {
  day: string;
  date: Date;
  i: number;
  dark?: boolean;
  className?: string;
}) {
  return (
    <div className={`text-center leading-tight ${dayHeaderColor(i, dark)} ${className ?? ""}`}>
      <p className="font-extrabold">{day}</p>
      <p className="text-[9px] font-bold opacity-70 tabular-nums">
        {date.getMonth() + 1}/{date.getDate()}
      </p>
    </div>
  );
}

function formatMessageSentAt(value?: string | null) {
  if (!value) return null;
  return new Date(value).toLocaleString("ko-KR", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function StudentNameBadge({
  name,
  avatarUrl,
  compact = false,
  tone = "dark",
}: {
  name: string;
  avatarUrl?: string | null;
  compact?: boolean;
  tone?: "dark" | "light" | "heat";
}) {
  const colors =
    tone === "light"
      ? "border-black/10 bg-white/85 text-ink"
      : tone === "heat"
        ? "border-white/40 bg-black/15 text-white"
        : "border-primary/40 bg-primary/20 text-white";
  // Font size scales continuously with viewport width (via clamp) instead of
  // stepping at a couple of breakpoints, so the name never wraps to a second
  // line or gets ellipsized at in-between widths — it just keeps shrinking.
  const fontSize = compact ? "clamp(6.5px, 1.7vw, 12px)" : "clamp(8px, 2.1vw, 14px)";
  const padX = compact ? "clamp(2px, 0.5vw, 8px)" : "clamp(4px, 0.7vw, 10px)";
  const gap = compact ? "clamp(1px, 0.3vw, 4px)" : "clamp(2px, 0.4vw, 6px)";
  const avatarSizing = compact ? "h-3.5 w-3.5 sm:h-5 sm:w-5" : "h-5 w-5";

  return (
    <span
      className={`inline-flex min-w-0 max-w-full items-center whitespace-nowrap rounded-full border font-extrabold leading-tight ${colors}`}
      style={{ fontSize, paddingInline: padX, paddingBlock: "2px", gap }}
      title={name}
    >
      {avatarUrl ? (
        <img
          src={avatarUrl}
          alt=""
          className={`${avatarSizing} shrink-0 rounded-full object-cover`}
        />
      ) : (
        <span
          className={`${avatarSizing} grid shrink-0 place-items-center rounded-full ${tone === "light" ? "bg-primary/10 text-primary" : "bg-white/20 text-white"} text-[7px] font-black sm:text-[9px]`}
        >
          {name[0]}
        </span>
      )}
      {/* Full name, never ellipsized or wrapped — the font shrinks instead. */}
      <span className="min-w-0 whitespace-nowrap">{name}</span>
    </span>
  );
}

function OtChip() {
  return (
    <span className="ml-1 rounded-full border border-[#F4D56D] bg-[#FFF2C7] px-1.5 py-0.5 text-[9px] font-black text-[#8A5A00]">
      OT
    </span>
  );
}

const WEEK_LABELS = ["이번 주", "다음 주", "다다음 주", "3주 뒤", "4주 뒤"];

type Status = "응답완료" | "응답대기" | "불가" | "미가입" | "미발송";
type Student = {
  name: string;
  profileName?: string | null;
  avatarUrl?: string | null;
  status: Status;
  picks: string[];
  /** 학생이 가능하다고 고른 10분 칸 (cellKey). */
  cells: string[];
  lastPT: string;
  lastPTAt: number | null;
  remaining: number;
  total: number;
  joinedAt: string;
  joinedAtMs: number;
  isOt: boolean;
  studentUserId?: string | null;
  rosterId?: string;
  /** 명단에 적힌 이름. `name`은 동명이인이면 보이지 않는 구분 문자가 붙는다. */
  rosterName?: string;
  /** 트레이너만 보는 메모. 동명이인을 사진과 함께 구분하는 데 쓴다. */
  note?: string;
};

const AI_RESULT_INIT = [
  { day: "월", hour: "19:00", name: "김지원" },
  { day: "월", hour: "20:00", name: "한승호" },
  { day: "화", hour: "07:00", name: "박서윤" },
  { day: "수", hour: "09:00", name: "최유나" },
  { day: "수", hour: "19:00", name: "이도현" },
  { day: "금", hour: "20:00", name: "정수민" },
];

type ActivityItem =
  // 학생이 시간/불가 응답을 "제출"한 단위(같은 배치의 created_at)당 1건. 같은 학생이
  // 이전에 제출한 적이 있으면 isEdit=true로 "수정 제출"임을 구분해서 보여준다.
  | { kind: "pick"; who: string; count: number; isEdit: boolean; when: string }
  | { kind: "unavailable"; who: string; isEdit: boolean; when: string }
  // 트레이너가 전체/개별로 확정 알림을 보낸 시점.
  | { kind: "confirm"; count: number; when: string }
  // 트레이너가 가장 처음 이번 주 가능 시간 요청을 발송한 시점.
  | { kind: "request"; count: number; when: string }
  // 트레이너가 아직 미확정인 학생을 수동으로 처음 배정·확정한 경우.
  | { kind: "manual"; who: string; day: string; start: number; when: string }
  // 이미 확정돼 있던 학생을 다른 시간으로 옮긴 경우(확정된 일정 변경).
  | {
      kind: "reschedule";
      who: string;
      fromDay: string;
      fromStart: number;
      toDay: string;
      toStart: number;
      when: string;
    }
  // 트레이너가 확정된(아직 지나지 않은) 일정을 완전히 취소한 경우.
  | { kind: "cancel_confirmed"; who: string; day: string; start: number; when: string }
  // 실제 시작 시각이 지난 확정 PT — pt_sessions에서 파생, 메모 버튼 제공.
  | {
      kind: "completed";
      who: string;
      sessionNo: number;
      remaining: number;
      sessionId: string;
      note: string | null;
      when: string;
    }
  // 당일(시작 시각이 지난) PT를 회원 사정으로 취소 처리한 경우 — pt_sessions에서 파생.
  | { kind: "cancelled"; who: string; sessionNo: number; when: string };

const BODY_GROUPS: { name: string; items: string[] }[] = [
  {
    name: "가슴",
    items: [
      "벤치프레스",
      "인클라인 벤치",
      "디클라인 벤치",
      "체스트프레스",
      "딥스",
      "케이블 플라이",
      "펙덱 플라이",
      "덤벨 프레스",
      "인클라인 덤벨 프레스",
      "푸시업",
      "스미스 머신 벤치프레스",
      "로우 케이블 플라이",
    ],
  },
  {
    name: "등",
    items: [
      "데드리프트",
      "랫풀다운",
      "바벨로우",
      "시티드로우",
      "풀업",
      "친업",
      "원암 덤벨로우",
      "티바로우",
      "케이블로우",
      "백 익스텐션",
      "스트레이트암 풀다운",
      "슈러그 로우",
    ],
  },
  {
    name: "하체",
    items: [
      "스쿼트",
      "레그프레스",
      "런지",
      "레그익스텐션",
      "레그컬",
      "루마니안 데드리프트",
      "불가리안 스플릿 스쿼트",
      "힙 쓰러스트",
      "카프레이즈",
      "고블릿 스쿼트",
      "스미스 머신 스쿼트",
      "어덕션 머신",
    ],
  },
  {
    name: "어깨",
    items: [
      "오버헤드프레스",
      "사이드 레터럴",
      "프론트 레이즈",
      "리어 델트",
      "쉬러그",
      "아놀드 프레스",
      "케이블 레터럴 레이즈",
      "페이스풀",
      "업라이트로우",
      "머신 숄더프레스",
      "플레이트 프론트 레이즈",
    ],
  },
  {
    name: "이두",
    items: [
      "바벨컬",
      "덤벨컬",
      "해머컬",
      "프리처컬",
      "케이블컬",
      "컨센트레이션컬",
      "스파이더컬",
      "인클라인 덤벨컬",
      "이지바 컬",
      "21컬",
    ],
  },
  {
    name: "삼두",
    items: [
      "케이블 푸쉬다운",
      "라잉 익스텐션",
      "딥스",
      "오버헤드 익스텐션",
      "클로즈그립 벤치프레스",
      "킥백",
      "다이아몬드 푸시업",
      "로프 푸쉬다운",
      "원암 케이블 익스텐션",
      "벤치 딥스",
    ],
  },
  {
    name: "코어",
    items: [
      "플랭크",
      "행잉 레그레이즈",
      "케이블 크런치",
      "러시안 트위스트",
      "윗몸일으키기",
      "레그레이즈",
      "사이드 플랭크",
      "마운틴 클라이머",
      "데드버그",
      "AB 휠 롤아웃",
    ],
  },
];

function parsePick(s: string): { day: string; hour: number } | null {
  const m = s.match(/(\S+)\s+(\d{1,2})시/);
  if (!m) return null;
  return { day: m[1], hour: parseInt(m[2], 10) };
}

function parseSlotKey(key: string): { day: string; hour: number } | null {
  const index = key.lastIndexOf("-");
  if (index < 1) return null;
  const day = key.slice(0, index);
  const hour = Number(key.slice(index + 1));
  if (!Number.isFinite(hour)) return null;
  return { day, hour };
}

function sortPickLabels(picks: string[]) {
  return [...picks].sort((a, b) => {
    const pa = parsePick(a);
    const pb = parsePick(b);
    if (!pa || !pb) return a.localeCompare(b);
    const dayDiff = DAYS.indexOf(pa.day) - DAYS.indexOf(pb.day);
    return dayDiff || pa.hour - pb.hour;
  });
}

// start는 자정부터의 분.
type Assignment = TimedSession & { name: string; method: "auto" | "manual" };

function slotKeyOf(assignment: TimedSession) {
  return `${assignment.day}-${Math.floor(assignment.start / 60)}`;
}

/** Zero-width mark that keeps members with the same name apart in this screen. */
const SAME_NAME_MARK = "\u2063";

function MemberAvatar({ student, size = "h-9 w-9" }: { student: Student; size?: string }) {
  return student.avatarUrl ? (
    <img src={student.avatarUrl} alt="" className={`${size} shrink-0 rounded-full object-cover ring-1 ring-border`} />
  ) : (
    <div className={`${size} rounded-full bg-surface-muted grid place-items-center font-black text-[12px] text-ink shrink-0`}>
      {student.name[0]}
    </div>
  );
}

/**
 * One picked hour, e.g. "수 14시 (20–60분)": day and hour on top, the minute
 * range underneath, so a chip never cuts its text off.
 */
function PickChip({ label }: { label: string }) {
  const match = label.match(/^(\S+)\s+(\d{1,2})시(?:\s*\((.+)분\))?$/);
  const main = match ? `${match[1]} ${Number(match[2])}시` : label;
  const minutes = match?.[3];
  return (
    <span
      className="inline-flex flex-col items-center justify-center rounded-lg bg-[#F1F1F4] px-2 py-1 leading-none text-[#171A1F]"
      title={label}
    >
      <span className="whitespace-nowrap text-[11.5px] font-bold">{main}</span>
      {minutes && (
        <span className="mt-0.5 whitespace-nowrap text-[9.5px] font-semibold text-ink-soft">{minutes}분</span>
      )}
    </span>
  );
}

function MemberNote({ note }: { note?: string }) {
  if (!note) return null;
  return (
    <p className="mt-0.5 max-w-[180px] truncate text-[10.5px] font-semibold text-ink-soft" title={`메모 (나만 보기): ${note}`}>
      {note}
    </p>
  );
}

/** A confirmed time the trainer chose is not a time the member picked. */
function isStudentPick(selection: object) {
  return (selection as { student_picked?: boolean }).student_picked !== false;
}

function openCellsOf(slotKeys: string[], closedKeys: Set<string>) {
  return new Set(
    slotKeys.flatMap((key) => {
      const slot = parseSlotKey(key);
      if (!slot || closedKeys.has(key)) return [];
      return HOUR_CELLS.map((minute) => cellKey(slot.day, slot.hour * 60 + minute));
    }),
  );
}

// 확정된 수업은 그대로 두고, 응답한 나머지 학생만 빈 시간에 추천 배정한다. (PT 먼저, OT는 남은 시간)
function recommendAssignments(
  students: Student[],
  openCells: Set<string>,
  confirmed: Assignment[],
) {
  const confirmedNames = new Set(confirmed.map((a) => a.name));
  const responded = students.filter((student) => student.status === "응답완료");
  const { assignments, unassigned } = allocateSessions(
    responded
      .filter((student) => !confirmedNames.has(student.name))
      .map((student) => ({
        id: student.name,
        name: student.name,
        isOt: student.isOt,
        cells: student.cells,
      })),
    openCells,
    confirmed,
  );
  return {
    assignments: [
      ...assignments.map(
        (a): Assignment => ({
          name: a.studentName,
          day: a.day,
          start: a.start,
          minutes: a.minutes,
          method: "auto",
        }),
      ),
      ...confirmed,
    ].sort((a, b) => DAYS.indexOf(a.day) - DAYS.indexOf(b.day) || a.start - b.start),
    assignedResponders: [
      ...assignments.map((a) => a.studentName),
      ...responded.filter((student) => confirmedNames.has(student.name)).map((x) => x.name),
    ],
    unassigned: unassigned.map((student) => ({
      name: student.studentName,
      reason: student.reason,
    })),
  };
}

function Schedule() {
  const { week: initialWeek = 1 } = Route.useSearch();
  const { user, loading: authLoading } = useAuth();
  const [accessState, setAccessState] = useState<"checking" | "allowed" | "student" | "signed-out" | "error">("checking");
  const [trainerName, setTrainerName] = useState("");
  const [dbStudents, setDbStudents] = useState<Student[]>([]);
  const [sentRosterIds, setSentRosterIds] = useState<Set<string>>(new Set());
  const [dbPicks, setDbPicks] = useState<Record<string, string[]>>({});
  const [dbAiResult, setDbAiResult] = useState<string[]>([]);
  const [dbUnassigned, setDbUnassigned] = useState<Array<{ name: string; reason: string }>>([]);
  const [dbActivity, setDbActivity] = useState<ActivityItem[]>([]);
  const [slotIds, setSlotIds] = useState<Record<string, string>>({});
  const STUDENTS = dbStudents;
  const PICKS = dbPicks;
  const AI_RESULT_INIT = dbAiResult;
  const AI_UNASSIGNED = dbUnassigned;
  const ACTIVITY_LOG = dbActivity;
  const [weekOffset, setWeekOffset] = useState(initialWeek);
  const [closed, setClosed] = useState<Set<string>>(
    new Set([
      "일-7",
      "일-8",
      "일-9",
      "일-10",
      "일-11",
      "일-12",
      "일-13",
      "일-14",
      "일-15",
      "일-16",
      "일-17",
      "일-18",
      "일-19",
      "일-20",
      "일-21",
      "일-22",
    ]),
  );
  const [bookingStartHour, setBookingStartHour] = useState(6);
  const [bookingEndHour, setBookingEndHour] = useState(22);
  // trainer_profiles.id (weekly_schedules.trainer_id points here).
  const [scheduleTrainerId, setScheduleTrainerId] = useState<string | null>(null);
  const [hoursOpen, setHoursOpen] = useState(false);
  const [hoursDraft, setHoursDraft] = useState({ start: 6, end: 22 });
  const [hoursSaving, setHoursSaving] = useState(false);
  // Raised to load the week again after the operating hours changed.
  const [reloadKey, setReloadKey] = useState(0);
  const [defaultClosedSlots, setDefaultClosedSlots] = useState<Set<string>>(new Set());
  const isEffectivelyClosed = (dayIndex: number, hour: number, key: string) =>
    hour < bookingStartHour ||
    hour >= bookingEndHour ||
    defaultClosedSlots.has(`${dayIndex}-${hour}`) ||
    closed.has(key);
  const [editing, setEditing] = useState<Student | null>(null);
  const [activeName, setActiveName] = useState<string | null>(null);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [assignmentsExpanded, setAssignmentsExpanded] = useState(false);
  const [pendingMove, setPendingMove] = useState<TimedSession | null>(null);
  const [pendingCancel, setPendingCancel] = useState<string | null>(null);
  const [sendToast, setSendToast] = useState<string | null>(null);
  const [notifyConfirm, setNotifyConfirm] = useState<{
    name: string;
    scope: "individual" | "remind" | "new_student";
    rosterId?: string;
  } | null>(null);
  const [inviteIntent, setInviteIntent] = useState(false);
  const [scheduleId, setScheduleId] = useState<string | null>(null);
  const [trainerId, setTrainerId] = useState<string | null>(null);
  const [showScheduleTour, setShowScheduleTour] = useState(false);
  const [requestSentAt, setRequestSentAt] = useState<string | null>(null);
  const [confirmedAt, setConfirmedAt] = useState<string | null>(null);
  const [confirmedStudentNames, setConfirmedStudentNames] = useState<Set<string>>(new Set());
  const [confirmedMessageAtByName, setConfirmedMessageAtByName] = useState<Record<string, string>>(
    {},
  );
  // 다른 학생을 그 시간으로 옮기면서 확정이 풀린 학생. 학생은 아직 확정된 줄 안다.
  const [bumpedNames, setBumpedNames] = useState<Set<string>>(new Set());

  // Right-side panel for "요청 보내기" / "확정 알림"
  const [panel, setPanel] = useState<null | "invite" | "confirm">(null);
  // 1차는 PT 회원, 2차는 PT 확정 뒤 남은 시간을 고르는 OT 회원.
  const [inviteAudience, setInviteAudience] = useState<"pt" | "ot">("pt");
  const [panelWeek, setPanelWeek] = useState(1);
  const [panelSelected, setPanelSelected] = useState<Set<string>>(new Set());

  // Pending-close cells for floating confirm bar
  const [pendingClose, setPendingClose] = useState<Set<string>>(new Set());
  const [closeEditMode, setCloseEditMode] = useState(false);
  const [slotDetail, setSlotDetail] = useState<{ label: string; names: string[] } | null>(null);
  const [closeImpact, setCloseImpact] = useState<{ names: string[]; closedCount: number } | null>(null);

  // Memo panel state
  const [memoFor, setMemoFor] = useState<{
    name: string;
    sessionNo: number;
    sessionId: string;
  } | null>(null);
  const [memoGroup, setMemoGroup] = useState<string | null>(null);
  const [memoExercises, setMemoExercises] = useState<Set<string>>(new Set());
  const [memoText, setMemoText] = useState("");
  const [viewMemoFor, setViewMemoFor] = useState<{ name: string; sessionNo: number; note: string } | null>(
    null,
  );

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setAccessState("signed-out");
      setDbStudents([]);
      setDbPicks({});
      setDbAiResult([]);
      setDbUnassigned([]);
      setDbActivity([]);
      setScheduleId(null);
      setRequestSentAt(null);
      setConfirmedAt(null);
      setConfirmedStudentNames(new Set());
      setConfirmedMessageAtByName({});
      return;
    }

    if (String(user.id).startsWith("virtual-")) {
      const virtualRole = (user.user_metadata as { role?: string } | undefined)?.role;
      setAccessState(virtualRole === "trainer" ? "allowed" : "student");
      return;
    }

    let cancelled = false;
    setAccessState("checking");
    const userId = user.id;
    const targetMonday = new Date();
    const mondayDistance = (targetMonday.getDay() + 6) % 7;
    targetMonday.setHours(0, 0, 0, 0);
    targetMonday.setDate(targetMonday.getDate() - mondayDistance + weekOffset * 7);
    const weekStart = `${targetMonday.getFullYear()}-${String(targetMonday.getMonth() + 1).padStart(2, "0")}-${String(targetMonday.getDate()).padStart(2, "0")}`;

    async function loadSchedule() {
      const { data: trainer, error: trainerError } = await supabase
        .from("trainers")
        .select("id,name,gym,intro,avatar_url,instagram_url,onboarding_seen")
        .eq("user_id", userId)
        .maybeSingle();
      if (trainerError) {
        if (!cancelled) setAccessState("error");
        return;
      }
      if (!trainer) {
        if (!cancelled) setAccessState("student");
        return;
      }
      if (!cancelled) setAccessState("allowed");
      if (trainer && !cancelled) setTrainerName(pickDisplayName(trainer.name) ?? "");
      if (trainer && !cancelled) setTrainerId(trainer.id);
      if (trainer && !cancelled && !(trainer.onboarding_seen ?? []).includes("schedule")) {
        setShowScheduleTour(true);
      }
      if (cancelled) return;

      const [{ data: rosters }, { data: sessions }] = await Promise.all([
        supabase
          .from("student_rosters")
          .select(
            "id,student_name,status,remaining_sessions,total_sessions,memo,created_at,student_user_id",
          )
          .eq("trainer_id", trainer.id)
          .order("created_at"),
        supabase
          .from("pt_sessions")
          .select("id,roster_id,scheduled_at,duration_minutes,status,note,updated_at")
          .eq("trainer_id", trainer.id)
          .order("scheduled_at", { ascending: false }),
      ]);
      const activeRosters = (rosters ?? []).filter(
        (roster) =>
          roster.remaining_sessions > 0 ||
          isOtMember(roster.remaining_sessions, roster.total_sessions, roster.memo),
      );
      const studentUserIds = activeRosters.flatMap((roster) =>
        roster.student_user_id ? [roster.student_user_id] : [],
      );
      const [{ data: studentProfiles }, memberNames] = await Promise.all([
        studentUserIds.length ? supabase.rpc("get_my_student_avatars") : { data: [] },
        studentUserIds.length ? loadRosterMemberNames() : new Map(),
      ]);
      const avatarByUserId = new Map(
        (studentProfiles ?? []).map((profile) => [profile.id, profile.avatar_url]),
      );

      // Nothing in this app ever flips pt_sessions.status to "completed" — a
      // confirmed session is "done" purely once its scheduled_at has passed
      // (unless the trainer explicitly marked it cancelled). Both "최근 PT"
      // and the activity feed's 완료/당일 취소 entries are derived from that
      // same rule, on the trainer-wide `sessions` list (not scoped to the
      // currently-viewed week).
      const now = Date.now();
      const rosterById = new Map((rosters ?? []).map((roster) => [roster.id, roster]));
      // 이 화면은 학생을 이름 문자열로 구분한다. 같은 이름이 있으면 보이지 않는 구분 문자를
      // 붙여 서로 다른 학생으로 다루고, 화면에서는 사진과 트레이너 메모로 구분하게 한다.
      // 응답은 이름이 아니라 회원 계정으로 연결해서, 명단 이름을 고쳐도 끊기지 않는다.
      const displayNameByRosterId = new Map<string, string>();
      const nameCount = new Map<string, number>();
      for (const roster of activeRosters) {
        const n = (nameCount.get(roster.student_name) ?? 0) + 1;
        nameCount.set(roster.student_name, n);
        displayNameByRosterId.set(roster.id, roster.student_name + SAME_NAME_MARK.repeat(n - 1));
      }
      const memberNotes = await loadMemberNotes(trainer.id);
      if (cancelled) return;
      const noteOf = (roster: { id: string; memo: string | null }) =>
        memberNotes?.get(roster.id) ?? (roster.memo ?? "").replace(/^\s*\[(OT|PT)\]\s*/i, "").trim();
      const nameOf = (roster: { id: string; student_name: string }) =>
        displayNameByRosterId.get(roster.id) ?? roster.student_name;
      const rosterByUserId = new Map<string, (typeof activeRosters)[number]>();
      for (const roster of activeRosters) {
        if (roster.student_user_id && !rosterByUserId.has(roster.student_user_id)) {
          rosterByUserId.set(roster.student_user_id, roster);
        }
      }
      const selectionName = (row: { student_user_id: string | null; student_name: string }) => {
        const roster = row.student_user_id ? rosterByUserId.get(row.student_user_id) : undefined;
        return roster ? nameOf(roster) : row.student_name;
      };
      const latestCompleted = new Map<string, string>();
      const latestCompletedAt = new Map<string, number>();
      for (const session of sessions ?? []) {
        if (session.status === "cancelled") continue;
        if (new Date(session.scheduled_at).getTime() > now) continue;
        if (!latestCompleted.has(session.roster_id)) {
          latestCompletedAt.set(session.roster_id, new Date(session.scheduled_at).getTime());
          latestCompleted.set(
            session.roster_id,
            new Date(session.scheduled_at).toLocaleDateString("ko-KR", {
              month: "numeric",
              day: "numeric",
              weekday: "short",
            }),
          );
        }
      }

      const sessionsByRoster = new Map<string, NonNullable<typeof sessions>>();
      for (const session of sessions ?? []) {
        const list = sessionsByRoster.get(session.roster_id) ?? [];
        list.push(session);
        sessionsByRoster.set(session.roster_id, list);
      }
      const sessionActivityItems: { ts: number; item: ActivityItem }[] = [];
      for (const [rosterId, list] of sessionsByRoster) {
        const roster = rosterById.get(rosterId);
        if (!roster) continue;
        const chronological = [...list].sort(
          (a, b) => new Date(a.scheduled_at).getTime() - new Date(b.scheduled_at).getTime(),
        );
        let sessionNo = 0;
        for (const session of chronological) {
          const scheduledTs = new Date(session.scheduled_at).getTime();
          if (session.status === "cancelled") {
            sessionActivityItems.push({
              ts: new Date(session.updated_at).getTime(),
              item: {
                kind: "cancelled",
                who: nameOf(roster),
                sessionNo: sessionNo + 1,
                when: new Date(session.updated_at).toLocaleString("ko-KR"),
              },
            });
            continue;
          }
          if (scheduledTs > now) continue;
          sessionNo += 1;
          sessionActivityItems.push({
            ts: scheduledTs,
            item: {
              kind: "completed",
              who: nameOf(roster),
              sessionNo,
              remaining: roster.remaining_sessions,
              sessionId: session.id,
              note: session.note,
              when: new Date(session.scheduled_at).toLocaleString("ko-KR"),
            },
          });
        }
      }

      // weekly_schedules.trainer_id actually references trainer_profiles(id), a
      // separate per-trainer mirror row that most trainers don't have yet — not
      // trainers(id). Create it on first visit, then lazily create the week's
      // schedule + its full time-slot grid too, since nothing else in the app does.
      let { data: scheduleTrainer } = await supabase
        .from("trainer_profiles")
        .select("id,booking_start_hour,booking_end_hour")
        .eq("user_id", userId)
        .maybeSingle();
      if (!scheduleTrainer) {
        const { data: createdProfile } = await supabase
          .from("trainer_profiles")
          .upsert(
            {
              user_id: userId,
              display_name: trainer.name,
              gym_name: trainer.gym,
              intro: trainer.intro,
              avatar_url: trainer.avatar_url,
              instagram_url: trainer.instagram_url,
            },
            { onConflict: "user_id" },
          )
          .select("id,booking_start_hour,booking_end_hour")
          .maybeSingle();
        scheduleTrainer = createdProfile ?? null;
      }
      if (cancelled) return;
      if (!scheduleTrainer) return;

      setScheduleTrainerId(scheduleTrainer.id);
      setBookingStartHour(scheduleTrainer.booking_start_hour ?? 6);
      setBookingEndHour(scheduleTrainer.booking_end_hour ?? 22);
      const { data: defaultClosedRows } = await supabase
        .from("trainer_default_closed_slots" as never)
        .select("day_of_week,hour")
        .eq("trainer_profile_id", scheduleTrainer.id);
      if (!cancelled) {
        setDefaultClosedSlots(
          new Set(
            ((defaultClosedRows ?? []) as unknown as { day_of_week: number; hour: number }[]).map(
              (row) => `${row.day_of_week}-${row.hour}`,
            ),
          ),
        );
      }

      let schedule = (
        await supabase
          .from("weekly_schedules")
          .select("id,request_sent_at,confirmed_at")
          .eq("trainer_id", scheduleTrainer.id)
          .eq("week_start", weekStart)
          .maybeSingle()
      ).data;
      if (!schedule) {
        const { data: created } = await supabase
          .from("weekly_schedules")
          .upsert(
            { trainer_id: scheduleTrainer.id, week_start: weekStart },
            { onConflict: "trainer_id,week_start" },
          )
          .select("id,request_sent_at,confirmed_at")
          .maybeSingle();
        schedule = created ?? null;
      }
      if (cancelled) return;
      setScheduleId(schedule?.id ?? null);
      setRequestSentAt(schedule?.request_sent_at ?? null);
      setConfirmedAt(schedule?.confirmed_at ?? null);

      if (!schedule) {
        setSentRosterIds(new Set());
        setDbStudents(
          activeRosters.map((roster) => ({
            name: nameOf(roster),
            rosterName: roster.student_name,
            profileName: memberNames.get(roster.id),
            note: noteOf(roster),
            avatarUrl: roster.student_user_id
              ? (avatarByUserId.get(roster.student_user_id) ?? null)
              : null,
            status: roster.student_user_id ? "응답대기" : "미가입",
            picks: [],
            cells: [],
            lastPT: latestCompleted.get(roster.id) || "기록 없음",
            lastPTAt: latestCompletedAt.get(roster.id) ?? null,
            remaining: roster.remaining_sessions,
            total: roster.total_sessions,
            joinedAt: new Date(roster.created_at).toLocaleDateString("ko-KR"),
            joinedAtMs: new Date(roster.created_at).getTime(),
            isOt: isOtMember(roster.remaining_sessions, roster.total_sessions, roster.memo),
            studentUserId: roster.student_user_id,
            rosterId: roster.id,
          })),
        );
        setDbPicks({});
        setBumpedNames(new Set());
        setDbAiResult([]);
        setDbUnassigned([]);
        setDbActivity(
          sessionActivityItems
            .sort((a, b) => b.ts - a.ts)
            .slice(0, 20)
            .map((entry) => entry.item),
        );
        setConfirmedStudentNames(new Set());
        setConfirmedMessageAtByName({});
        return;
      }

      const { data: existingSlots } = await supabase
        .from("time_slots")
        .select("id")
        .eq("schedule_id", schedule.id)
        .limit(1);
      if (!existingSlots || existingSlots.length === 0) {
        const startHour = scheduleTrainer.booking_start_hour ?? 6;
        const endHour = scheduleTrainer.booking_end_hour ?? 22;
        const { data: defaultClosedRows } = await supabase
          .from("trainer_default_closed_slots" as never)
          .select("day_of_week,hour")
          .eq("trainer_profile_id", scheduleTrainer.id);
        const defaultClosedSet = new Set(
          ((defaultClosedRows ?? []) as unknown as { day_of_week: number; hour: number }[]).map(
            (row) => `${row.day_of_week}-${row.hour}`,
          ),
        );
        const grid = [];
        for (let day = 0; day < 7; day++) {
          for (const hour of HOURS)
            grid.push({
              schedule_id: schedule.id,
              day_of_week: day,
              hour,
              capacity: 1,
              is_closed: hour < startHour || hour >= endHour || defaultClosedSet.has(`${day}-${hour}`),
            });
        }
        await supabase
          .from("time_slots")
          .upsert(grid, { onConflict: "schedule_id,day_of_week,hour", ignoreDuplicates: true });
      }
      if (cancelled) return;

      const [{ data: slots }, { data: selections }, { data: activityRows }, { data: recipientRows }] =
        await Promise.all([
          supabase
            .from("time_slots")
            .select("id,day_of_week,hour,is_closed")
            .eq("schedule_id", schedule.id),
          supabase
            .from("student_selections")
            // "*" so this keeps working before student_picked exists in the database.
            .select("*")
            .eq("schedule_id", schedule.id)
            .order("created_at", { ascending: false }),
          supabase
            .from("schedule_activity_log")
            .select("id,kind,who,day,hour,minute,from_day,from_hour,from_minute,count,created_at")
            .eq("schedule_id", schedule.id)
            .order("created_at", { ascending: false })
            .limit(200),
          supabase
            .from("schedule_request_recipients" as never)
            .select("roster_id")
            .eq("schedule_id", schedule.id),
        ]);
      if (cancelled) return;
      const sentRosterIds = new Set(
        ((recipientRows ?? []) as unknown as { roster_id: string | null }[]).flatMap((row) =>
          row.roster_id ? [row.roster_id] : [],
        ),
      );

      const slotById = new Map((slots ?? []).map((slot) => [slot.id, slot]));
      const ids: Record<string, string> = {};
      const closedKeys = new Set<string>();
      for (const slot of slots ?? []) {
        const key = `${DAYS[slot.day_of_week]}-${slot.hour}`;
        ids[key] = slot.id;
        if (slot.is_closed) closedKeys.add(key);
      }

      const selectionsByUser = new Map<string, NonNullable<typeof selections>>();
      const pickMap: Record<string, string[]> = {};
      for (const selection of selections ?? []) {
        if (selection.student_user_id) {
          const list = selectionsByUser.get(selection.student_user_id) ?? [];
          list.push(selection);
          selectionsByUser.set(selection.student_user_id, list);
        }
        const slot = selection.slot_id ? slotById.get(selection.slot_id) : null;
        if (slot && selection.status !== "unavailable" && isStudentPick(selection)) {
          const key = `${DAYS[slot.day_of_week]}-${slot.hour}`;
          pickMap[key] = [...(pickMap[key] ?? []), selectionName(selection)];
        }
      }

      const students = activeRosters.map((roster) => {
        const own = roster.student_user_id ? (selectionsByUser.get(roster.student_user_id) ?? []) : [];
        const unavailable = own.some((selection) => selection.status === "unavailable");
        const picked = own.flatMap((selection) => {
          if (!isStudentPick(selection)) return [];
          const slot = selection.slot_id ? slotById.get(selection.slot_id) : null;
          return slot
            ? [
                {
                  day: DAYS[slot.day_of_week],
                  hour: slot.hour,
                  minutes: selection.available_minutes,
                },
              ]
            : [];
        });
        const picks = picked.map((pick) => formatHourPick(pick.day, pick.hour, pick.minutes));
        const notYetSent = !sentRosterIds.has(roster.id);
        return {
          name: nameOf(roster),
          rosterName: roster.student_name,
          profileName: memberNames.get(roster.id),
          note: noteOf(roster),
          avatarUrl: roster.student_user_id
            ? (avatarByUserId.get(roster.student_user_id) ?? null)
            : null,
          status: !roster.student_user_id
            ? ("미가입" as const)
            : notYetSent
              ? ("미발송" as const)
              : unavailable
                ? ("불가" as const)
                : picks.length
                  ? ("응답완료" as const)
                  : ("응답대기" as const),
          picks,
          cells: picked.flatMap(({ day, hour, minutes }) =>
            minutes.map((minute) => cellKey(day, hour * 60 + minute)),
          ),
          lastPT: latestCompleted.get(roster.id) || "기록 없음",
          lastPTAt: latestCompletedAt.get(roster.id) ?? null,
          remaining: roster.remaining_sessions,
          total: roster.total_sessions,
          joinedAt: new Date(roster.created_at).toLocaleDateString("ko-KR"),
          joinedAtMs: new Date(roster.created_at).getTime(),
          isOt: isOtMember(roster.remaining_sessions, roster.total_sessions, roster.memo),
          studentUserId: roster.student_user_id,
          rosterId: roster.id,
        };
      });

      setSlotIds(ids);
      setClosed(closedKeys);
      setSentRosterIds(sentRosterIds);
      setDbStudents(students);
      setDbPicks(pickMap);
      // Persisted confirmations (auto or manual) win over a freshly-recomputed AI
      // guess for that student — otherwise a manual move (or an earlier bulk
      // confirm) would silently revert on the next reload/week-tick.
      // 실제 시작 분과 수업 길이는 pt_sessions에만 있다. 확정된 슬롯의 한 시간 안에서
      // 시작하는 그 학생의 수업을 찾는다.
      const confirmedTimeOf = (studentUserId: string | null, dayOfWeek: number, hour: number) => {
        const slotStart = new Date(targetMonday);
        slotStart.setDate(slotStart.getDate() + dayOfWeek);
        slotStart.setHours(hour, 0, 0, 0);
        const session = (sessions ?? []).find((row) => {
          const offset = new Date(row.scheduled_at).getTime() - slotStart.getTime();
          return (
            row.status !== "cancelled" &&
            rosterById.get(row.roster_id)?.student_user_id === studentUserId &&
            offset >= 0 &&
            offset < 3_600_000
          );
        });
        return {
          start: hour * 60 + (session ? new Date(session.scheduled_at).getMinutes() : 0),
          minutes: session?.duration_minutes ?? 50,
        };
      };
      const confirmedByName = new Map<string, Assignment>();
      for (const selection of selections ?? []) {
        if (selection.status !== "confirmed" || !selection.slot_id) continue;
        const slot = slotById.get(selection.slot_id);
        if (!slot) continue;
        confirmedByName.set(selectionName(selection), {
          name: selectionName(selection),
          day: DAYS[slot.day_of_week],
          ...confirmedTimeOf(selection.student_user_id, slot.day_of_week, slot.hour),
          method: selection.assigned_method === "manual" ? "manual" : "auto",
        });
      }
      // Students with no linked auth account never get a student_selections
      // row (confirm_weekly_schedule requires student_user_id), so their
      // manual assignment lives only in pt_sessions. Without this, this view
      // would show them as unassigned after every reload — and worse, the
      // next manual move for them would have no "previous slot" to clear,
      // leaving the old pt_sessions row behind as an orphan (the trainer and
      // student-side timetables would then disagree).
      const weekEndDate = new Date(targetMonday);
      weekEndDate.setDate(weekEndDate.getDate() + 7);
      for (const session of sessions ?? []) {
        if (session.status !== "scheduled") continue;
        const roster = rosterById.get(session.roster_id);
        if (!roster || roster.student_user_id) continue;
        const scheduledAt = new Date(session.scheduled_at);
        if (scheduledAt < targetMonday || scheduledAt >= weekEndDate) continue;
        confirmedByName.set(nameOf(roster), {
          name: nameOf(roster),
          day: DAYS[(scheduledAt.getDay() + 6) % 7],
          start: scheduledAt.getHours() * 60 + scheduledAt.getMinutes(),
          minutes: session.duration_minutes,
          method: "manual",
        });
      }
      setConfirmedStudentNames(new Set(confirmedByName.keys()));
      const messageTimes: Record<string, string> = {};
      for (const row of activityRows ?? []) {
        if (
          (row.kind === "confirm" || row.kind === "manual" || row.kind === "reschedule") &&
          row.who &&
          !messageTimes[row.who]
        ) {
          messageTimes[row.who] = row.created_at;
        }
      }
      setConfirmedMessageAtByName(messageTimes);
      // 가장 최근 기록이 "확정 풀림"이고 지금도 확정이 없으면, 학생에게 다시 알려야 한다.
      const latestKindByName = new Map<string, string>();
      for (const row of activityRows ?? []) {
        if (
          row.who &&
          !latestKindByName.has(row.who) &&
          ["bumped", "confirm", "manual", "reschedule", "cancel_confirmed"].includes(row.kind)
        ) {
          latestKindByName.set(row.who, row.kind);
        }
      }
      setBumpedNames(
        new Set(
          [...latestKindByName]
            .filter(([who, kind]) => kind === "bumped" && !confirmedByName.has(who))
            .map(([who]) => who),
        ),
      );
      const recommendation = recommendAssignments(
        students,
        openCellsOf(Object.keys(ids), closedKeys),
        [...confirmedByName.values()],
      );
      setDbAiResult(recommendation.assignedResponders);
      setDbUnassigned(recommendation.unassigned);
      setAssignments(recommendation.assignments);
      setPanelSelected(new Set(students.map((student) => student.name)));

      // A single "제출" can insert several student_selections rows (one per
      // picked slot) in one statement, so they all share the exact same
      // created_at — group on (name, created_at) to log it as one entry, and
      // flag anything after a student's earliest batch as a "수정 제출".
      const selectionRows = selections ?? [];
      const batches = new Map<string, typeof selectionRows>();
      for (const row of selectionRows) {
        const key = `${selectionName(row)}__${row.created_at}`;
        const list = batches.get(key) ?? [];
        list.push(row);
        batches.set(key, list);
      }
      const earliestByStudent = new Map<string, number>();
      for (const row of selectionRows) {
        const ts = new Date(row.created_at).getTime();
        const prev = earliestByStudent.get(selectionName(row));
        if (prev === undefined || ts < prev) earliestByStudent.set(selectionName(row), ts);
      }
      const pickItems = [...batches.values()].map((rows) => {
        const first = rows[0];
        const ts = new Date(first.created_at).getTime();
        const isEdit = ts > (earliestByStudent.get(selectionName(first)) ?? ts);
        const when = new Date(first.created_at).toLocaleString("ko-KR");
        const item: ActivityItem = rows.some((row) => row.status === "unavailable")
          ? { kind: "unavailable", who: selectionName(first), isEdit, when }
          : { kind: "pick", who: selectionName(first), count: rows.length, isEdit, when };
        return { ts, item };
      });
      const logItems = (activityRows ?? [])
        .filter((row) => (row.kind !== "confirm" || !row.who) && row.kind !== "bumped")
        .map((row) => {
          const when = new Date(row.created_at).toLocaleString("ko-KR");
          const start = (row.hour ?? 0) * 60 + (row.minute ?? 0);
          let item: ActivityItem;
          if (row.kind === "manual") {
            item = { kind: "manual", who: row.who ?? "", day: row.day ?? "", start, when };
          } else if (row.kind === "reschedule") {
            item = {
              kind: "reschedule",
              who: row.who ?? "",
              fromDay: row.from_day ?? "",
              fromStart: (row.from_hour ?? 0) * 60 + (row.from_minute ?? 0),
              toDay: row.day ?? "",
              toStart: start,
              when,
            };
          } else if (row.kind === "request") {
            item = { kind: "request", count: row.count ?? 0, when };
          } else if (row.kind === "cancel_confirmed") {
            item = {
              kind: "cancel_confirmed",
              who: row.who ?? "",
              day: row.day ?? "",
              start,
              when,
            };
          } else {
            item = { kind: "confirm", count: row.count ?? 0, when };
          }
          return { ts: new Date(row.created_at).getTime(), item };
        });
      setDbActivity(
        [...pickItems, ...logItems, ...sessionActivityItems]
          .sort((a, b) => b.ts - a.ts)
          .slice(0, 20)
          .map((entry) => entry.item),
      );
    }

    void loadSchedule();
    return () => {
      cancelled = true;
    };
  }, [authLoading, user?.id, weekOffset, reloadKey]);

  const resetMemo = () => {
    setMemoFor(null);
    setMemoGroup(null);
    setMemoExercises(new Set());
    setMemoText("");
  };
  const toggleExercise = (e: string) =>
    setMemoExercises((p) => {
      const n = new Set(p);
      n.has(e) ? n.delete(e) : n.add(e);
      return n;
    });

  const submitMemo = async (sameDayCancel = false) => {
    if (!memoFor) return;
    const { name, sessionNo, sessionId } = memoFor;
    if (sameDayCancel) {
      const { error } = await supabase
        .from("pt_sessions")
        .update({ status: "cancelled", note: memoText || null })
        .eq("id", sessionId);
      if (error) {
        console.error("same-day cancel failed", error);
        fireToast("취소 기록에 실패했어요. 다시 시도해주세요.");
        resetMemo();
        return;
      }
      setDbActivity((prev) => [
        { kind: "cancelled", who: name, sessionNo, when: "방금" },
        ...prev.filter(
          (item) => !(item.kind === "completed" && item.sessionId === sessionId),
        ),
      ]);
      fireToast(`${name}님 ${sessionNo}회차 — 회원 사정으로 당일 취소 기록 ✓`);
    } else {
      const parts = [memoGroup, ...memoExercises].filter(Boolean).join(" · ");
      const savedNote = [parts, memoText.trim()].filter(Boolean).join(" / ") || null;
      const { error } = await supabase
        .from("pt_sessions")
        .update({ status: "completed", note: savedNote })
        .eq("id", sessionId);
      if (error) console.error("memo save failed", error);
      else
        setDbActivity((prev) =>
          prev.map((item) =>
            item.kind === "completed" && item.sessionId === sessionId
              ? { ...item, note: savedNote }
              : item,
          ),
        );
      fireToast(`${name}님 ${sessionNo}회차 메모 저장 ✓ (${parts || "메모만"})`);
    }
    resetMemo();
  };

  // Activity feed pagination
  const ACT_PAGE = 4;
  const [actPage, setActPage] = useState(0);
  const actMaxPage = Math.max(0, Math.ceil(ACTIVITY_LOG.length / ACT_PAGE) - 1);

  // Pending-responder & newly-added-student pagination
  const PENDING_PAGE = 3;
  const [pendingPage, setPendingPage] = useState(0);
  const NEW_STUDENT_PAGE = 2;
  const [newStudentPage, setNewStudentPage] = useState(0);

  const fireToast = (t: string) => {
    setSendToast(t);
    setTimeout(() => setSendToast(null), 2400);
  };

  const saveHours = async () => {
    if (hoursDraft.start >= hoursDraft.end) {
      fireToast("시작 시간은 마지막 시간보다 빨라야 해요.");
      return;
    }
    if (!scheduleTrainerId) return;
    setHoursSaving(true);
    try {
      await saveOperatingHours(
        scheduleTrainerId,
        { start: bookingStartHour, end: bookingEndHour },
        hoursDraft,
        defaultClosedSlots,
      );
      setBookingStartHour(hoursDraft.start);
      setBookingEndHour(hoursDraft.end);
      setHoursOpen(false);
      fireToast(
        requestSentAt == null
          ? "운영 시간을 저장했어요."
          : "운영 시간을 저장했어요. 이미 보낸 이번 주 요청은 그대로예요.",
      );
      setReloadKey((key) => key + 1);
    } catch (cause) {
      console.error("[schedule-hours] save failed", cause);
      fireToast("저장에 실패했어요. 다시 시도해주세요.");
    } finally {
      setHoursSaving(false);
    }
  };

  const finishScheduleTour = () => {
    setShowScheduleTour(false);
    if (!user) return;
    // .then() (not "void") is what actually fires this lazy request.
    supabase
      .rpc("mark_onboarding_seen" as never, { p_user_id: user.id, p_key: "schedule" } as never)
      .then(({ error }) => {
        if (error) console.error("[onboarding] mark_onboarding_seen failed", error.message);
      });
  };

  const openEdit = (s: Student) => {
    setEditing(s);
    setActiveName(s.name);
  };

  const applyRecommendation = (nextClosed: Set<string>, confirmed: Assignment[]) => {
    const recommendation = recommendAssignments(
      STUDENTS,
      openCellsOf(Object.keys(slotIds), nextClosed),
      confirmed,
    );
    setDbAiResult(recommendation.assignedResponders);
    setDbUnassigned(recommendation.unassigned);
    setAssignments(recommendation.assignments);
  };

  const studentByName = useMemo(
    () => new Map(STUDENTS.map((student) => [student.name, student])),
    [STUDENTS],
  );
  const isWithinPicks = (name: string | null, session: TimedSession) => {
    const cells = new Set(studentByName.get(name ?? "")?.cells);
    return sessionCells(session).every((key) => cells.has(key));
  };

  // 칸을 누르면 그 시간 안에서 겹치지 않는 가장 이른 시작 시각을 먼저 제안한다.
  // 학생이 고른 10분 칸에 들어맞는 시각이 있으면 그쪽이 우선이다.
  const openMove = (name: string, day: string, hour: number) => {
    const current = assignments.find((a) => a.name === name);
    if (current && slotKeyOf(current) === `${day}-${hour}`) {
      setPendingMove({ day, start: current.start, minutes: current.minutes });
      return;
    }
    const minutes =
      current?.minutes ??
      defaultSessionMinutes(STUDENTS.find((s) => s.name === name)?.isOt ?? false);
    const others = assignments.filter((a) => a.name !== name);
    const free = HOUR_CELLS.map((minute) => ({ day, start: hour * 60 + minute, minutes })).filter(
      (candidate) =>
        candidate.start + minutes <= 24 * 60 && !others.some((a) => sessionsOverlap(a, candidate)),
    );
    setPendingMove(
      free.find((candidate) => isWithinPicks(name, candidate)) ??
        free[0] ?? { day, start: hour * 60, minutes },
    );
  };

  const canStartAt = (move: TimedSession, start: number) =>
    start >= 0 &&
    start + move.minutes <= 24 * 60 &&
    !closed.has(`${move.day}-${Math.floor(start / 60)}`);

  const otherAssignments = assignments.filter((a) => a.name !== activeName);
  const moveConflicts = pendingMove
    ? otherAssignments.filter((a) => sessionsOverlap(a, pendingMove))
    : [];
  const moveOutsidePicks =
    !!pendingMove &&
    (studentByName.get(activeName ?? "")?.cells.length ?? 0) > 0 &&
    !isWithinPicks(activeName, pendingMove);
  // 지금 시작 시각보다 먼저 시작한 같은 날 수업 중 가장 늦게 끝나는 시각.
  const previousEnd = pendingMove
    ? otherAssignments
        .filter((a) => a.day === pendingMove.day && a.start < pendingMove.start)
        .reduce<number | null>((latest, a) => Math.max(latest ?? 0, a.start + a.minutes), null)
    : null;

  const recomputeAssignmentsForClosed = (nextClosed: Set<string>) => {
    const respondedStudents = STUDENTS.filter((student) => student.status === "응답완료");
    applyRecommendation(
      nextClosed,
      assignments.filter((a) => confirmedStudentNames.has(a.name)),
    );

    return respondedStudents.filter((student) => {
      const pickedKeys = student.picks.flatMap((pick) => {
        const parsed = parsePick(pick);
        return parsed ? [`${parsed.day}-${parsed.hour}`] : [];
      });
      return pickedKeys.length > 0 && pickedKeys.every((key) => nextClosed.has(key));
    });
  };

  // Cell click toggles pending-close membership (XOR with current closed)
  const toggleCellPending = (key: string) => {
    if (requestSentAt != null && !closeEditMode) return;
    setPendingClose((p) => {
      const n = new Set(p);
      if (n.has(key)) n.delete(key);
      else n.add(key);
      return n;
    });
  };

  const visibleHours = HOURS.filter(
    (h) =>
      (h >= bookingStartHour && h < bookingEndHour) ||
      DAYS.some((d) => (PICKS[`${d}-${h}`]?.length ?? 0) > 0) ||
      assignments.some((a) => Math.floor(a.start / 60) === h),
  );

  const closeDay = (d: string) => {
    if (requestSentAt != null && !closeEditMode) return;
    setPendingClose((p) => {
      const n = new Set(p);
      visibleHours.forEach((h) => {
        const k = `${d}-${h}`;
        if (n.has(k)) n.delete(k);
        else n.add(k);
      });
      return n;
    });
  };

  const closeHour = (h: number) => {
    if (requestSentAt != null && !closeEditMode) return;
    setPendingClose((p) => {
      const n = new Set(p);
      DAYS.forEach((d) => {
        const k = `${d}-${h}`;
        if (n.has(k)) n.delete(k);
        else n.add(k);
      });
      return n;
    });
  };

  const applyPending = async () => {
    // Count from a plain read of `closed`/`pendingClose` rather than inside the
    // setClosed updater — React may invoke that updater more than once (e.g.
    // StrictMode), which silently double-counted toClose/toOpen while the
    // resulting Set itself stayed correct, so only the toast number was wrong.
    let toClose = 0,
      toOpen = 0;
    pendingClose.forEach((k) => {
      if (closed.has(k)) toOpen++;
      else toClose++;
    });

    const nextClosed = new Set(closed);
    pendingClose.forEach((k) => {
      if (nextClosed.has(k)) nextClosed.delete(k);
      else nextClosed.add(k);
    });
    const impacted = recomputeAssignmentsForClosed(nextClosed);
    setClosed(nextClosed);
    setPendingClose(new Set());
    if (requestSentAt != null) setCloseEditMode(false);
    await Promise.all(
      Array.from(pendingClose).map((key) => {
        const slotId = slotIds[key];
        if (!slotId) return Promise.resolve();
        return supabase
          .from("time_slots")
          .update({ is_closed: !closed.has(key) })
          .eq("id", slotId);
      }),
    );
    const parts: string[] = [];
    if (toClose) parts.push(`${toClose}개 시간을 닫았어요`);
    if (toOpen) parts.push(`${toOpen}개 시간을 다시 열었어요`);
    if (impacted.length > 0) {
      setCloseImpact({ names: impacted.map((student) => student.name), closedCount: toClose });
      fireToast(`${impacted.length}명은 닫힌 시간만 선택했어요.`);
    } else {
      fireToast(parts.join(" · ") || "변경사항 저장됨");
    }
  };

  const weekDates = useMemo(() => getWeekDates(weekOffset), [weekOffset]);
  const todayIndex = useMemo(() => {
    if (weekOffset !== 0) return -1;
    return (new Date().getDay() + 6) % 7;
  }, [weekOffset]);

  const stats = useMemo(() => {
    // 아직 순서가 오지 않은 OT 회원은 응답률의 분모에 넣지 않는다.
    const total = STUDENTS.filter(
      (s) => !s.isOt || (s.rosterId && sentRosterIds.has(s.rosterId)),
    ).length;
    const responded = STUDENTS.filter(
      (s) => s.status === "응답완료" || s.status === "불가",
    ).length;
    const unavailable = STUDENTS.filter((s) => s.status === "불가").length;
    const assignable = AI_RESULT_INIT.length;
    return { total, responded, unavailable, assignable };
  }, [STUDENTS, AI_RESULT_INIT, sentRosterIds]);

  // 추천은 됐지만 아직 확정하지 않은 회원만 다음 확정 대상이다.
  const autoConfirmNames = useMemo(
    () =>
      new Set(
        assignments
          .filter((a) => a.method === "auto" && !confirmedStudentNames.has(a.name))
          .map((a) => a.name),
      ),
    [assignments, confirmedStudentNames],
  );
  const manualConfirmCount = useMemo(
    () => assignments.filter((a) => a.method === "manual").length,
    [assignments],
  );
  // 1차 요청 대상: PT 회원. 이미 초대된 회원은 재알림을 위해 항상 포함한다.
  const ptInvitees = STUDENTS.filter(
    (s) => (s.rosterId && sentRosterIds.has(s.rosterId)) || (!s.isOt && s.remaining > 0),
  );
  const uninvitedOt = STUDENTS.filter(
    (s) => s.isOt && s.rosterId && !sentRosterIds.has(s.rosterId),
  );
  const otRoundOpen = STUDENTS.some((s) => s.isOt && s.rosterId && sentRosterIds.has(s.rosterId));
  const ptPendingCount = STUDENTS.filter((s) => !s.isOt && s.status === "응답대기").length;
  const ptUnconfirmedCount = STUDENTS.filter((s) => !s.isOt && autoConfirmNames.has(s.name)).length;
  // PT 일정이 정해진 뒤에만 OT 회원이 남은 시간을 고를 수 있다.
  const canInviteOt =
    requestSentAt != null &&
    uninvitedOt.length > 0 &&
    (confirmedAt != null || (ptPendingCount === 0 && ptUnconfirmedCount === 0));
  const panelStudents =
    panel === "confirm"
      ? STUDENTS.filter((s) => autoConfirmNames.has(s.name))
      : inviteAudience === "ot"
        ? uninvitedOt
        : ptInvitees;

  const openInvite = (audience: "pt" | "ot", names?: string[]) => {
    const targets = audience === "ot" ? uninvitedOt : ptInvitees;
    setInviteAudience(audience);
    setPanelWeek(weekOffset);
    setPanelSelected(new Set(names ?? targets.map((s) => s.name)));
    setPanel("invite");
  };
  const openConfirm = () => {
    setPanelWeek(weekOffset);
    setPanelSelected(new Set(autoConfirmNames));
    setPanel("confirm");
  };
  const panelExcludedStudents = useMemo(
    () => (panel === "confirm" ? STUDENTS.filter((s) => !autoConfirmNames.has(s.name)) : []),
    [STUDENTS, autoConfirmNames, panel],
  );

  const togglePanelStudent = (name: string) => {
    setPanelSelected((p) => {
      const n = new Set(p);
      if (n.has(name)) n.delete(name);
      else n.add(name);
      return n;
    });
  };

  const sendRequest = async () => {
    const selectedStudents = panelStudents.filter((student) => panelSelected.has(student.name));
    const count = selectedStudents.length;
    const all = count === panelStudents.length;
    const rosterIds = selectedStudents.flatMap((student) =>
      student.rosterId ? [student.rosterId] : [],
    );
    setPanel(null);
    if (!scheduleId) {
      fireToast("일정을 불러오는 중이에요. 잠시 후 다시 시도해주세요.");
      return;
    }
    const { error } = await supabase.rpc("mark_schedule_requested", {
      p_schedule_id: scheduleId,
      p_roster_ids: rosterIds,
    } as never);
    if (error) {
      fireToast("요청 발송에 실패했어요. 다시 시도해주세요.");
      return;
    }
    setRequestSentAt((prev) => prev ?? new Date().toISOString());
    setSentRosterIds((previous) => new Set([...previous, ...rosterIds]));
    setDbStudents((previous) =>
      previous.map((student) =>
        student.status === "미발송" && student.rosterId && rosterIds.includes(student.rosterId)
          ? { ...student, status: "응답대기" }
          : student,
      ),
    );
    if (trainerId) {
      await supabase.from("schedule_activity_log").insert({
        schedule_id: scheduleId,
        trainer_id: trainerId,
        kind: "request",
        count,
      });
    }
    setDbActivity((prev) => [{ kind: "request", count, when: "방금" }, ...prev]);
    trackEvent("Schedule Request Sent", {
      recipient_count: count,
      week_offset: panelWeek,
      all_students: all,
    });
    fireToast(
      inviteAudience === "ot"
        ? `OT 회원 ${count}명에게 남은 시간 선택 요청 발송 ✓`
        : all
        ? `전원에게 ${WEEK_LABELS[panelWeek]} 응답 요청 발송 ✓`
        : `${count}명에게 ${WEEK_LABELS[panelWeek]} 응답 요청 발송 ✓`,
    );
  };

  const sendConfirm = async () => {
    setPanel(null);
    if (!scheduleId) {
      fireToast("일정을 불러오는 중이에요. 잠시 후 다시 시도해주세요.");
      return;
    }
    const studentByName = new Map(STUDENTS.map((s) => [s.name, s]));
    const payload = assignments
      .filter((a) => autoConfirmNames.has(a.name) && panelSelected.has(a.name))
      .map((a) => {
        const slotId = slotIds[slotKeyOf(a)];
        const studentUserId = studentByName.get(a.name)?.studentUserId;
        if (!slotId || !studentUserId) return null;
        return {
          slot_id: slotId,
          student_user_id: studentUserId,
          student_name: studentByName.get(a.name)?.rosterName ?? a.name,
          display_name: a.name,
          method: a.method,
          start_minute: a.start % 60,
          duration_minutes: a.minutes,
        };
      })
      .filter(
        (
          row,
        ): row is {
          slot_id: string;
          student_user_id: string;
          student_name: string;
          display_name: string;
          method: "auto" | "manual";
          start_minute: number;
          duration_minutes: number;
        } => !!row,
      );

    if (payload.length === 0) {
      fireToast("확정할 배정이 없어요. 학생 응답을 먼저 확인해주세요.");
      return;
    }

    const { error } = await supabase.rpc("confirm_weekly_schedule", {
      p_schedule_id: scheduleId,
      p_assignments: payload.map(({ display_name: _shown, ...row }) => row),
    });
    if (error) {
      console.error("confirm_weekly_schedule failed", error);
      fireToast(
        error.code === "23P01"
          ? "이미 진행됐거나 겹치는 수업이 있어 확정하지 못했어요."
          : "확정에 실패했어요. 다시 시도해주세요.",
      );
      return;
    }
    const { data: confirmedSchedule } = await supabase
      .from("weekly_schedules")
      .select("confirmed_at")
      .eq("id", scheduleId)
      .maybeSingle();
    const confirmedTimestamp = confirmedSchedule?.confirmed_at ?? new Date().toISOString();
    setConfirmedAt(confirmedTimestamp);
    setConfirmedStudentNames((previous) => {
      const next = new Set(previous);
      payload.forEach((row) => next.add(row.display_name));
      return next;
    });
    setBumpedNames((previous) => {
      const next = new Set(previous);
      payload.forEach((row) => next.delete(row.display_name));
      return next;
    });
    if (trainerId) {
      const { data: confirmationLogs, error: logError } = await supabase
        .from("schedule_activity_log")
        .insert([
          {
            schedule_id: scheduleId,
            trainer_id: trainerId,
            kind: "confirm",
            count: payload.length,
          },
          ...payload.map((row) => ({
            schedule_id: scheduleId,
            trainer_id: trainerId,
            kind: "confirm" as const,
            who: row.display_name,
            count: 1,
          })),
        ])
        .select("who,created_at");
      if (logError) console.error("schedule_activity_log insert (confirm) failed", logError);
      const nextTimes: Record<string, string> = {};
      for (const log of confirmationLogs ?? []) {
        if (log.who) nextTimes[log.who] = log.created_at;
      }
      setConfirmedMessageAtByName((previous) => ({
        ...previous,
        ...Object.fromEntries(
          payload.map((row) => [
            row.display_name,
            nextTimes[row.display_name] ?? confirmedTimestamp,
          ]),
        ),
      }));
    }
    setDbActivity((prev) => [
      { kind: "confirm", count: payload.length, when: "방금" },
      ...prev,
    ]);
    trackEvent("Schedule Confirmed", {
      student_count: payload.length,
      responded_count: stats.responded,
      total_students: stats.total,
      saved_minutes: payload.length * 15,
    });
    fireToast(
      `${payload.length}명 일정 확정 · 약 ${payload.length * 15}분을 절약했어요`,
    );
  };

  const pendingResponders = STUDENTS.filter((s) => s.status === "응답대기");
  const halfPending = pendingResponders;
  const respondedCount = STUDENTS.filter((student) => student.status === "응답완료").length;
  const otPendingCount = pendingResponders.length - ptPendingCount;
  // 아직 순서가 오지 않은 OT 회원은 '새로 추가된 회원'이 아니다.
  const newlyAddedStudents = STUDENTS.filter(
    (s) => s.status === "미발송" && (s.isOt ? otRoundOpen : s.remaining > 0),
  );
  const sentStudentsCount = STUDENTS.filter(
    (s) => s.rosterId && sentRosterIds.has(s.rosterId),
  ).length;
  const pendingMaxPage = Math.max(0, Math.ceil(halfPending.length / PENDING_PAGE) - 1);
  const pendingSlice = halfPending.slice(
    Math.min(pendingPage, pendingMaxPage) * PENDING_PAGE,
    (Math.min(pendingPage, pendingMaxPage) + 1) * PENDING_PAGE,
  );
  const newStudentMaxPage = Math.max(0, Math.ceil(newlyAddedStudents.length / NEW_STUDENT_PAGE) - 1);
  const newStudentSlice = newlyAddedStudents.slice(
    Math.min(newStudentPage, newStudentMaxPage) * NEW_STUDENT_PAGE,
    (Math.min(newStudentPage, newStudentMaxPage) + 1) * NEW_STUDENT_PAGE,
  );
  const confirmedCount = confirmedStudentNames.size;
  const savedMinutes = confirmedCount * 15;
  const assignmentRate =
    respondedCount > 0 ? Math.round((AI_RESULT_INIT.length / respondedCount) * 100) : 0;

  const activitySlice = ACTIVITY_LOG.slice(actPage * ACT_PAGE, actPage * ACT_PAGE + ACT_PAGE);
  const accountName =
    pickDisplayName(
      (user?.user_metadata as { name?: string; full_name?: string } | undefined)?.name,
      (user?.user_metadata as { full_name?: string } | undefined)?.full_name,
      user?.email?.split("@")[0],
    ) ?? "담당";
  const displayTrainerName = trainerName || accountName;

  if (authLoading || accessState === "checking") {
    return (
      <AppShell>
        <div className="grid min-h-[70vh] place-items-center">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </div>
      </AppShell>
    );
  }

  if (accessState !== "allowed") {
    const isStudent = accessState === "student";
    return (
      <AppShell>
        <div className="mx-auto flex min-h-[75vh] max-w-lg flex-col items-center justify-center px-4 text-center">
          <img
            src="/schedule-access-error.png"
            alt="요청한 페이지를 찾지 못해 난감해하는 픽짐피티 캐릭터"
            className="h-auto w-full max-w-[320px] object-contain"
          />
          <h1 className="mt-2 text-[22px] font-black leading-tight text-ink sm:text-[26px]">
            {isStudent ? "학생은 별도의 예약 페이지가 없습니다!" : accessState === "signed-out" ? "로그인이 필요한 페이지입니다!" : "페이지를 불러오지 못했습니다!"}
          </h1>
          <p className="mt-2 text-[13px] leading-relaxed text-ink-soft">
            {isStudent ? "담당 트레이너의 예약 화면에서 가능한 시간을 선택해주세요." : "이전 화면으로 돌아가 다시 시도해주세요."}
          </p>
          <button
            onClick={() => {
              if (window.history.length > 1) window.history.back();
              else window.location.href = "/profile";
            }}
            className="mt-6 inline-flex h-12 min-w-36 items-center justify-center rounded-full bg-primary px-6 text-[13px] font-extrabold text-white shadow-pop hover:brightness-105"
          >
            돌아가기
          </button>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      {/* Header */}
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-primary">
            트레이너 일정 조율
          </p>
          <h1 className="mt-1.5 text-[26px] sm:text-[30px] font-black text-ink leading-[1.15] tracking-tight">
            {displayTrainerName} 트레이너님!
            <br />
            저희가 시간을 조율해드릴게요
          </h1>
        </div>
      </div>

      {/* DASHBOARD */}
      <div className="mt-6 grid grid-cols-3 gap-1.5 sm:gap-3">
        <KpiCard
          icon={<Users className="h-4 w-4" />}
          label="관리 회원"
          value={STUDENTS.length}
          suffix="명"
        />
        <KpiCard
          icon={<MailCheck className="h-4 w-4" />}
          label="응답 완료"
          value={stats.responded}
          suffix={`/${stats.total}명`}
          detail={`이번 주 불가 ${stats.unavailable}명`}
          accent
        />
        <KpiCard
          icon={<CalendarCheck className="h-4 w-4" />}
          label="배정 가능"
          value={stats.assignable}
          suffix="명 (겹침 없음)"
        />
      </div>

      {/* Week selector */}
      <div className="mt-6 flex items-center justify-between rounded-2xl bg-surface-muted border border-border px-3 py-2">
        <button
          onClick={() => setWeekOffset((o) => Math.max(0, o - 1))}
          disabled={weekOffset <= 0}
          className="h-9 w-9 rounded-xl grid place-items-center text-ink-soft hover:bg-white disabled:opacity-30"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
          {[0, 1, 2, 3, 4].map((o) => {
            const active = weekOffset === o;
            return (
              <button
                key={o}
                onClick={() => setWeekOffset(o)}
                className={`shrink-0 h-9 px-3.5 rounded-xl text-[12px] font-bold transition ${
                  active ? "bg-ink text-white" : "text-ink-soft hover:bg-white"
                }`}
              >
                {WEEK_LABELS[o]}
              </button>
            );
          })}
        </div>
        <button
          onClick={() => setWeekOffset((o) => Math.min(4, o + 1))}
          disabled={weekOffset >= 4}
          className="h-9 w-9 rounded-xl grid place-items-center text-ink-soft hover:bg-white disabled:opacity-30"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
      <p className="mt-2 text-center text-[12px] font-bold text-ink tabular-nums">
        {getWeekLabel(weekOffset)}
      </p>

      {/* Pending responses (left half) + Activity feed (right half) */}
      <div className="mt-6 grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div id="tour-pending-card" className="rounded-2xl border border-border bg-white overflow-hidden">
          {requestSentAt == null ? (
            <>
              <div className="flex items-center gap-2 px-5 py-3.5 border-b border-border bg-surface-muted">
                <UserRoundSearch className="h-4 w-4 shrink-0 text-ink" />
                <span className="text-[13px] font-black text-ink">미응답 회원</span>
              </div>
              <div className="px-5 py-8 flex flex-col items-center justify-center gap-1.5 text-center">
                <p className="text-[12px] text-muted-foreground leading-relaxed inline-flex items-start gap-1.5 justify-center">
                  <OctagonAlert className="h-3.5 w-3.5 shrink-0 mt-0.5 text-muted-foreground" />
                  <span>
                    아직 요청을 보내지 않았어요.
                    <br />먼저 요청을 보내야 학생들의 응답 현황을 볼 수 있어요.
                  </span>
                </p>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2 px-5 py-3.5 border-b border-border bg-surface-muted">
                <div className="flex items-center gap-2">
                  <UserRoundSearch className="h-4 w-4 shrink-0 text-ink" />
                  <span className="text-[13px] font-black text-ink">미응답 회원</span>
                  <span className="text-[12px] font-bold text-destructive tabular-nums">
                    {halfPending.length}명
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {halfPending.length > PENDING_PAGE && (
                    <div className="flex items-center gap-1">
                      <span className="text-[11px] font-bold text-ink-soft tabular-nums">
                        {Math.min(pendingPage, pendingMaxPage) + 1}/{pendingMaxPage + 1}
                      </span>
                      <button
                        onClick={() => setPendingPage((p) => Math.max(0, p - 1))}
                        disabled={pendingPage <= 0}
                        className="h-7 w-7 rounded-lg grid place-items-center bg-white border border-border text-ink-soft hover:bg-muted disabled:opacity-30"
                      >
                        <ChevronUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => setPendingPage((p) => Math.min(pendingMaxPage, p + 1))}
                        disabled={pendingPage >= pendingMaxPage}
                        className="h-7 w-7 rounded-lg grid place-items-center bg-white border border-border text-ink-soft hover:bg-muted disabled:opacity-30"
                      >
                        <ChevronDown className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                  <button
                    onClick={() =>
                      openInvite(
                        "pt",
                        halfPending.map((s) => s.name),
                      )
                    }
                    className="h-9 px-3.5 rounded-full bg-[#FEE500] text-[#191600] text-[12px] font-extrabold inline-flex items-center gap-1.5 hover:brightness-95"
                  >
                    <MessageCircle className="h-3.5 w-3.5 fill-[#191600]" /> 전체 재알림
                  </button>
                </div>
              </div>
              <ul className="divide-y divide-border">
                {pendingSlice.map((s) => (
                  <li key={s.name} className="flex items-center justify-between gap-3 px-5 py-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="h-8 w-8 rounded-full bg-surface-muted grid place-items-center font-black text-[12px] text-ink shrink-0">
                        {s.name[0]}
                      </div>
                      <div className="min-w-0">
                        <p className="text-[13px] font-bold text-ink">
                          <RosterMemberName name={s.name} profileName={s.profileName} /> {s.isOt && <OtChip />}
                        </p>
                        <p className="text-[11px] text-ink-soft">
                          최근 PT {s.lastPT} · 잔여{" "}
                          <span className={!s.isOt && s.remaining <= 5 ? "text-destructive font-bold" : ""}>
                            {s.remaining}회
                          </span>
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={() => setNotifyConfirm({ name: s.name, scope: "remind" })}
                      className="h-8 px-3 rounded-full bg-[#FEE500] text-[#191600] text-[11px] font-extrabold inline-flex items-center gap-1 hover:brightness-95 shrink-0"
                    >
                      <MessageCircle className="h-3 w-3 fill-[#191600]" /> 재알림
                    </button>
                  </li>
                ))}
                {halfPending.length === 0 && (
                  <li className="px-5 py-7 flex items-center justify-center gap-2 text-[12px] text-muted-foreground">
                    <UserRoundSearch className="h-4 w-4 text-muted-foreground" /> 응답 대기 중인
                    회원이 없습니다.
                  </li>
                )}
              </ul>

              {newlyAddedStudents.length > 0 && (
                <>
                  <div className="flex items-center justify-between gap-2 px-5 py-3.5 border-t border-b border-border bg-amber-50">
                    <div className="flex items-center gap-2">
                      <UserPlus className="h-4 w-4 shrink-0 text-amber-700" />
                      <span className="text-[13px] font-black text-amber-700">신규 추가 회원</span>
                      <span className="text-[12px] font-bold text-amber-700 tabular-nums">
                        {newlyAddedStudents.length}명
                      </span>
                    </div>
                    {newlyAddedStudents.length > NEW_STUDENT_PAGE && (
                      <div className="flex items-center gap-1">
                        <span className="text-[11px] font-bold text-amber-700 tabular-nums">
                          {Math.min(newStudentPage, newStudentMaxPage) + 1}/{newStudentMaxPage + 1}
                        </span>
                        <button
                          onClick={() => setNewStudentPage((p) => Math.max(0, p - 1))}
                          disabled={newStudentPage <= 0}
                          className="h-7 w-7 rounded-lg grid place-items-center bg-white border border-amber-200 text-amber-700 hover:bg-amber-100 disabled:opacity-30"
                        >
                          <ChevronUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => setNewStudentPage((p) => Math.min(newStudentMaxPage, p + 1))}
                          disabled={newStudentPage >= newStudentMaxPage}
                          className="h-7 w-7 rounded-lg grid place-items-center bg-white border border-amber-200 text-amber-700 hover:bg-amber-100 disabled:opacity-30"
                        >
                          <ChevronDown className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                  <ul className="divide-y divide-border">
                    {newStudentSlice.map((s) => (
                      <li key={s.name} className="flex items-center justify-between gap-3 px-5 py-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="h-8 w-8 rounded-full bg-surface-muted grid place-items-center font-black text-[12px] text-ink shrink-0">
                            {s.name[0]}
                          </div>
                          <div className="min-w-0">
                            <p className="text-[13px] font-bold text-ink"><RosterMemberName name={s.name} profileName={s.profileName} /></p>
                            <p className="text-[11px] text-ink-soft">
                              등록 {s.joinedAt} · 아직 요청을 보내지 않았어요
                            </p>
                          </div>
                        </div>
                        <button
                          onClick={() =>
                            setNotifyConfirm({ name: s.name, scope: "new_student", rosterId: s.rosterId })
                          }
                          className="h-8 px-3 rounded-full bg-[#FEE500] text-[#191600] text-[11px] font-extrabold inline-flex items-center gap-1 hover:brightness-95 shrink-0"
                        >
                          <MessageCircle className="h-3 w-3 fill-[#191600]" /> 알림 보내기
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </>
          )}
        </div>

        {/* Activity feed (paginated) */}
        <div id="tour-activity-card" className="rounded-2xl border border-border bg-white overflow-hidden flex flex-col">
          <div className="flex items-center justify-between gap-2 px-5 py-3.5 border-b border-border bg-surface-muted">
            <div className="flex items-center gap-1.5">
              <Activity className="h-3.5 w-3.5 text-ink" />
              <span className="text-[13px] font-black text-ink">최근 활동</span>
            </div>
            <div className="flex items-center gap-1">
              <span className="text-[11px] font-bold text-ink-soft tabular-nums">
                {actPage + 1}/{actMaxPage + 1}
              </span>
              <button
                onClick={() => setActPage((p) => Math.max(0, p - 1))}
                disabled={actPage <= 0}
                className="h-7 w-7 rounded-lg grid place-items-center bg-white border border-border text-ink-soft hover:bg-muted disabled:opacity-30"
              >
                <ChevronUp className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => setActPage((p) => Math.min(actMaxPage, p + 1))}
                disabled={actPage >= actMaxPage}
                className="h-7 w-7 rounded-lg grid place-items-center bg-white border border-border text-ink-soft hover:bg-muted disabled:opacity-30"
              >
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          <ul className="divide-y divide-border flex-1">
            {activitySlice.map((a, i) => (
              <li
                key={`${actPage}-${i}`}
                className="px-5 py-3 flex items-start justify-between gap-3"
              >
                <div className="min-w-0">
                  {a.kind === "pick" && (
                    <p className="text-[12.5px] text-ink leading-snug">
                      <b className="font-extrabold">{a.who}</b>님이{" "}
                      <b className="text-blue-600">가능 시간 {a.count}개를 선택</b>했습니다
                      {a.isEdit && <span className="text-ink-soft"> (수정 제출)</span>}
                    </p>
                  )}
                  {a.kind === "unavailable" && (
                    <p className="text-[12.5px] text-ink leading-snug">
                      <b className="font-extrabold">{a.who}</b>님이{" "}
                      <b className="text-destructive">이번 주 PT 불가</b>로 응답했습니다
                      {a.isEdit && <span className="text-ink-soft"> (수정 제출)</span>}
                    </p>
                  )}
                  {a.kind === "confirm" && (
                    <p className="text-[12.5px] text-ink leading-snug">
                      학생 {a.count}명에게{" "}
                      <b className="text-emerald-600 font-extrabold">확정 알림</b>을 보냈습니다
                    </p>
                  )}
                  {a.kind === "request" && (
                    <p className="text-[12.5px] text-ink leading-snug">
                      학생 {a.count}명에게{" "}
                      <b className="text-violet-600 font-extrabold">이번 주 가능 시간 요청</b>을
                      보냈습니다
                    </p>
                  )}
                  {a.kind === "manual" && (
                    <p className="text-[12.5px] text-ink leading-snug">
                      <b className="font-extrabold">{a.who}</b>님의 일정을{" "}
                      <b className="text-orange-600 font-extrabold">수동 조정 및 확정</b>
                      <span className="text-ink-soft">
                        {" "}
                        ({a.day} {formatClock(a.start)})
                      </span>
                    </p>
                  )}
                  {a.kind === "reschedule" && (
                    <p className="text-[12.5px] text-ink leading-snug">
                      <b className="font-extrabold">{a.who}</b>님의{" "}
                      <b className="text-orange-600 font-extrabold">확정된 일정을 변경</b>
                      <span className="text-ink-soft">
                        {" "}
                        ({a.fromDay} {formatClock(a.fromStart)} → {a.toDay} {formatClock(a.toStart)})
                      </span>
                    </p>
                  )}
                  {a.kind === "cancel_confirmed" && (
                    <p className="text-[12.5px] text-ink leading-snug">
                      <b className="font-extrabold">{a.who}</b>님의{" "}
                      <b className="text-destructive">확정된 일정을 취소</b>했습니다
                      <span className="text-ink-soft">
                        {" "}
                        ({a.day} {formatClock(a.start)})
                      </span>
                    </p>
                  )}
                  {a.kind === "completed" && (
                    <p className="text-[12.5px] text-ink leading-snug">
                      <b className="font-extrabold">{a.who}</b>님의{" "}
                      <b className="text-primary">{a.sessionNo}번째</b> PT 수업이 종료되었습니다{" "}
                      <span className="text-ink-soft">(남은 횟수: {a.remaining}회)</span>
                    </p>
                  )}
                  {a.kind === "cancelled" && (
                    <p className="text-[12.5px] text-ink leading-snug">
                      <b className="font-extrabold">{a.who}</b>님이{" "}
                      <b className="text-destructive">{a.sessionNo}회차 PT를 당일 취소</b>했습니다
                    </p>
                  )}
                  <p className="mt-0.5 text-[11px] text-ink-soft">{a.when}</p>
                </div>
                {a.kind === "completed" &&
                  (a.note?.trim() ? (
                    <button
                      onClick={() => setViewMemoFor({ name: a.who, sessionNo: a.sessionNo, note: a.note! })}
                      className="shrink-0 h-8 px-3 rounded-full bg-primary/10 text-primary text-[11px] font-extrabold hover:bg-primary/15"
                    >
                      메모 등록 완료
                    </button>
                  ) : (
                    <button
                      onClick={() =>
                        setMemoFor({ name: a.who, sessionNo: a.sessionNo, sessionId: a.sessionId })
                      }
                      className="shrink-0 h-8 px-3 rounded-full bg-ink text-white text-[11px] font-extrabold hover:brightness-110"
                    >
                      메모 남기기
                    </button>
                  ))}
              </li>
            ))}
            {activitySlice.length === 0 && (
              <li className="px-5 py-7 flex items-center justify-center gap-2 text-[12px] text-muted-foreground">
                <Inbox className="h-4 w-4 text-muted-foreground" /> 아직 표시할 최근 활동이
                없습니다.
              </li>
            )}
          </ul>
        </div>
      </div>

      {/* PickGymPT recommended schedule */}
      <div className="mt-4 rounded-2xl bg-ink text-white p-5 sm:p-6 relative overflow-hidden">
        <div className="absolute -right-10 -top-10 h-44 w-44 rounded-full bg-primary/40 blur-3xl" />
        <div className="relative flex items-start justify-between gap-3 flex-wrap">
          <div>
            <span className="chip bg-white/10 text-white">
              <Sparkles className="h-3 w-3" /> 픽짐피티 추천 최적 시간표
            </span>
            <h3 className="mt-2 text-[20px] sm:text-[22px] font-black leading-tight">
              학생 {respondedCount}명 중{" "}
              <span className="text-primary">{AI_RESULT_INIT.length}명 자동 배정</span>
              <span className="text-white/60 font-bold text-[14px]">
                {" "}
                · 배정률 {assignmentRate}%
              </span>
            </h3>
          </div>
        </div>

        {AI_UNASSIGNED.length > 0 && (
          <div className="relative mt-4 rounded-xl bg-destructive/15 border border-destructive/30 px-4 py-3">
            <div className="flex items-center gap-2">
              <Ban className="h-3.5 w-3.5 text-[#FF8A8A]" />
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#FFB4B4]">
                조율 불가 · {AI_UNASSIGNED.length}명
              </p>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {AI_UNASSIGNED.map((u) => (
                <span
                  key={u.name}
                  className="inline-flex items-center gap-1.5 pl-1 pr-2.5 h-7 rounded-full bg-white/10 text-white text-[11px] font-bold"
                >
                  <span className="h-5 w-5 rounded-full bg-white/20 grid place-items-center text-[10px]">
                    {u.name[0]}
                  </span>
                  {u.name}
                  {studentByName.get(u.name)?.isOt && <OtChip />}
                  <span className="text-white/50 font-medium">· {u.reason}</span>
                </span>
              ))}
            </div>
            <p className="mt-2 text-[11px] text-white/60">
              아래 ‘학생 응답’에서 일정 조정으로 직접 배정해 주세요.
            </p>
          </div>
        )}

        <div className="relative mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2">
          {assignments.map((a, i) => (
            <div
              key={i}
              className={`rounded-xl bg-white/5 border border-white/10 px-2 py-2.5 sm:px-3 items-center justify-between gap-1.5 min-w-0 ${
                !assignmentsExpanded && i > 0 ? "hidden sm:flex" : "flex"
              }`}
            >
              <div className="min-w-0">
                <p
                  className="font-bold uppercase tracking-wider text-white/50 whitespace-nowrap"
                  style={{ fontSize: "clamp(8px, 2vw, 10px)" }}
                >
                  {a.day}요일
                  {a.method === "manual" && (
                    <span className="ml-1 text-red-400 font-extrabold">· 수동</span>
                  )}
                </p>
                <p className="text-[15px] font-black tabular-nums whitespace-nowrap">
                  {formatClockRange(a.start, a.minutes)}
                </p>
              </div>
              <StudentNameBadge
                name={a.name}
                avatarUrl={studentByName.get(a.name)?.avatarUrl}
              />
            </div>
          ))}
        </div>
        {assignments.length > 1 && (
          <button
            type="button"
            onClick={() => setAssignmentsExpanded((value) => !value)}
            className="relative mt-2 inline-flex h-8 w-full items-center justify-center rounded-full border border-white/15 bg-white/5 text-[11px] font-extrabold text-white/80 sm:hidden"
          >
            {assignmentsExpanded
              ? "\uC811\uAE30"
              : `+${assignments.length - 1}\uAC74 \uB354 \uBCF4\uAE30`}
          </button>
        )}

        <div className="relative -mx-5 mt-3 overflow-hidden border-y border-white/10 bg-white/[0.03] [--time-col:30px] sm:mx-0 sm:rounded-xl sm:border-x sm:[--time-col:36px]">
          {todayIndex >= 0 && (
            <div
              className="pointer-events-none absolute inset-y-0 z-10 rounded-sm border-2 border-primary/80 bg-primary/5"
              style={{
                left: `calc(var(--time-col) + ((100% - var(--time-col)) / 7) * ${todayIndex})`,
                width: "calc((100% - var(--time-col)) / 7)",
              }}
            />
          )}
          <div className="relative z-20 grid grid-cols-[30px_repeat(7,minmax(0,1fr))] bg-white/5 border-b border-white/10 sm:grid-cols-[36px_repeat(7,minmax(0,1fr))]">
            <div className="p-1.5 text-[12px] text-white/50 font-bold text-center">시간</div>
            {DAYS.map((d, i) => (
              <div key={d} className="p-1.5 text-[13px] text-white/90">
                <DayHeaderLabel day={d} date={weekDates[i]} i={i} dark />
              </div>
            ))}
          </div>
          <div className="relative z-20 grid grid-cols-[30px_repeat(7,minmax(0,1fr))] sm:grid-cols-[36px_repeat(7,minmax(0,1fr))]">
            {HOURS.map((h) => {
              const hasAny = DAYS.some((d) => assignments.some((a) => slotKeyOf(a) === `${d}-${h}`));
              if (!hasAny) return null;
              return (
                <React.Fragment key={h}>
                  <div className="border-b border-white/10 bg-white/5 grid place-items-center text-[12px] font-bold text-white/50 tabular-nums">
                    {String(h).padStart(2, "0")}
                  </div>
                  {DAYS.map((d) => {
                    const cell = assignments.filter((x) => slotKeyOf(x) === `${d}-${h}`);
                    return (
                      <div
                        key={`${d}-${h}`}
                        className="flex min-h-9 min-w-0 flex-col items-center justify-center gap-0.5 border-b border-l border-white/10 px-0.5 py-1 text-[10px] font-extrabold"
                      >
                        {cell.map((a) => (
                          <React.Fragment key={a.name}>
                            {a.start % 60 !== 0 && (
                              <span className="text-[8px] leading-none text-white/60 tabular-nums sm:text-[9px]">
                                {formatClock(a.start)}
                              </span>
                            )}
                            <StudentNameBadge
                              name={a.name}
                              avatarUrl={studentByName.get(a.name)?.avatarUrl}
                              compact
                            />
                          </React.Fragment>
                        ))}
                      </div>
                    );
                  })}
                </React.Fragment>
              );
            })}
          </div>
        </div>

        {stats.unavailable > 0 && (
          <div className="relative mt-3 rounded-xl bg-white/5 border border-white/10 px-4 py-3">
            <div className="flex items-center gap-2">
              <Ban className="h-3.5 w-3.5 text-[#FFB4B4] shrink-0" />
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#FFB4B4]">
                이번 주 불가 · {stats.unavailable}명
              </p>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {STUDENTS.filter((student) => student.status === "불가").map((student) => (
                <span
                  key={student.name}
                  className="inline-flex items-center gap-1.5 pl-1 pr-2.5 h-7 rounded-full bg-white/10 text-white text-[11px] font-bold"
                >
                  <span className="h-5 w-5 rounded-full bg-white/20 grid place-items-center text-[10px]">
                    {student.name[0]}
                  </span>
                  {student.name}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* SECTION 1 — Calendar */}
      <section id="schedule-demand-grid" className="mt-8">
        <SectionHeader
          index="01"
          title="학생 선택 현황 + 안되는 시간 닫기"
          subtitle={
            requestSentAt == null
              ? "요청 전에는 셀을 눌러 안되는 시간을 자유롭게 닫을 수 있어요."
              : closeEditMode
                ? "시간 막기 모드입니다. 변경할 셀을 고른 뒤 하단에서 저장하세요."
                : "학생 이름이 모인 셀을 누르면 선택한 회원 전체를 확인할 수 있어요."
          }
        />

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[12px] font-semibold text-ink/60">
            <span className="inline-flex items-center gap-2">
              비어 있음
              <span className="flex gap-1" aria-hidden>
                <span className="h-3.5 w-3.5 rounded-[4px] bg-[#f4f4f6]" />
                <span className="heat-1 h-3.5 w-3.5 rounded-[4px]" />
                <span className="heat-2 h-3.5 w-3.5 rounded-[4px]" />
                <span className="heat-3 h-3.5 w-3.5 rounded-[4px]" />
                <span className="heat-4 h-3.5 w-3.5 rounded-[4px]" />
              </span>
              많이 고름
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="grid h-3.5 w-3.5 place-items-center rounded-[4px] border border-dashed border-ink/25 bg-white">
                <Lock className="h-2 w-2 text-ink/40" />
              </span>
              닫힌 시간
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setHoursDraft({ start: bookingStartHour, end: bookingEndHour });
              setHoursOpen(true);
            }}
            disabled={!scheduleTrainerId}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-surface-muted/80 px-3.5 text-[12.5px] font-bold text-ink hover:bg-surface-muted disabled:opacity-40"
          >
            <Clock3 className="h-3.5 w-3.5" />
            운영 시간 {String(bookingStartHour).padStart(2, "0")}:00–{String(bookingEndHour).padStart(2, "0")}:00
          </button>
        </div>

        <div className={`-mx-3 mt-5 sm:mx-0 ${pendingClose.size > 0 ? "pb-28" : ""}`}>
          <div className="grid grid-cols-[26px_repeat(7,minmax(0,1fr))] gap-1 pb-2.5 sm:grid-cols-[44px_repeat(7,minmax(0,1fr))] sm:gap-1.5">
            <div />
            {DAYS.map((d, i) => {
              const isToday = i === todayIndex;
              const tone = i === 5 ? "text-blue-600" : i === 6 ? "text-red-600" : "";
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => closeDay(d)}
                  disabled={requestSentAt != null && !closeEditMode}
                  className="rounded-xl py-1 text-center leading-tight transition enabled:hover:bg-surface-muted disabled:cursor-default"
                  title="이 요일 전체 닫기/열기 토글"
                >
                  <p className={`text-[12px] font-semibold ${isToday ? "text-primary" : tone || "text-ink/60"}`}>{d}</p>
                  <p
                    className={`mx-auto mt-1 grid h-7 w-7 place-items-center rounded-full text-[15px] font-extrabold tabular-nums sm:h-8 sm:w-8 sm:text-[17px] ${
                      isToday ? "bg-primary text-white" : tone || "text-ink"
                    }`}
                  >
                    {weekDates[i].getDate()}
                  </p>
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-[26px_repeat(7,minmax(0,1fr))] gap-1 sm:grid-cols-[44px_repeat(7,minmax(0,1fr))] sm:gap-1.5">
            {visibleHours.map((h) => (
              <React.Fragment key={h}>
                <button
                  type="button"
                  onClick={() => closeHour(h)}
                  disabled={requestSentAt != null && !closeEditMode}
                  className="flex items-center justify-center rounded-lg text-[12px] font-semibold tabular-nums text-ink/60 transition enabled:hover:bg-surface-muted disabled:cursor-default sm:text-[13px]"
                  title="이 시간 전체 닫기/열기 토글"
                >
                  {h}
                  <span className="sr-only sm:not-sr-only">시</span>
                </button>
                {DAYS.map((d, dayIndex) => {
                  const key = `${d}-${h}`;
                  const picks = PICKS[key] ?? [];
                  const isOutOfRange =
                    h < bookingStartHour || h >= bookingEndHour || defaultClosedSlots.has(`${dayIndex}-${h}`);
                  const isClosed = isOutOfRange || closed.has(key);
                  const isPending = pendingClose.has(key);
                  const lvl = heatLevel(picks.length);
                  const willBeClosed = isClosed !== isPending; // XOR
                  const editable = requestSentAt == null || closeEditMode;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        if (isOutOfRange) return;
                        if (!editable) {
                          if (picks.length > 0) setSlotDetail({ label: `${d}요일 ${String(h).padStart(2, "0")}시`, names: picks });
                          return;
                        }
                        toggleCellPending(key);
                      }}
                      title={picks.length ? picks.join(", ") : "선택한 학생 없음"}
                      className={`group relative min-h-[52px] overflow-hidden rounded-[10px] transition sm:min-h-[56px] sm:rounded-[12px]
                        ${willBeClosed ? "border border-dashed border-ink/20 bg-white" : lvl === 0 ? "bg-[#f4f4f6]" : `heat-${lvl}`}
                        ${isPending ? "ring-2 ring-ink ring-inset" : ""}
                        ${editable && !isOutOfRange ? "hover:ring-2 hover:ring-inset hover:ring-primary/50 active:scale-[0.97]" : picks.length > 0 ? "cursor-pointer hover:brightness-[0.97]" : "cursor-default"}
                      `}
                    >
                      {willBeClosed ? (
                        <Lock className="absolute inset-0 m-auto h-3.5 w-3.5 text-ink/30" />
                      ) : picks.length > 0 ? (
                        <span className="flex min-h-[52px] flex-wrap content-center items-center justify-center gap-0.5 p-0.5 sm:min-h-[56px] sm:gap-1 sm:p-1">
                          {picks.slice(0, 2).map((name, index) => (
                            <span key={name} className={index === 1 ? "hidden min-w-0 max-w-full sm:block" : "min-w-0 max-w-full"}>
                              <StudentNameBadge
                                name={name}
                                avatarUrl={studentByName.get(name)?.avatarUrl}
                                compact
                                tone={lvl >= 4 ? "heat" : "light"}
                              />
                            </span>
                          ))}
                          {picks.length > 1 && (
                            <span
                              className={`text-[9px] font-extrabold leading-tight sm:hidden ${lvl >= 4 ? "text-white" : "text-ink"}`}
                            >
                              +{picks.length - 1}명
                            </span>
                          )}
                          {picks.length > 2 && (
                            <span
                              className={`hidden text-[11px] font-extrabold leading-tight sm:inline ${lvl >= 4 ? "text-white" : "text-ink"}`}
                            >
                              +{picks.length - 2}명
                            </span>
                          )}
                        </span>
                      ) : null}
                      {isPending && (
                        <span className="absolute right-1 top-1 grid h-4 place-items-center rounded bg-ink px-1 text-[8px] font-extrabold text-white">
                          {isClosed ? "열기" : "닫기"}
                        </span>
                      )}
                    </button>
                  );
                })}
              </React.Fragment>
            ))}
          </div>
        </div>

        {/* 운영 시간 — same setting as the booking page */}
        <Dialog open={hoursOpen} onOpenChange={setHoursOpen}>
          <DialogContent className="max-w-[420px]">
            <DialogHeader>
              <DialogTitle>운영 시간</DialogTitle>
              <DialogDescription>
                설정한 시간 바깥은 시간표에 보이지 않아요. 예약 화면의 운영 시간과 같은 설정이에요.
                {requestSentAt != null && " 이미 요청을 보낸 이번 주는 그대로이고, 새로 보내는 요청부터 적용돼요."}
              </DialogDescription>
            </DialogHeader>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-[13px] font-bold text-ink/65">시작 시간</span>
                <select
                  value={hoursDraft.start}
                  onChange={(e) => setHoursDraft((p) => ({ ...p, start: Number(e.target.value) }))}
                  className="mt-1.5 h-11 w-full rounded-xl bg-surface-muted/70 px-3 text-[15px] font-bold text-ink outline-none focus:bg-white focus:ring-2 focus:ring-primary"
                >
                  {HOURS.map((h) => (
                    <option key={h} value={h}>
                      {String(h).padStart(2, "0")}:00
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-[13px] font-bold text-ink/65">마지막 시간</span>
                <select
                  value={hoursDraft.end}
                  onChange={(e) => setHoursDraft((p) => ({ ...p, end: Number(e.target.value) }))}
                  className="mt-1.5 h-11 w-full rounded-xl bg-surface-muted/70 px-3 text-[15px] font-bold text-ink outline-none focus:bg-white focus:ring-2 focus:ring-primary"
                >
                  {[...HOURS, 24].map((h) => (
                    <option key={h} value={h}>
                      {h === 24 ? "24:00" : `${String(h).padStart(2, "0")}:00`}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <DialogFooter>
              <button
                type="button"
                onClick={() => setHoursOpen(false)}
                className="h-10 rounded-full bg-surface-muted/70 px-4 text-[12px] font-bold"
              >
                취소
              </button>
              <button
                type="button"
                onClick={saveHours}
                disabled={hoursSaving}
                className="h-10 rounded-full bg-primary px-4 text-[12px] font-extrabold text-white shadow-pop disabled:opacity-40"
              >
                {hoursSaving ? "저장 중..." : "저장"}
              </button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </section>

      {/* SECTION 2 — Student responses */}
      <section className="mt-10">
        <SectionHeader
          index="02"
          title="학생 응답"
          subtitle={`${stats.responded} / ${stats.total}명 응답 완료`}
        />

        {/* Desktop table */}
        <div className="mt-4 rounded-2xl border border-border overflow-x-auto hidden md:block">
          <table className="w-full min-w-[940px] text-[13px]">
            <thead className="bg-surface-muted">
              <tr className="text-[11px] font-bold uppercase text-ink-soft [&>th]:whitespace-nowrap">
                <th className="px-4 py-3 text-left">회원</th>
                <th className="px-2 py-3 text-center">등록일</th>
                <th className="px-2 py-3 text-center">최근 PT</th>
                <th className="px-2 py-3 text-center">남은 횟수</th>
                <th className="px-2 py-3 text-center">상태</th>
                <th className="px-3 py-3 text-left">선택한 시간</th>
                <th className="px-2 py-3 text-center">최종 확정</th>
                <th className="px-2 py-3 text-center">확정 알림</th>
                <th className="px-2 py-3 text-center">조정</th>
              </tr>
            </thead>
            <tbody>
              {STUDENTS.map((s) => (
                <tr
                  key={s.name}
                  className={`border-t border-border align-middle ${
                    s.status === "미가입" ? "bg-surface-muted/60 text-muted-foreground" : ""
                  }`}
                >
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <MemberAvatar student={s} />
                      <div className="min-w-0 leading-tight">
                        <p className="flex items-center whitespace-nowrap font-bold text-ink text-[13px]">
                          <span className="truncate" title={s.name}>{s.name}</span>
                          {s.isOt && <OtChip />}
                        </p>
                        {s.profileName && s.profileName !== s.name && (
                          <p
                            className="mt-0.5 max-w-[150px] truncate text-[10.5px] font-semibold text-muted-foreground"
                            title="회원이 직접 설정한 이름"
                          >
                            회원 설정 · {s.profileName}
                          </p>
                        )}
                        <MemberNote note={s.note} />
                      </div>
                    </div>
                  </td>
                  <td className="px-2 py-3 text-center text-[12px] text-ink-soft tabular-nums whitespace-nowrap">
                    {s.joinedAt}
                  </td>
                  <td className="px-2 py-3 text-center text-ink-soft tabular-nums whitespace-nowrap">
                    {s.lastPT}
                  </td>
                  <td className="px-2 py-3 text-center tabular-nums whitespace-nowrap">
                    <span
                      className={`font-extrabold ${!s.isOt && s.remaining <= 5 ? "text-destructive" : "text-ink"}`}
                    >
                      {s.remaining}
                    </span>
                    <span className="text-muted-foreground"> / {s.total}회</span>
                  </td>
                  <td className="px-2 py-3 text-center whitespace-nowrap">
                    <StatusBadge s={s.status} />
                  </td>
                  <td className="px-3 py-3 text-ink-soft">
                    {s.picks.length === 0 ? (
                      <span className="text-muted-foreground">—</span>
                    ) : (
                      <div className="flex max-w-[290px] flex-wrap gap-1.5">
                        {sortPickLabels(s.picks).map((p) => (
                          <PickChip key={p} label={p} />
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="px-2 py-3 text-center whitespace-nowrap">
                    {(() => {
                      const a = assignments.find((x) => x.name === s.name);
                      if (!a) return <span className="text-muted-foreground">—</span>;
                      const method =
                        a.method === "manual"
                          ? { bg: "#FFF3E0", fg: "#F57C00", label: "수동" }
                          : { bg: "#EEF2FF", fg: "#4F46E5", label: "자동" };
                      return (
                        <div className="inline-flex flex-col items-center gap-1">
                          <span
                            style={{ color: "#111827" }}
                            className="font-extrabold text-[12px] tabular-nums"
                          >
                            {a.day} {formatClockRange(a.start, a.minutes)}
                          </span>
                          <span
                            style={{ backgroundColor: method.bg, color: method.fg }}
                            className="chip text-[10px] font-extrabold"
                          >
                            {method.label}
                          </span>
                        </div>
                      );
                    })()}
                  </td>
                  <td className="px-2 py-3 text-center text-ink-soft tabular-nums whitespace-nowrap">
                    {(() => {
                      if (bumpedNames.has(s.name)) {
                        return (
                          <span
                            className="inline-block max-w-[150px] whitespace-normal rounded-lg bg-destructive/10 px-2 py-1 text-[10.5px] font-extrabold leading-snug text-destructive"
                            title="다른 학생을 이 시간으로 옮기면서 확정이 풀렸어요. 학생은 아직 확정된 줄 알아요."
                          >
                            확정 풀림 · 다시 알려주세요
                          </span>
                        );
                      }
                      const sentAt = formatMessageSentAt(confirmedMessageAtByName[s.name]);
                      if (!sentAt || !confirmedStudentNames.has(s.name)) {
                        return <span className="text-muted-foreground">—</span>;
                      }
                      return sentAt;
                    })()}
                  </td>
                  <td className="px-2 py-3 text-center">
                    <button
                      onClick={() => openEdit(s)}
                      className="h-8 w-8 rounded-full bg-ink text-white inline-flex items-center justify-center hover:brightness-110"
                      title="수동 일정 조정"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Mobile card list */}
        <div className="mt-4 grid gap-2 md:hidden">
          {STUDENTS.map((s) => (
            <div
              key={s.name}
              className={`rounded-xl border border-border p-3 ${
                s.status === "미가입" ? "bg-surface-muted/60 text-muted-foreground" : "bg-white"
              }`}
            >
              <div className="flex items-start gap-2.5">
                {s.avatarUrl ? (
                  <img
                    src={s.avatarUrl}
                    alt=""
                    className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-border"
                  />
                ) : (
                  <div className="h-9 w-9 rounded-full bg-surface-muted grid place-items-center font-black text-[12px] text-ink shrink-0">
                    {s.name[0]}
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-bold text-ink text-[13.5px] truncate" title={s.note || undefined}>
                      <RosterMemberName name={s.name} profileName={s.profileName} />
                      {s.isOt && <OtChip />}
                      {s.note && (
                        <span className="ml-1.5 text-[10.5px] font-semibold text-ink-soft">{s.note}</span>
                      )}
                    </p>
                    <StatusBadge s={s.status} />
                  </div>
                  <p className="text-[10.5px] text-muted-foreground/80 tabular-nums mt-0.5">
                    등록 {s.joinedAt} · 최근 PT {s.lastPT}
                  </p>
                  <p className="text-[12px] tabular-nums mt-1">
                    <span
                      className={`font-extrabold ${!s.isOt && s.remaining <= 5 ? "text-destructive" : "text-ink"}`}
                    >
                      {s.remaining}
                    </span>
                    <span className="text-muted-foreground"> / {s.total}회</span>
                  </p>
                  {s.picks.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {sortPickLabels(s.picks).map((p) => (
                        <PickChip key={p} label={p} />
                      ))}
                    </div>
                  )}
                  {(() => {
                    const a = assignments.find((x) => x.name === s.name);
                    if (!a) return null;
                    const method =
                      a.method === "manual"
                        ? { bg: "#FFF3E0", fg: "#F57C00", label: "수동" }
                        : { bg: "#EEF2FF", fg: "#4F46E5", label: "자동" };
                    return (
                      <p className="mt-1.5 text-[11px] font-bold" style={{ color: "#111827" }}>
                        최종 확정 {a.day} {formatClockRange(a.start, a.minutes)}{" "}
                        <span
                          style={{ backgroundColor: method.bg, color: method.fg }}
                          className="chip text-[10px] ml-1 font-extrabold"
                        >
                          {method.label}
                        </span>
                      </p>
                    );
                  })()}
                  {bumpedNames.has(s.name) && (
                    <p className="mt-1 rounded-lg bg-destructive/10 px-2 py-1 text-[10.5px] font-extrabold text-destructive">
                      확정이 풀렸어요 · 학생은 아직 확정된 줄 알아요. 다시 배정하고 알려주세요.
                    </p>
                  )}
                  {confirmedStudentNames.has(s.name) &&
                    confirmedMessageAtByName[s.name] && (
                      <p className="mt-1 text-[10.5px] font-bold text-emerald-700 tabular-nums">
                        확정 메시지 {formatMessageSentAt(confirmedMessageAtByName[s.name])}
                      </p>
                    )}
                  <div className="mt-2 flex items-center gap-1.5">
                    <button
                      onClick={() => openEdit(s)}
                      className="flex-1 h-8 rounded-full bg-ink text-white text-[11px] font-extrabold inline-flex items-center justify-center gap-1"
                    >
                      <Pencil className="h-3 w-3" /> 일정 조정
                    </button>
                    <button
                      onClick={() => setNotifyConfirm({ name: s.name, scope: "individual" })}
                      className="h-8 px-3 rounded-full bg-[#FEE500] text-[#191600] text-[11px] font-extrabold inline-flex items-center gap-1"
                    >
                      <MessageCircle className="h-3 w-3 fill-[#191600]" /> 카톡
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Edit panel — right-side Sheet (notion-like) */}
      <Sheet
        open={!!editing}
        onOpenChange={(v) => {
          if (!v) {
            setEditing(null);
            setActiveName(null);
            setPendingMove(null);
          }
        }}
      >
        <SheetContent side="right" className="w-[88vw] sm:!max-w-[50vw] overflow-y-auto">
          <SheetHeader>
            <span className="inline-flex w-fit chip bg-primary/10 text-primary">
              <Pencil className="h-3 w-3" /> 일정 조정
            </span>
            <SheetTitle className="text-[20px] font-black leading-tight">
              픽짐피티 추천 최적 시간표 · 수동 조정
            </SheetTitle>
            <SheetDescription>
              배정된 회원을 클릭한 뒤, 옮기고 싶은 칸을 누르세요.{" "}
              칸 아래 파란 표시로 회원이 고른 10분 구간을 확인할 수 있어요.
            </SheetDescription>
          </SheetHeader>

          <div className="mt-5 space-y-4">
            {(() => {
              const active = STUDENTS.find((s) => s.name === activeName);
              const wishCells = new Set(active?.cells);
              const cellsByKey = new Map<string, Assignment[]>();
              for (const a of assignments) {
                cellsByKey.set(slotKeyOf(a), [...(cellsByKey.get(slotKeyOf(a)) ?? []), a]);
              }
              return (
                <>
                  <div className="rounded-xl border border-border overflow-hidden">
                    <div className="grid grid-cols-[40px_repeat(7,1fr)] bg-surface-muted border-b border-border">
                      <div className="p-1.5 text-[10px] text-muted-foreground font-bold text-center">
                        시간
                      </div>
                      {DAYS.map((d, i) => (
                        <div key={d} className="p-1.5 text-[12px] text-ink">
                          <DayHeaderLabel day={d} date={weekDates[i]} i={i} />
                        </div>
                      ))}
                    </div>
                    <div className="grid grid-cols-[40px_repeat(7,1fr)] max-h-[420px] overflow-y-auto">
                      {visibleHours.map((h) => (
                        <React.Fragment key={h}>
                          <div className="border-b border-border bg-surface-muted/60 grid place-items-center text-[10px] font-bold text-muted-foreground tabular-nums">
                            {String(h).padStart(2, "0")}
                          </div>
                          {DAYS.map((d) => {
                            const key = `${d}-${h}`;
                            const isClosed = closed.has(key);
                            const cell = cellsByKey.get(key) ?? [];
                            const wishedMinutes = HOUR_CELLS.filter((minute) =>
                              wishCells.has(cellKey(d, h * 60 + minute)),
                            );
                            const isWish = wishedMinutes.length > 0;
                            const isMine = cell.some((a) => a.name === activeName);
                            return (
                              <button
                                key={key}
                                disabled={isClosed}
                                aria-label={`${d}요일 ${h}시${isWish ? ` · 희망 구간 ${wishedMinutes.join(", ")}분부터 각 10분` : ""}`}
                                onClick={() => {
                                  if (!activeName) return;
                                  openMove(activeName, d, h);
                                }}
                                className={`relative flex min-h-10 min-w-0 flex-col items-center justify-start gap-0.5 pb-2.5 border-b border-l border-border text-[10px] font-bold transition
                                  ${isClosed ? "bg-muted text-muted-foreground/50 cursor-not-allowed" : ""}
                                  ${!isClosed && isWish ? "bg-[oklch(0.93_0.08_240)] text-[oklch(0.30_0.16_245)]" : ""}
                                  ${!isClosed && isMine ? "bg-primary text-white" : ""}
                                  ${!isClosed && !isMine ? "hover:ring-2 hover:ring-ink/30 hover:ring-inset" : ""}
                                `}
                              >
                                {isClosed ? (
                                  <Lock className="absolute inset-0 m-auto h-3 w-3" />
                                ) : (
                                  cell.map((a) => (
                                    <span
                                      key={a.name}
                                      role="button"
                                      tabIndex={0}
                                      onClick={(e) => {
                                        // 선택된 회원 자신의 이름이면 그 칸에서 분·길이를 조정한다.
                                        if (a.name === activeName) return;
                                        e.stopPropagation();
                                        setActiveName(a.name);
                                      }}
                                      className="w-full cursor-pointer truncate px-0.5 py-1 leading-tight"
                                      title={`${a.name} ${formatClockRange(a.start, a.minutes)}`}
                                    >
                                      {a.name}
                                      {a.start % 60 !== 0 && (
                                        <span className="block text-[8px] tabular-nums opacity-70">
                                          {formatClock(a.start)}
                                        </span>
                                      )}
                                    </span>
                                  ))
                                )}
                                {!isClosed && isWish && (
                                  <span className="absolute inset-x-0.5 bottom-0.5 grid h-1.5 grid-cols-6 gap-px" aria-hidden>
                                    {HOUR_CELLS.map((minute) => (
                                      <span key={minute} className={wishedMinutes.includes(minute) ? "rounded-sm bg-blue-600" : "rounded-sm bg-blue-100"} />
                                    ))}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </React.Fragment>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-bold text-ink-soft">조정 대상:</span>
                    {assignments.map((a) => (
                      <span
                        key={a.name}
                        className={`inline-flex items-center rounded-full text-[11px] font-extrabold transition ${
                          activeName === a.name
                            ? "bg-primary text-white"
                            : "bg-muted text-ink hover:bg-ink/10"
                        }`}
                      >
                        <button
                          onClick={() => setActiveName(a.name)}
                          title={studentByName.get(a.name)?.note || undefined}
                          className="pl-1 pr-2.5 h-7 inline-flex items-center gap-1"
                        >
                          {studentByName.get(a.name)?.avatarUrl && (
                            <img
                              src={studentByName.get(a.name)!.avatarUrl!}
                              alt=""
                              className="h-5 w-5 rounded-full object-cover"
                            />
                          )}
                          <RosterMemberName name={a.name} profileName={studentByName.get(a.name)?.profileName} />
                          {studentByName.get(a.name)?.note && (
                            <span className="max-w-[90px] truncate text-[10px] font-semibold opacity-70">
                              {studentByName.get(a.name)!.note}
                            </span>
                          )}
                        </button>
                        {confirmedStudentNames.has(a.name) && (
                          <button
                            onClick={() => setPendingCancel(a.name)}
                            title="확정된 일정 취소"
                            className={`h-7 w-7 -ml-1 rounded-full inline-flex items-center justify-center ${
                              activeName === a.name ? "hover:bg-white/20" : "hover:bg-ink/10"
                            }`}
                          >
                            <X className="h-3 w-3" />
                          </button>
                        )}
                      </span>
                    ))}
                  </div>

                  {activeName && (
                    <div className="rounded-xl bg-ink text-white px-4 py-3 flex items-center justify-between gap-3">
                      <div className="text-[13px] font-bold">
                        <b className="text-primary">{activeName}</b>님을 어디로 옮길까요?
                      </div>
                      <span className="text-[11px] text-white/60">칸을 누르면 분 단위로 조정할 수 있어요</span>
                    </div>
                  )}
                </>
              );
            })()}
          </div>
        </SheetContent>
      </Sheet>

      {/* Confirm move */}
      <Dialog open={!!pendingMove} onOpenChange={(v) => !v && setPendingMove(null)}>
        <DialogContent className="max-w-[520px]">
          <DialogHeader>
            <DialogTitle>
              {activeName}님 {pendingMove?.day}요일{" "}
              {pendingMove && formatClockRange(pendingMove.start, pendingMove.minutes)}로 확정할까요?
            </DialogTitle>
            <DialogDescription>
              시작 시각과 수업 길이를 선택하세요. 파란색은 수업 전체가 회원의 희망 시간에 들어오는 시각이에요.
            </DialogDescription>
          </DialogHeader>
          {pendingMove && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  aria-label="10분 앞으로"
                  disabled={!canStartAt(pendingMove, pendingMove.start - START_STEP_MINUTES)}
                  onClick={() =>
                    setPendingMove({ ...pendingMove, start: pendingMove.start - START_STEP_MINUTES })
                  }
                  className="grid h-10 w-10 place-items-center rounded-full border border-border hover:bg-muted disabled:opacity-30"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="min-w-[112px] text-center text-[16px] font-black text-ink tabular-nums">
                  {formatClockRange(pendingMove.start, pendingMove.minutes)}
                </span>
                <button
                  type="button"
                  aria-label="10분 뒤로"
                  disabled={!canStartAt(pendingMove, pendingMove.start + START_STEP_MINUTES)}
                  onClick={() =>
                    setPendingMove({ ...pendingMove, start: pendingMove.start + START_STEP_MINUTES })
                  }
                  className="grid h-10 w-10 place-items-center rounded-full border border-border hover:bg-muted disabled:opacity-30"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
                {previousEnd != null && previousEnd !== pendingMove.start && (
                  <button
                    type="button"
                    disabled={!canStartAt(pendingMove, previousEnd)}
                    onClick={() => setPendingMove({ ...pendingMove, start: previousEnd })}
                    className="h-10 rounded-full border border-border px-3 text-[12px] font-bold text-ink hover:bg-muted disabled:opacity-30"
                  >
                    앞 수업에 붙이기 ({formatClock(previousEnd)})
                  </button>
                )}
              </div>
              <div className="grid grid-cols-6 gap-1" role="group" aria-label="10분 단위 시작 시각">
                {HOUR_CELLS.map((minute) => {
                  const start = Math.floor(pendingMove.start / 60) * 60 + minute;
                  const isSelected = start === pendingMove.start;
                  const isPreferred = isWithinPicks(activeName, { ...pendingMove, start });
                  return (
                    <button
                      key={minute}
                      type="button"
                      aria-pressed={isSelected}
                      aria-label={`${formatClock(start)} 시작${isPreferred ? ", 회원 희망 시간" : ""}`}
                      disabled={!canStartAt(pendingMove, start)}
                      onClick={() => setPendingMove({ ...pendingMove, start })}
                      className={`h-9 rounded-lg border text-[11px] font-bold tabular-nums disabled:opacity-30 ${
                        isSelected ? "border-primary bg-primary text-white"
                          : isPreferred ? "border-blue-200 bg-blue-50 text-blue-800"
                            : "border-border bg-white text-ink hover:bg-muted"
                      }`}
                    >
                      {formatClock(start)}
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="수업 길이">
                {[...new Set([...SESSION_LENGTH_OPTIONS, pendingMove.minutes])]
                  .sort((a, b) => a - b)
                  .map((minutes) => (
                    <button
                      key={minutes}
                      type="button"
                      aria-pressed={pendingMove.minutes === minutes}
                      disabled={pendingMove.start + minutes > 24 * 60}
                      onClick={() => setPendingMove({ ...pendingMove, minutes })}
                      className={`h-9 rounded-full px-3.5 text-[12px] font-extrabold transition disabled:opacity-30 ${
                        pendingMove.minutes === minutes
                          ? "bg-ink text-white"
                          : "bg-muted text-ink hover:bg-ink/10"
                      }`}
                    >
                      {minutes}분
                    </button>
                  ))}
              </div>
              {moveOutsidePicks && (
                <p className="rounded-xl bg-amber-50 px-3 py-2.5 text-[12px] font-bold text-amber-800">
                  {activeName}님이 고른 시간을 벗어나요. 확정 전에 가능한지 확인해 주세요.
                </p>
              )}
              {moveConflicts.length > 0 && (
                <p className="rounded-xl bg-destructive/10 px-3 py-2.5 text-[12px] font-bold text-destructive">
                  {moveConflicts
                    .map((a) => `${a.name}님(${formatClockRange(a.start, a.minutes)})`)
                    .join(", ")}
                  과 겹쳐요. 이대로 확정하면 겹치는 배정은 해제되니, 그 학생에게 바뀐 내용을 꼭 알려주세요.
                </p>
              )}
            </div>
          )}
          <DialogFooter>
            <button
              onClick={() => setPendingMove(null)}
              className="h-10 px-4 rounded-full bg-white border border-border text-[12px] font-bold"
            >
              취소
            </button>
            <button
              onClick={async () => {
                if (!activeName || !pendingMove || !scheduleId) return;
                const movedName = activeName;
                const movedDay = pendingMove.day;
                const movedStart = pendingMove.start;
                const movedMinutes = pendingMove.minutes;
                const movedHour = Math.floor(movedStart / 60);
                const movedMinute = movedStart % 60;
                const saveFailedMessage = (code?: string) =>
                  code === "23P01"
                    ? "이미 진행된 수업과 겹쳐서 저장할 수 없어요."
                    : "저장에 실패했어요. 다시 시도해주세요.";
                // A student who already received a confirmation message is being
                // re-pointed at a new time ("확정된 일정 변경"), not assigned for
                // the first time ("수동 조정 및 확정") — log these as distinct
                // activity kinds so the feed reads correctly.
                const wasAlreadyConfirmed = confirmedStudentNames.has(movedName);
                const previousAssignment = assignments.find((a) => a.name === movedName);
                const slotId = slotIds[`${movedDay}-${movedHour}`];
                const movedStudent = STUDENTS.find((s) => s.name === movedName);
                const studentUserId = movedStudent?.studentUserId;
                const rosterId = movedStudent?.rosterId;
                if (!slotId || (!studentUserId && !rosterId)) {
                  setPendingMove(null);
                  fireToast("이 학생의 시간은 아직 저장할 수 없어요.");
                  return;
                }

                if (studentUserId) {
                  const { error } = await supabase.rpc("confirm_weekly_schedule", {
                    p_schedule_id: scheduleId,
                    p_assignments: [
                      {
                        slot_id: slotId,
                        student_user_id: studentUserId,
                        student_name: movedStudent?.rosterName ?? movedName,
                        method: "manual",
                        start_minute: movedMinute,
                        duration_minutes: movedMinutes,
                      },
                    ],
                    p_mark_week_confirmed: false,
                  });
                  if (error) {
                    console.error("manual move confirm failed", error);
                    setPendingMove(null);
                    fireToast(saveFailedMessage(error.code));
                    return;
                  }
                } else if (rosterId && trainerId) {
                  // No linked auth account yet — confirm_weekly_schedule (and
                  // student_selections) require student_user_id. This RPC
                  // mirrors it for unregistered rosters: it evicts whoever
                  // else holds the destination slot and clears this roster's
                  // own previous slot by looking at pt_sessions directly
                  // (not client state), so it can't drift the way the old
                  // client-side delete+upsert did.
                  const { error } = await supabase.rpc("assign_unregistered_roster", {
                    p_schedule_id: scheduleId,
                    p_roster_id: rosterId,
                    p_slot_id: slotId,
                    p_start_minute: movedMinute,
                    p_duration_minutes: movedMinutes,
                  });
                  if (error) {
                    console.error("manual move (unregistered student) failed", error);
                    setPendingMove(null);
                    fireToast(saveFailedMessage(error.code));
                    return;
                  }
                } else {
                  setPendingMove(null);
                  fireToast("이 학생의 시간은 아직 저장할 수 없어요.");
                  return;
                }

                // 서버가 해제한 겹치는 배정을 화면에서도 빼고, 나머지 추천을 다시 계산한다.
                const moved: Assignment = {
                  name: movedName,
                  day: movedDay,
                  start: movedStart,
                  minutes: movedMinutes,
                  method: "manual",
                };
                const nextConfirmed = [
                  ...assignments.filter(
                    (a) =>
                      a.name !== movedName &&
                      confirmedStudentNames.has(a.name) &&
                      !sessionsOverlap(a, moved),
                  ),
                  moved,
                ];
                setConfirmedStudentNames(new Set(nextConfirmed.map((a) => a.name)));
                applyRecommendation(closed, nextConfirmed);
                const bumped = assignments.filter(
                  (a) =>
                    a.name !== movedName &&
                    confirmedStudentNames.has(a.name) &&
                    sessionsOverlap(a, moved),
                );
                setBumpedNames((previous) => {
                  const next = new Set(previous);
                  next.delete(movedName);
                  bumped.forEach((a) => next.add(a.name));
                  return next;
                });
                const isReschedule = wasAlreadyConfirmed && !!previousAssignment;
                if (trainerId) {
                  const { data: manualLog, error: logError } = await supabase
                    .from("schedule_activity_log")
                    .insert(
                      isReschedule
                        ? {
                            schedule_id: scheduleId,
                            trainer_id: trainerId,
                            kind: "reschedule",
                            who: movedName,
                            day: movedDay,
                            hour: movedHour,
                            minute: movedMinute,
                            from_day: previousAssignment!.day,
                            from_hour: Math.floor(previousAssignment!.start / 60),
                            from_minute: previousAssignment!.start % 60,
                          }
                        : {
                            schedule_id: scheduleId,
                            trainer_id: trainerId,
                            kind: "manual",
                            who: movedName,
                            day: movedDay,
                            hour: movedHour,
                            minute: movedMinute,
                          },
                    )
                    .select("created_at")
                    .maybeSingle();
                  if (logError) console.error("schedule_activity_log insert (manual move) failed", logError);
                  setConfirmedMessageAtByName((previous) => ({
                    ...previous,
                    [movedName]: manualLog?.created_at ?? new Date().toISOString(),
                  }));
                }
                setDbActivity((prev) => [
                  isReschedule
                    ? {
                        kind: "reschedule",
                        who: movedName,
                        fromDay: previousAssignment!.day,
                        fromStart: previousAssignment!.start,
                        toDay: movedDay,
                        toStart: movedStart,
                        when: "방금",
                      }
                    : { kind: "manual", who: movedName, day: movedDay, start: movedStart, when: "방금" },
                  ...prev,
                ]);
                setPendingMove(null);
                setEditing(null);
                setActiveName(null);
                fireToast(
                  `${movedName}님께 ${movedDay}요일 ${formatClockRange(movedStart, movedMinutes)} PT 확정 알림을 보냈습니다` +
                    (bumped.length
                      ? ` · ${bumped.map((a) => a.name).join(", ")}님은 확정이 풀렸어요`
                      : ""),
                );
              }}
              className="h-10 px-4 rounded-full bg-primary text-white text-[12px] font-bold inline-flex items-center gap-1.5"
            >
              시간 확정 및{" "}
              <span className="grid h-5 w-5 place-items-center rounded-full bg-[#FEE500]">
                <MessageCircle className="h-3 w-3 fill-[#191600] text-[#191600]" />
              </span>{" "}
              알림 보내기
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirm cancel of an already-confirmed assignment */}
      <Dialog open={!!pendingCancel} onOpenChange={(v) => !v && setPendingCancel(null)}>
        <DialogContent className="max-w-[480px]">
          <DialogHeader>
            <DialogTitle>{pendingCancel}님의 확정된 일정을 취소할까요?</DialogTitle>
            <DialogDescription>
              취소하면 이 학생은 이번 주 미배정 상태로 돌아가요. 기존에 선택했던 가능 시간은
              그대로 남아있어 다시 배정할 수 있어요.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <button
              onClick={() => setPendingCancel(null)}
              className="h-10 px-4 rounded-full bg-white border border-border text-[12px] font-bold"
            >
              닫기
            </button>
            <button
              onClick={async () => {
                const name = pendingCancel;
                if (!name || !scheduleId) return;
                const cancelled = assignments.find((a) => a.name === name);
                const cancelledStudent = STUDENTS.find((s) => s.name === name);
                const studentUserId = cancelledStudent?.studentUserId;
                const rosterId = cancelledStudent?.rosterId;
                if (!cancelled || (!studentUserId && !rosterId)) {
                  setPendingCancel(null);
                  return;
                }
                if (studentUserId) {
                  const { error } = await supabase.rpc("cancel_confirmed_assignment", {
                    p_schedule_id: scheduleId,
                    p_student_user_id: studentUserId,
                  });
                  if (error) {
                    console.error("cancel_confirmed_assignment failed", error);
                    setPendingCancel(null);
                    fireToast("취소에 실패했어요. 다시 시도해주세요.");
                    return;
                  }
                } else if (rosterId) {
                  // Unregistered student — no student_selections row exists for
                  // them in the first place, so just clear their pt_sessions
                  // row(s) for this week directly.
                  const { error } = await supabase.rpc("cancel_unregistered_roster_assignment", {
                    p_schedule_id: scheduleId,
                    p_roster_id: rosterId,
                  });
                  if (error) {
                    console.error("cancel unregistered assignment failed", error);
                    setPendingCancel(null);
                    fireToast("취소에 실패했어요. 다시 시도해주세요.");
                    return;
                  }
                }
                setAssignments((prev) => prev.filter((a) => a.name !== name));
                setConfirmedStudentNames((previous) => {
                  const next = new Set(previous);
                  next.delete(name);
                  return next;
                });
                if (trainerId) {
                  await supabase.from("schedule_activity_log").insert({
                    schedule_id: scheduleId,
                    trainer_id: trainerId,
                    kind: "cancel_confirmed",
                    who: name,
                    day: cancelled.day,
                    hour: Math.floor(cancelled.start / 60),
                    minute: cancelled.start % 60,
                  });
                }
                setDbActivity((prev) => [
                  { kind: "cancel_confirmed", who: name, day: cancelled.day, start: cancelled.start, when: "방금" },
                  ...prev,
                ]);
                if (activeName === name) setActiveName(null);
                setPendingCancel(null);
                fireToast(`${name}님의 확정된 일정을 취소했어요`);
              }}
              className="h-10 px-4 rounded-full bg-destructive text-white text-[12px] font-bold"
            >
              확정 취소
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Memo panel — body-part picker + note */}
      <Sheet open={!!memoFor} onOpenChange={(v) => !v && resetMemo()}>
        <SheetContent side="right" className="w-[88vw] sm:!max-w-[50vw] overflow-y-auto">
          <SheetHeader>
            <span className="inline-flex w-fit chip bg-primary/10 text-primary">
              <Pencil className="h-3 w-3" /> 수업 메모
            </span>
            <SheetTitle className="text-[20px] font-black leading-tight">
              {memoFor?.name}님 · {memoFor?.sessionNo}회차 메모
            </SheetTitle>
            <SheetDescription>
              저장하면 학생의 PT 기록 테이블에 부위와 메모가 반영돼요.
            </SheetDescription>
          </SheetHeader>

          <div className="mt-5">
            <p className="text-[11px] font-extrabold uppercase text-ink-soft tracking-wider mb-2">
              대부위
            </p>
            <div className="flex flex-wrap gap-1.5">
              {BODY_GROUPS.map((g) => (
                <button
                  key={g.name}
                  onClick={() => {
                    setMemoGroup(g.name);
                    setMemoExercises(new Set());
                  }}
                  className={`h-10 px-4 rounded-xl text-[13px] font-extrabold transition ${memoGroup === g.name ? "bg-ink text-white" : "bg-muted text-ink hover:bg-ink/10"}`}
                >
                  {g.name}
                </button>
              ))}
            </div>
          </div>

          {memoGroup && (
            <div className="mt-5">
              <p className="text-[11px] font-extrabold uppercase text-ink-soft tracking-wider mb-2">
                {memoGroup} 세부 운동
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {BODY_GROUPS.find((g) => g.name === memoGroup)!.items.map((ex) => {
                  const on = memoExercises.has(ex);
                  return (
                    <button
                      key={ex}
                      onClick={() => toggleExercise(ex)}
                      className={`h-14 px-3 rounded-2xl text-[13px] font-extrabold border-2 transition ${on ? "bg-primary text-white border-primary shadow-pop" : "bg-white border-border text-ink hover:border-ink/40"}`}
                    >
                      {ex}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="mt-5">
            <p className="text-[11px] font-extrabold uppercase text-ink-soft tracking-wider mb-2">
              간단 메모
            </p>
            <textarea
              value={memoText}
              onChange={(e) => setMemoText(e.target.value)}
              placeholder="예) 스쿼트 100kg 도전 / 폼 안정 / 다음 회차 데드 예정"
              className="w-full min-h-[120px] p-3.5 rounded-xl bg-surface-muted border border-border focus:bg-white focus:border-ink outline-none text-[13px] text-ink resize-y"
            />
          </div>

          <div className="mt-6 sticky bottom-0 -mx-6 px-6 py-4 bg-white border-t border-border space-y-2">
            <button
              onClick={() => submitMemo(false)}
              className="w-full h-12 rounded-full bg-primary text-white text-[14px] font-extrabold inline-flex items-center justify-center gap-1.5 shadow-pop hover:brightness-110"
            >
              <Check className="h-4 w-4" /> 메모 저장
            </button>
            <button
              onClick={() => submitMemo(true)}
              className="w-full text-center text-[12px] text-destructive font-bold underline hover:opacity-80"
            >
              회원 사정으로 당일 취소
            </button>
          </div>
        </SheetContent>
      </Sheet>

      {/* Read-only view of an already-saved memo */}
      <Dialog open={!!viewMemoFor} onOpenChange={(v) => !v && setViewMemoFor(null)}>
        <DialogContent className="max-w-[480px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-ink">
              <Check className="h-4.5 w-4.5 text-primary" />
              {viewMemoFor?.name}님 · {viewMemoFor?.sessionNo}회차 메모
            </DialogTitle>
            <DialogDescription className="text-[13px] leading-relaxed text-ink-soft whitespace-pre-wrap">
              {viewMemoFor?.note}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <button
              onClick={() => setViewMemoFor(null)}
              className="h-10 rounded-xl border border-border-strong bg-white px-4 text-[12.5px] font-bold text-ink"
            >
              닫기
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Right-side panel — invite or confirm */}
      <Sheet open={!!panel} onOpenChange={(v) => !v && setPanel(null)}>
        <SheetContent side="right" className="w-[94vw] px-4 sm:px-6 sm:!max-w-[max(50vw,580px)] overflow-y-auto">
          <SheetHeader>
            <span className="inline-flex w-fit chip bg-primary/10 text-primary">
              {panel === "invite" ? (
                <>
                  <Send className="h-3 w-3" /> 응답 요청
                </>
              ) : (
                <>
                  <Check className="h-3 w-3" /> 확정 알림
                </>
              )}
            </span>
            <SheetTitle className="text-[20px] font-black leading-tight">
              {panel === "invite"
                ? inviteAudience === "ot"
                  ? "OT 회원에게 남은 시간 선택을 요청할까요?"
                  : `학생들에게 ${WEEK_LABELS[panelWeek]} 가능 시간 선택을 요청할까요?`
                : `학생들에게 ${WEEK_LABELS[panelWeek]} 확정 일정을 알릴까요?`}
            </SheetTitle>
            <SheetDescription>
              {panel === "confirm"
                ? `자동 확정된 회원에게만 발송해요. 미응답/불가 회원은 제외하고, 수동 확정 ${manualConfirmCount}명은 이미 개별 안내한 대상으로 봅니다.`
                : inviteAudience === "ot"
                  ? "확정된 수업을 뺀 빈 시간만 보여줘요. OT는 20분으로 배정됩니다."
                  : uninvitedOt.length > 0 && !otRoundOpen
                    ? `PT 회원이 먼저 골라요. OT 회원 ${uninvitedOt.length}명은 PT 일정을 확정한 뒤 남은 시간으로 요청할 수 있어요.`
                    : "선택한 회원에게만 카카오톡으로 발송됩니다."}
            </SheetDescription>
          </SheetHeader>

          {panel === "invite" &&
            inviteAudience === "ot" &&
            ptPendingCount + ptUnconfirmedCount > 0 && (
              <p className="mt-4 rounded-xl bg-amber-50 px-3 py-2.5 text-[12px] font-bold leading-relaxed text-amber-800">
                {[
                  ptPendingCount > 0 && `응답하지 않은 PT 회원 ${ptPendingCount}명`,
                  ptUnconfirmedCount > 0 && `확정 전인 PT 회원 ${ptUnconfirmedCount}명`,
                ]
                  .filter(Boolean)
                  .join(", ")}
                이 남아 있어요. 지금 열면 이 회원들이 쓸 시간도 OT 회원이 고를 수 있어요.
              </p>
            )}

          <div className={inviteAudience === "ot" && panel === "invite" ? "hidden" : "mt-5"}>
            <p className="text-[11px] font-extrabold uppercase text-ink-soft tracking-wider mb-2">
              대상 주차
            </p>
            <div className="flex flex-wrap gap-1.5">
              {[0, 1, 2, 3, 4].map((o) => (
                <button
                  key={o}
                  onClick={() => setPanelWeek(o)}
                  className={`h-9 px-3 rounded-full text-[12px] font-bold transition ${panelWeek === o ? "bg-ink text-white" : "bg-muted text-ink-soft hover:bg-ink/10"}`}
                >
                  {WEEK_LABELS[o]}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-5">
            <div className="flex items-center justify-between mb-2">
              <p className="text-[11px] font-extrabold uppercase text-ink-soft tracking-wider">
                대상 회원 ({panelSelected.size}/{panelStudents.length})
              </p>
              <div className="flex gap-1">
                <button
                  onClick={() => setPanelSelected(new Set(panelStudents.map((s) => s.name)))}
                  className="text-[11px] font-bold text-primary hover:underline"
                >
                  전체 선택
                </button>
                <span className="text-ink-soft">·</span>
                <button
                  onClick={() => setPanelSelected(new Set())}
                  className="text-[11px] font-bold text-ink-soft hover:underline"
                >
                  전체 해제
                </button>
              </div>
            </div>
            <RecipientTable
              students={panelStudents}
              locked={panel === "invite" && inviteAudience === "pt" ? uninvitedOt : []}
              selected={panelSelected}
              onToggle={togglePanelStudent}
              onSelectAll={(checked) =>
                setPanelSelected(new Set(checked ? panelStudents.map((s) => s.name) : []))
              }
              emptyText={
                panel === "confirm" ? "자동 확정된 회원이 아직 없어요." : "요청할 회원이 없어요."
              }
            />
          </div>

          {panel === "confirm" && panelExcludedStudents.length > 0 && (
            <div className="mt-5">
              <p className="text-[11px] font-extrabold uppercase text-ink-soft tracking-wider mb-2">
                미응답/불가 · 이미 확정된 회원 ({panelExcludedStudents.length}명 · 발송 대상 아님)
              </p>
              <ul className="rounded-xl border border-border divide-y divide-border max-h-[40vh] overflow-y-auto opacity-70">
                {panelExcludedStudents.map((s) => {
                  const isManual = assignments.some(
                    (a) => a.name === s.name && a.method === "manual",
                  );
                  return (
                    <li
                      key={s.name}
                      className="flex items-center gap-2.5 px-3 py-2.5 cursor-not-allowed"
                    >
                      <span className="h-5 w-5 rounded-md border-2 border-border bg-surface-muted shrink-0" />
                      <MemberAvatar student={s} size="h-8 w-8" />
                      <div className="flex-1 min-w-0 leading-tight">
                        <p className="text-[13px] font-bold text-ink"><RosterMemberName name={s.name} profileName={s.profileName} /></p>
                        <MemberNote note={s.note} />
                        <p className="text-[11px] text-ink-soft">
                          {isManual
                            ? "수동 확정 · 이미 개별 안내됨"
                            : confirmedStudentNames.has(s.name)
                              ? "이미 확정됨"
                              : `${s.status} · 발송 제외`}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          <div className="mt-6 sticky bottom-0 -mx-6 px-6 py-4 bg-white border-t border-border">
            <button
              onClick={() => void (panel === "invite" ? sendRequest() : sendConfirm())}
              disabled={panelSelected.size === 0}
              className="w-full h-12 rounded-full bg-primary text-white text-[14px] font-extrabold inline-flex items-center justify-center gap-1.5 shadow-pop hover:brightness-110 disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
              {panelSelected.size === 0
                ? "회원을 선택해주세요"
                : panelSelected.size === panelStudents.length
                  ? `전원에게 ${panel === "invite" ? "요청" : "확정 알림"} 보내기`
                  : `${panelSelected.size}명에게 ${panel === "invite" ? "요청" : "확정 알림"} 보내기`}
            </button>
          </div>
        </SheetContent>
      </Sheet>

      <div className="h-32" aria-hidden="true" />

      {/* Floating invite bar — primary CTA, hidden when pendingClose bar overlays it */}
      {pendingClose.size === 0 && (
        <div
          id="tour-floating-cta"
          data-bottom-floating={confirmedAt != null && (autoConfirmNames.size > 0 || canInviteOt) ? "tall" : ""}
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 w-[min(720px,calc(100vw-24px))]">
          {confirmedAt != null ? (
            <div
              className="flex flex-wrap items-center gap-[14px] rounded-[18px] px-[18px] py-[15px]"
              style={{ background: "#0e6b46", border: "1px solid rgba(255,255,255,.12)", boxShadow: "0 16px 40px -22px rgba(8,52,34,.7)" }}
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[13px] bg-white">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#0e6b46" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 12.5l4.2 4.2L19 7" />
                </svg>
              </span>
              <p className="min-w-[160px] flex-1 text-[16px] font-bold leading-tight tracking-tight text-white">
                {autoConfirmNames.size > 0
                  ? `${autoConfirmNames.size}명을 더 확정할 수 있어요`
                  : canInviteOt && !otRoundOpen
                    ? "PT 일정 확정 완료! 이제 남은 시간에 OT를 받아보세요"
                    : otPendingCount > 0
                      ? `OT 회원 ${otPendingCount}명의 응답을 기다리고 있어요`
                      : `${WEEK_LABELS[weekOffset]} 일정 확정이 완료됐어요`}
              </p>
              <div className="flex flex-wrap justify-end gap-1.5 sm:gap-2">
                <span className="inline-flex h-[30px] items-center gap-1.5 rounded-[9px] pl-1 pr-2.5 text-[11.5px] font-semibold tracking-tight sm:h-[34px] sm:gap-2 sm:rounded-[11px] sm:pl-1.5 sm:pr-3.5 sm:text-[13px]" style={{ background: "rgba(255,255,255,.13)", color: "rgba(255,255,255,.92)" }}>
                  <ToastPeopleIcon compact />
                  {stats.responded}/{stats.total}명
                  <span className="hidden sm:inline"> 응답</span>
                </span>
                <span className="inline-flex h-[30px] items-center gap-1.5 rounded-[9px] pl-1 pr-2.5 text-[11.5px] font-semibold tracking-tight sm:h-[34px] sm:gap-2 sm:rounded-[11px] sm:pl-1.5 sm:pr-3.5 sm:text-[13px]" style={{ background: "rgba(255,255,255,.13)", color: "rgba(255,255,255,.92)" }}>
                  <ToastCalendarIcon compact />
                  {confirmedCount}명 확정
                </span>
                <span className="inline-flex h-[30px] items-center gap-1.5 rounded-[9px] pl-1 pr-2.5 text-[11.5px] font-semibold tracking-tight sm:h-[34px] sm:gap-2 sm:rounded-[11px] sm:pl-1.5 sm:pr-3.5 sm:text-[13px]" style={{ background: "rgba(255,255,255,.13)", color: "rgba(255,255,255,.92)" }}>
                  <ToastClockIcon compact />
                  <span className="hidden sm:inline">약 </span>
                  {savedMinutes}분 절약
                </span>
              </div>
              {(autoConfirmNames.size > 0 || canInviteOt) && (
                <div className="flex basis-full gap-2">
                  {autoConfirmNames.size > 0 && (
                    <button
                      onClick={openConfirm}
                      className="inline-flex h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-white px-4 text-[14px] font-bold text-[#0e6b46]"
                    >
                      <Check className="h-3.5 w-3.5" /> {autoConfirmNames.size}명 추가 확정
                    </button>
                  )}
                  {canInviteOt && (
                    <button
                      onClick={() => openInvite("ot")}
                      className={`inline-flex h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl px-4 text-[14px] font-bold ${autoConfirmNames.size > 0 ? "bg-white/15 text-white" : "bg-white text-[#0e6b46]"}`}
                    >
                      <Send className="h-3.5 w-3.5" /> 남은 시간에 OT 받기 ({uninvitedOt.length}명)
                    </button>
                  )}
                </div>
              )}
              <p className="hidden basis-full pl-[54px] text-[12.5px] font-medium leading-[1.5] tracking-tight sm:block" style={{ color: "rgba(255,255,255,.62)" }}>
                확정 후 새롭게 변경된 사항은 ‘02 학생 응답’에서 수동 일정 조정 후 개별 통지로
                직접 안내해주세요.
              </p>
            </div>
          ) : requestSentAt != null ? (
            <div
              className="flex flex-wrap items-center gap-[14px] rounded-[18px] px-4 py-[15px]"
              style={{ background: "#b46213", border: "1px solid rgba(255,255,255,.14)", boxShadow: "0 16px 42px -20px rgba(120,66,8,.7)" }}
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[13px] sm:h-[46px] sm:w-[46px] sm:rounded-[14px]" style={{ background: "rgba(255,255,255,.14)" }}>
                <ToastHourglassIcon />
              </span>
              <div className="min-w-0 flex-1">
                <span className="inline-flex h-[19px] items-center gap-1 rounded-md px-2 sm:h-[21px] sm:gap-1.5 sm:rounded-[7px] sm:px-2.5" style={{ background: "rgba(255,255,255,.16)" }}>
                  <span className="h-1.5 w-1.5 rounded-full animate-pulse-dot" style={{ background: "#ffd54a" }} />
                  <span className="text-[10px] font-extrabold tracking-wide sm:text-[11px]" style={{ color: "#ffe9bf" }}>
                    진행 중 · 응답 받는 중
                  </span>
                </span>
                <p className="mt-[7px] text-[14.5px] font-bold leading-tight tracking-tight text-white sm:text-[16px]">
                  <span className="sm:hidden">다음 주 응답 현황 · {sentStudentsCount}명 발송됨</span>
                  <span className="hidden sm:inline">
                    {WEEK_LABELS[weekOffset]} 응답 현황 · {sentStudentsCount}명에게 알림 발송됨
                  </span>
                </p>
                <p className="mt-1 text-[11.5px] font-medium leading-[1.45] tracking-tight tabular-nums sm:text-[12.5px] sm:leading-[1.5]" style={{ color: "rgba(255,255,255,.72)" }}>
                  <span className="sm:hidden">
                    {stats.responded}명 선택 · {AI_RESULT_INIT.length}명 배정 ·{" "}
                    <span className="font-bold" style={{ color: "#ffdf9e" }}>
                      {pendingResponders.length}명 대기
                    </span>
                  </span>
                  <span className="hidden sm:inline">
                    {stats.responded}명 시간 선택 완료 ·{" "}
                    {AI_RESULT_INIT.length}명 자동 배정됨 ·{" "}
                    <span className="font-bold" style={{ color: "#ffdf9e" }}>
                      {pendingResponders.length}명 응답 대기
                    </span>
                  </span>
                </p>
              </div>
              <div className="flex w-full shrink-0 gap-2 sm:w-auto">
                <button
                  onClick={() => {
                    if (closeEditMode) {
                      setPendingClose(new Set());
                      setCloseEditMode(false);
                      return;
                    }
                    setCloseEditMode(true);
                    requestAnimationFrame(() =>
                      document.getElementById("schedule-demand-grid")?.scrollIntoView({
                        behavior: "smooth",
                        block: "start",
                      }),
                    );
                  }}
                  className="inline-flex h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 text-[14px] font-bold text-white"
                  style={{ background: "rgba(255,255,255,.16)" }}
                >
                  <Lock className="h-3.5 w-3.5" /> {closeEditMode ? "막기 종료" : "시간 막기"}
                </button>
                <button
                  onClick={() => (canInviteOt ? openInvite("ot") : openConfirm())}
                  className="inline-flex h-[42px] flex-1 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-white px-[18px] text-[14px] font-bold"
                  style={{ color: "#b46213" }}
                >
                  {canInviteOt ? (
                    <>
                      <Send className="h-3.5 w-3.5" /> 남은 시간에 OT 받기
                    </>
                  ) : (
                    <>
                      <Check className="h-3.5 w-3.5" /> 확정 알림 보내기
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : (
            <div
              className="flex flex-wrap items-center gap-[14px] rounded-[18px] px-4 py-[15px]"
              style={{ background: "#1f54e6", border: "1px solid rgba(255,255,255,.14)", boxShadow: "0 16px 42px -20px rgba(20,52,150,.75)" }}
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[13px] sm:h-[46px] sm:w-[46px] sm:rounded-[14px]" style={{ background: "rgba(255,255,255,.14)" }}>
                <ToastBellIcon />
              </span>
              <div className="min-w-0 flex-1">
                <span className="inline-flex h-[19px] items-center gap-1 rounded-md px-2 sm:h-[21px] sm:gap-1.5 sm:rounded-[7px]" style={{ background: "#ffd54a" }}>
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: "#1f54e6" }} />
                  <span className="text-[10px] font-extrabold tracking-wide sm:text-[11px]" style={{ color: "#1a2e6e" }}>
                    STEP 1 · 먼저 할 일
                  </span>
                </span>
                <p className="mt-[7px] text-[14.5px] font-bold leading-tight tracking-tight text-white sm:text-[16px]">
                  학생들에게 시간 선택을 먼저 요청하세요
                </p>
                <p className="mt-1 hidden text-[12.5px] font-medium leading-[1.5] tracking-tight sm:block" style={{ color: "rgba(255,255,255,.72)" }}>
                  응답이 모여야 {WEEK_LABELS[weekOffset]} 일정을 확정할 수 있어요.
                </p>
              </div>
              <button
                onClick={() => setInviteIntent(true)}
                className="inline-flex h-[42px] w-full shrink-0 items-center justify-center gap-1.5 rounded-xl bg-white px-[18px] text-[14px] font-bold sm:w-auto"
                style={{ color: "#1f54e6" }}
              >
                <span className="sm:hidden">시간 선택 요청 보내기</span>
                <span className="hidden sm:inline">시간 선택 요청</span>
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#1f54e6" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 12h13M12 5.5l6.5 6.5L12 18.5" />
                </svg>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Pre-send check: did the trainer close unavailable times first? */}
      <Dialog open={inviteIntent} onOpenChange={(v) => !v && setInviteIntent(false)}>
        <DialogContent className="max-w-[520px]">
          <DialogHeader>
            <div className="mb-3 grid h-28 w-28 place-items-center rounded-[28px] bg-primary/10 [&>svg]:h-10 [&>svg]:w-10">
              <Lock className="h-5 w-5 text-primary" />
            </div>
            <DialogTitle>
              잠깐! 안되는 시간을 먼저 닫으셨나요?
            </DialogTitle>
            <DialogDescription>
              트레이너님이 어려운 시간을 먼저 막아두면 학생도 빈틈없이 가능 시간만 골라줘서 조율이
              훨씬 빨라져요. 지금 바로 {WEEK_LABELS[weekOffset]} 요청을 보낼까요?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <button
              onClick={() => setInviteIntent(false)}
              className="h-10 px-4 rounded-full bg-white border border-border text-[12px] font-bold"
            >
              시간 먼저 닫을게요
            </button>
            <button
              onClick={() => {
                setInviteIntent(false);
                openInvite(ptInvitees.length > 0 ? "pt" : "ot");
              }}
              className="h-10 px-4 rounded-full bg-primary text-white text-[12px] font-extrabold inline-flex items-center gap-1.5"
            >
              <Check className="h-4 w-4" /> 네, 요청 보낼게요
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Floating bar for pending close changes */}
      {pendingClose.size > 0 && (
        <div data-bottom-floating className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[min(720px,calc(100vw-24px))]">
          <div className="rounded-2xl bg-ink text-white shadow-pink p-3 flex items-center gap-2.5">
            <span className="h-11 w-11 rounded-xl bg-primary/20 text-primary grid place-items-center shrink-0">
              <Lock className="h-4 w-4" />
            </span>
            <div className="flex-1 min-w-0">
              <p className="text-[13px] font-extrabold">시간 변경 {pendingClose.size}개 대기 중</p>
              <p className="text-[11px] text-white/60">
                ‘시간 막기’를 누르면 해당 셀이 닫혀 학생이 선택할 수 없어요.
              </p>
            </div>
            <button
              onClick={() => {
                setPendingClose(new Set());
                if (requestSentAt != null) setCloseEditMode(false);
              }}
              className="h-11 px-3 rounded-xl bg-white/10 text-white text-[12px] font-bold inline-flex items-center gap-1 shrink-0 hover:bg-white/15"
            >
              <X className="h-3.5 w-3.5" /> 취소
            </button>
            <button
              onClick={applyPending}
              className="h-11 px-4 rounded-xl bg-primary text-white text-[13px] font-bold inline-flex items-center gap-1 shrink-0 hover:brightness-110"
            >
              <Check className="h-4 w-4" /> 시간 막기
            </button>
          </div>
        </div>
      )}

      <Dialog open={!!slotDetail} onOpenChange={(open) => !open && setSlotDetail(null)}>
        <DialogContent className="max-w-[520px]">
          <DialogHeader>
            <div className="mb-3 grid h-28 w-28 place-items-center rounded-[28px] bg-primary/10 text-primary [&>svg]:h-10 [&>svg]:w-10">
              <Users />
            </div>
            <DialogTitle>{slotDetail?.label} 선택 회원</DialogTitle>
            <DialogDescription>
              이 시간에 가능하다고 응답한 회원은 {slotDetail?.names.length ?? 0}명입니다.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {slotDetail?.names.map((name) => (
              <div
                key={name}
                className="flex min-h-12 items-center gap-2 rounded-2xl bg-surface-muted px-3 text-left"
              >
                {studentByName.get(name)?.avatarUrl ? (
                  <img
                    src={studentByName.get(name)?.avatarUrl ?? ""}
                    alt=""
                    className="h-8 w-8 shrink-0 rounded-full object-cover ring-1 ring-border"
                  />
                ) : (
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white text-[12px] font-black text-primary ring-1 ring-border">
                    {name[0]}
                  </span>
                )}
                <span className="truncate text-[14px] font-extrabold text-ink">
                  <RosterMemberName name={name} profileName={studentByName.get(name)?.profileName} />
                </span>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!closeImpact} onOpenChange={(open) => !open && setCloseImpact(null)}>
        <DialogContent className="max-w-[520px]">
          <DialogHeader>
            <div className="mb-3 grid h-28 w-28 place-items-center rounded-[28px] bg-primary/10 text-primary [&>svg]:h-10 [&>svg]:w-10">
              <OctagonAlert />
            </div>
            <DialogTitle>{"닫힌 시간 때문에 조율 불가 학생이 있어요"}</DialogTitle>
            <DialogDescription>
              {"방금 닫은 시간을 제외하고 다시 계산했어요. 아래 학생은 현재 선택한 시간이 모두 닫혀 있어 재요청이나 직접 조정이 필요합니다."}
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-2xl border border-border bg-surface-muted p-3">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-ink-soft">
              {"영향받은 학생"} · {closeImpact?.names.length ?? 0}{"명"}
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {closeImpact?.names.map((name) => (
                <span
                  key={name}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white px-2.5 text-[12px] font-extrabold text-ink ring-1 ring-border"
                >
                  <span className="grid h-5 w-5 place-items-center rounded-full bg-primary/10 text-[10px] text-primary">
                    {name[0]}
                  </span>
                  {name}
                </span>
              ))}
            </div>
          </div>
          <DialogFooter>
            <button
              onClick={() => setCloseImpact(null)}
              className="h-10 px-4 rounded-full bg-white border border-border text-[12px] font-bold"
            >
              {"확인"}
            </button>
            <button
              onClick={() => {
                const names = closeImpact?.names ?? [];
                setCloseImpact(null);
                openInvite("pt", names);
              }}
              className="h-10 px-4 rounded-full bg-primary text-white text-[12px] font-extrabold inline-flex items-center gap-1.5"
            >
              <Send className="h-4 w-4" /> {"재요청 보내기"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Notify confirmation */}
      <Dialog open={!!notifyConfirm} onOpenChange={(v) => !v && setNotifyConfirm(null)}>
        <DialogContent className="max-w-[520px]">
          <DialogHeader>
            <div className="mb-3 grid h-28 w-28 place-items-center rounded-[28px] bg-[#FEE500]/25 [&>svg]:h-10 [&>svg]:w-10">
              <MessageCircle className="h-5 w-5 fill-[#191600] text-[#191600]" />
            </div>
            <DialogTitle>
              {notifyConfirm?.name}님께 카카오톡을 보낼까요?
            </DialogTitle>
            <DialogDescription>
              {notifyConfirm?.scope === "remind"
                ? "이번 주 가능 시간 응답을 다시 한 번 요청합니다."
                : notifyConfirm?.scope === "new_student"
                  ? "새로 등록된 회원이에요. 이번 주 가능 시간 선택을 처음으로 요청합니다."
                  : "확정된 일정 / 안내 메시지를 개별로 한 번 더 발송합니다."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <button
              onClick={() => setNotifyConfirm(null)}
              className="h-10 px-4 rounded-full bg-white border border-border text-[12px] font-bold"
            >
              취소
            </button>
            <button
              onClick={async () => {
                const n = notifyConfirm!;
                if (n.scope === "individual" && scheduleId && trainerId) {
                  const { data: log } = await supabase
                    .from("schedule_activity_log")
                    .insert({
                      schedule_id: scheduleId,
                      trainer_id: trainerId,
                      kind: "confirm",
                      who: n.name,
                      count: 1,
                    })
                    .select("created_at")
                    .maybeSingle();
                  setConfirmedMessageAtByName((previous) => ({
                    ...previous,
                    [n.name]: log?.created_at ?? new Date().toISOString(),
                  }));
                }
                if (n.scope === "new_student" && n.rosterId && scheduleId) {
                  const { error } = await supabase.rpc("mark_schedule_requested", {
                    p_schedule_id: scheduleId,
                    p_roster_ids: [n.rosterId],
                  } as never);
                  if (error) {
                    fireToast("요청 발송에 실패했어요. 다시 시도해주세요.");
                    setNotifyConfirm(null);
                    return;
                  }
                  setSentRosterIds((previous) => new Set(previous).add(n.rosterId!));
                  setDbStudents((previous) =>
                    previous.map((student) =>
                      student.rosterId === n.rosterId ? { ...student, status: "응답대기" } : student,
                    ),
                  );
                }
                fireToast(`${n.name}님에게 카카오톡을 보냈어요 ✓`);
                setNotifyConfirm(null);
              }}
              className="h-10 px-4 rounded-full bg-[#FEE500] text-[#191600] text-[12px] font-extrabold inline-flex items-center gap-1.5"
            >
              <Check className="h-4 w-4" /> 보내기
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Send toast (top floating) */}
      {sendToast && (
        <div className="fixed top-6 left-1/2 -translate-x-1/2 z-50 animate-in fade-in slide-in-from-top-2">
          <div className="rounded-2xl bg-ink text-white px-4 py-3 shadow-pop flex items-center gap-2.5 min-w-[280px]">
            <span className="h-8 w-8 rounded-full bg-primary grid place-items-center">
              <Check className="h-4 w-4" />
            </span>
            <p className="text-[13px] font-extrabold">{sendToast}</p>
          </div>
        </div>
      )}

      {showScheduleTour && (
        <OnboardingTour steps={SCHEDULE_TOUR_STEPS} finishLabel="확인" onFinish={finishScheduleTour} />
      )}
    </AppShell>
  );
}

function KpiCard({
  icon,
  label,
  value,
  suffix,
  detail,
  accent,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  suffix?: string;
  detail?: string;
  accent?: boolean;
}) {
  return (
    <div
      className={`min-w-0 rounded-xl sm:rounded-2xl border p-2.5 sm:p-4 ${accent ? "bg-ink text-white border-ink" : "bg-white border-border"}`}
    >
      <div
        className={`flex items-center gap-1 text-[9px] sm:text-[11px] font-bold uppercase tracking-wider truncate ${accent ? "text-primary" : "text-ink-soft"}`}
      >
        <span className="hidden sm:inline-flex shrink-0">{icon}</span>
        <span className="truncate">{label}</span>
      </div>
      <div className="mt-1 sm:mt-2 flex min-w-0 flex-wrap items-baseline gap-0.5 sm:gap-1">
        <span className="text-[17px] sm:text-[28px] font-black tabular-nums leading-none">
          {value}
        </span>
        {suffix && (
          <span
            className={`truncate text-[9.5px] sm:text-[12px] font-bold ${accent ? "text-white/70" : "text-ink-soft"}`}
          >
            {suffix}
          </span>
        )}
        {detail && (
          <span
            className={`hidden sm:inline ml-1 text-[10px] font-semibold ${accent ? "text-white/55" : "text-muted-foreground"}`}
          >
            · {detail}
          </span>
        )}
      </div>
    </div>
  );
}

function SectionHeader({
  index,
  title,
  subtitle,
}: {
  index: string;
  title: string;
  subtitle?: string;
}) {
  return (
    <div className="flex items-end justify-between gap-3 border-b border-border pb-3">
      <div className="flex items-baseline gap-3">
        <span className="text-[11px] font-black tabular-nums text-primary tracking-widest">
          {index}
        </span>
        <h2 className="text-[18px] sm:text-[20px] font-black text-ink leading-tight">{title}</h2>
      </div>
      {subtitle && <p className="text-[12px] text-ink-soft">{subtitle}</p>}
    </div>
  );
}

function ToastPeopleIcon({ compact }: { compact?: boolean }) {
  return (
    <span
      className={`relative shrink-0 ${compact ? "h-[22px] w-[22px] sm:h-[30px] sm:w-[30px]" : "h-[30px] w-[30px]"}`}
      style={{ filter: "drop-shadow(0 3px 4px rgba(0,0,0,.35))" }}
    >
      <span
        className={`absolute left-0 top-0 h-[30px] w-[30px] origin-top-left ${compact ? "scale-[0.7333] sm:scale-100" : ""}`}
      >
        <span className="absolute left-0 top-3 h-[11px] w-[14px] rounded-[7px_7px_4px_4px]" style={{ background: "linear-gradient(160deg, #9be7c4, #3fc78a)" }} />
        <span className="absolute left-[1px] top-[5px] h-[9px] w-[9px] rounded-full" style={{ background: "linear-gradient(160deg, #b6f0d6, #45c98c)" }} />
        <span
          className="absolute left-2 top-[14px] h-[13px] w-5 rounded-[10px_10px_5px_5px]"
          style={{ background: "linear-gradient(160deg, #8fc2ff, #3f86f2)", boxShadow: "inset 0 1.5px 1px rgba(255,255,255,.5)" }}
        />
        <span
          className="absolute left-[11.5px] top-[3px] h-[13px] w-[13px] rounded-full"
          style={{ background: "linear-gradient(160deg, #a9d2ff, #4a8df4)", boxShadow: "inset 0 1.5px 1px rgba(255,255,255,.55)" }}
        />
      </span>
    </span>
  );
}

function ToastCalendarIcon({ compact }: { compact?: boolean }) {
  return (
    <span
      className={`relative shrink-0 ${compact ? "h-[22px] w-[22px] sm:h-[30px] sm:w-[30px]" : "h-[30px] w-[30px]"}`}
      style={{ filter: "drop-shadow(0 3px 4px rgba(0,0,0,.35))" }}
    >
      <span
        className={`absolute left-0 top-0 h-[30px] w-[30px] origin-top-left ${compact ? "scale-[0.7333] sm:scale-100" : ""}`}
      >
        <span
          className="absolute left-[3px] top-[6px] h-[21px] w-6 rounded-lg"
          style={{ background: "linear-gradient(160deg, #b9aaff, #7a5cf0)", boxShadow: "inset 0 -3px 5px rgba(70,40,150,.4)" }}
        />
        <span className="absolute left-[3px] top-[6px] h-2 w-6 rounded-t-lg" style={{ background: "linear-gradient(160deg, #6f54e0, #5a40c8)" }} />
        <span className="absolute left-[6px] top-4 h-[9px] w-[18px] rounded-[3px]" style={{ background: "linear-gradient(160deg, #ffffff, #eef0fb)" }} />
        <span className="absolute left-[9px] top-[17px] h-2 w-3 flex items-center justify-center">
          <svg width="12" height="8" viewBox="0 0 12 8" fill="none" stroke="#2ec27a" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
            <path d="M1.5 4.2l2.6 2.6L10.5 1.2" />
          </svg>
        </span>
        <span className="absolute left-[9px] top-[2px] h-[6px] w-[3.5px] rounded-sm" style={{ background: "linear-gradient(180deg, #f0f1f6, #c7c9d6)" }} />
        <span className="absolute left-[18px] top-[2px] h-[6px] w-[3.5px] rounded-sm" style={{ background: "linear-gradient(180deg, #f0f1f6, #c7c9d6)" }} />
      </span>
    </span>
  );
}

function ToastClockIcon({ compact }: { compact?: boolean }) {
  return (
    <span
      className={`relative shrink-0 ${compact ? "h-[22px] w-[22px] sm:h-[30px] sm:w-[30px]" : "h-[30px] w-[30px]"}`}
      style={{ filter: "drop-shadow(0 3px 4px rgba(0,0,0,.35))" }}
    >
      <span
        className={`absolute left-0 top-0 h-[30px] w-[30px] origin-top-left ${compact ? "scale-[0.7333] sm:scale-100" : ""}`}
      >
        <span
          className="absolute left-[2px] top-[2px] h-[26px] w-[26px] rounded-full"
          style={{ background: "linear-gradient(160deg, #ffd79a, #f59e1f)", boxShadow: "inset 0 -3px 6px rgba(150,80,0,.4), inset 0 2px 2px rgba(255,255,255,.55)" }}
        />
        <span className="absolute left-[6px] top-[6px] h-[18px] w-[18px] rounded-full" style={{ background: "linear-gradient(160deg, #fff7e6, #ffe6bd)" }} />
        <span className="absolute left-[14.2px] top-[9px] h-[7px] w-[1.8px] rounded-sm" style={{ background: "#c47a08" }} />
        <span className="absolute left-[15px] top-[14px] h-[1.8px] w-[6px] rounded-sm" style={{ background: "#c47a08" }} />
        <span
          className="absolute left-[18px] top-[17px] h-[11px] w-[11px] rounded-full flex items-center justify-center"
          style={{ background: "linear-gradient(160deg, #79e6a8, #25b46c)", boxShadow: "inset 0 1px 1px rgba(255,255,255,.5)" }}
        >
          <svg width="8" height="8" viewBox="0 0 12 12" fill="none" stroke="#ffffff" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
            <path d="M6 2v7M3 6l3 3 3-3" />
          </svg>
        </span>
      </span>
    </span>
  );
}

function ToastBellIcon() {
  return (
    <span className="relative shrink-0 h-[30px] w-[30px]" style={{ filter: "drop-shadow(0 3px 4px rgba(0,0,0,.3))" }}>
      <span
        className="absolute left-[5px] top-1 h-[18px] w-5 rounded-[11px_11px_6px_6px]"
        style={{ background: "linear-gradient(160deg, #ffd98e, #f7ab1f)", boxShadow: "inset 0 -3px 5px rgba(160,90,0,.4), inset 0 2px 1.5px rgba(255,255,255,.6)" }}
      />
      <span className="absolute left-1 top-[18px] h-1.5 w-[22px] rounded-md" style={{ background: "linear-gradient(160deg, #ffcf7a, #ef9e12)" }} />
      <span className="absolute left-[12.5px] top-[1px] h-[5px] w-[5px] rounded-full" style={{ background: "linear-gradient(160deg, #ffe3a6, #f3a417)" }} />
      <span className="absolute left-3 top-[23px] h-[6px] w-[6px] rounded-full" style={{ background: "linear-gradient(160deg, #ffe3a6, #ef9e12)" }} />
      <span
        className="absolute left-[19px] top-0 h-[11px] w-[11px] rounded-full"
        style={{ background: "linear-gradient(160deg, #ff8d8d, #f0463f)", boxShadow: "inset 0 1px 1px rgba(255,255,255,.5)" }}
      />
    </span>
  );
}

function ToastHourglassIcon() {
  return (
    <span className="relative shrink-0 h-[30px] w-[30px] animate-hourglass-flip" style={{ filter: "drop-shadow(0 3px 4px rgba(0,0,0,.3))" }}>
      <span
        className="absolute left-[7px] top-1 h-[22px] w-4"
        style={{
          clipPath: "polygon(0 0, 100% 0, 58% 50%, 100% 100%, 0 100%, 42% 50%)",
          background: "linear-gradient(160deg, #fff5de, #ffe6b3)",
          boxShadow: "inset 0 2px 1px rgba(255,255,255,.6)",
        }}
      />
      <span
        className="absolute left-[9px] top-[7px] h-2 w-3"
        style={{ clipPath: "polygon(0 0, 100% 0, 50% 100%)", background: "linear-gradient(160deg, #ffbf57, #f59e1f)" }}
      />
      <span
        className="absolute left-[11px] top-[18px] h-[6px] w-2"
        style={{ clipPath: "polygon(50% 0, 0 100%, 100% 100%)", background: "linear-gradient(160deg, #ffbf57, #f08f10)" }}
      />
      <span className="absolute left-[14.4px] top-[14px] h-1 w-[1.6px] rounded-sm" style={{ background: "#f59e1f" }} />
      <span className="absolute left-[5px] top-[2.5px] h-1 w-5 rounded-sm" style={{ background: "linear-gradient(160deg, #ffd98e, #e9920f)" }} />
      <span className="absolute left-[5px] top-[23.5px] h-1 w-5 rounded-sm" style={{ background: "linear-gradient(160deg, #ffd98e, #e9920f)" }} />
    </span>
  );
}

function StatusBadge({ s }: { s: Status }) {
  const map: Record<Status, { bg: string; fg: string }> = {
    응답완료: { bg: "#E6F9F1", fg: "#009B72" },
    응답대기: { bg: "#F2F3F5", fg: "#5F6673" },
    불가: { bg: "#FFE8EA", fg: "#E53945" },
    미가입: { bg: "#EFEAFB", fg: "#7C5BD6" },
    미발송: { bg: "#FFF4E0", fg: "#B46213" },
  };
  const icon =
    s === "불가" ? <Ban className="h-3 w-3" /> : s === "미가입" ? <UserX className="h-3 w-3" /> : null;
  return (
    <span
      style={{ backgroundColor: map[s].bg, color: map[s].fg }}
      className="inline-flex items-center gap-1 px-2.5 h-6 rounded-full text-[11px] font-bold whitespace-nowrap"
    >
      {icon}
      {s}
    </span>
  );
}
