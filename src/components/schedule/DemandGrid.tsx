import { Check, Lock, LockOpen } from "lucide-react";
import React, { useRef, type ReactNode } from "react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

// 실제 일정 화면(/schedule)과 체험 화면(/demo/trainer)이 함께 쓰는 "학생 선택 현황" 시간표.

const DAYS = ["월", "화", "수", "목", "금", "토", "일"];

const pad = (hour: number) => String(hour).padStart(2, "0");

/** "월-19" → "월요일 19시" */
export function slotLabel(key: string) {
  const [day, hour] = key.split("-");
  return `${day}요일 ${pad(Number(hour))}시`;
}

function heatLevel(count: number) {
  return Math.min(4, Math.max(0, count));
}

/**
 * 칸 안의 이름. 넘치면 잘리는 대신 "+3명"으로 줄이고, 전체 명단은 칸을 눌러서 본다.
 * 휴대폰은 1명, 넓은 화면은 2명까지 보인다.
 */
function SlotNames({
  names,
  tone,
  avatarOf,
}: {
  names: string[];
  tone: "light" | "heat" | "closed";
  avatarOf?: (name: string) => string | null | undefined;
}) {
  const chip = {
    light: "border-black/10 bg-white/85 text-ink",
    heat: "border-white/40 bg-black/15 text-white",
    closed: "border-ink/10 bg-[#f4f4f6] text-ink/45",
  }[tone];
  const more = { light: "text-ink", heat: "text-white", closed: "text-ink/45" }[tone];
  return (
    <span className="flex min-h-[52px] w-full flex-col items-center justify-center gap-0.5 px-0.5 py-1 sm:min-h-[56px] sm:gap-1 sm:px-1">
      {names.slice(0, 2).map((name, index) => {
        const avatar = avatarOf?.(name);
        return (
          <span
            key={name}
            className={`max-w-full items-center gap-1 rounded-full border px-1 py-0.5 text-[10.5px] font-extrabold leading-tight sm:px-2 sm:text-[12px] ${index ? "hidden sm:inline-flex" : "inline-flex"} ${chip}`}
          >
            {avatar && (
              <img
                src={avatar}
                alt=""
                className={`-ml-1 hidden h-4 w-4 shrink-0 rounded-full object-cover lg:block ${tone === "closed" ? "opacity-50 grayscale" : ""}`}
              />
            )}
            <span className="truncate">{name}</span>
          </span>
        );
      })}
      {names.length > 1 && (
        <span className={`text-[10.5px] font-extrabold leading-tight sm:hidden ${more}`}>
          +{names.length - 1}명
        </span>
      )}
      {names.length > 2 && (
        <span className={`hidden text-[11.5px] font-extrabold leading-tight sm:inline ${more}`}>
          +{names.length - 2}명
        </span>
      )}
    </span>
  );
}

export function DemandGrid({
  hours,
  weekDates,
  todayIndex,
  picks,
  closed,
  pending = NO_PENDING,
  editable,
  isOutOfRange,
  avatarOf,
  onToggle,
  onOpen,
  onToggleDay,
  onToggleHour,
}: {
  hours: number[];
  weekDates: Date[];
  todayIndex: number;
  picks: Record<string, string[]>;
  closed: Set<string>;
  /** 저장 전, 열림/닫힘이 바뀔 칸 */
  pending?: Set<string>;
  /**
   * true면 트레이너가 시간을 바꿀 수 있다.
   * 아무도 고르지 않은 칸은 누르면 바로 닫히거나 열리고, 누가 고른 칸은 명단을 먼저 연다.
   */
  editable: boolean;
  isOutOfRange?: (dayIndex: number, hour: number) => boolean;
  avatarOf?: (name: string) => string | null | undefined;
  onToggle: (key: string) => void;
  onOpen: (key: string) => void;
  onToggleDay: (day: string) => void;
  onToggleHour: (hour: number) => void;
}) {
  return (
    <>
      <div className="grid grid-cols-[26px_repeat(7,minmax(0,1fr))] gap-1 pb-2.5 sm:grid-cols-[44px_repeat(7,minmax(0,1fr))] sm:gap-1.5">
        <div />
        {DAYS.map((day, i) => {
          const isToday = i === todayIndex;
          const tone = i === 5 ? "text-blue-600" : i === 6 ? "text-red-600" : "";
          return (
            <button
              key={day}
              type="button"
              onClick={() => onToggleDay(day)}
              disabled={!editable}
              className="rounded-xl py-1 text-center leading-tight transition enabled:hover:bg-surface-muted disabled:cursor-default"
              title="이 요일 전체 닫기/열기 토글"
            >
              <p
                className={`text-[12px] font-semibold ${isToday ? "text-primary" : tone || "text-ink/60"}`}
              >
                {day}
              </p>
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
        {hours.map((hour) => (
          <React.Fragment key={hour}>
            <button
              type="button"
              onClick={() => onToggleHour(hour)}
              disabled={!editable}
              className="flex items-center justify-center rounded-lg text-[12px] font-semibold tabular-nums text-ink/60 transition enabled:hover:bg-surface-muted disabled:cursor-default sm:text-[13px]"
              title="이 시간 전체 닫기/열기 토글"
            >
              {hour}
              <span className="sr-only sm:not-sr-only">시</span>
            </button>
            {DAYS.map((day, dayIndex) => {
              const key = `${day}-${hour}`;
              const names = picks[key] ?? [];
              const outOfRange = isOutOfRange?.(dayIndex, hour) ?? false;
              const isClosed = outOfRange || closed.has(key);
              const isPending = pending.has(key);
              const willBeClosed = isClosed !== isPending; // XOR
              const level = heatLevel(names.length);
              return (
                <button
                  key={key}
                  type="button"
                  disabled={outOfRange && names.length === 0}
                  onClick={() =>
                    editable && !outOfRange && names.length === 0 ? onToggle(key) : onOpen(key)
                  }
                  aria-label={`${slotLabel(key)}, ${names.length ? `${names.join(", ")} 선택` : "선택한 회원 없음"}${willBeClosed ? ", 닫힌 시간" : ""}`}
                  title={names.length ? names.join(", ") : "선택한 학생 없음"}
                  className={`group relative min-h-[52px] overflow-hidden rounded-[10px] transition disabled:cursor-default sm:min-h-[56px] sm:rounded-[12px]
                    ${willBeClosed ? "border border-dashed border-ink/20 bg-white" : level === 0 ? "bg-[#f4f4f6]" : `heat-${level}`}
                    ${isPending ? "ring-2 ring-inset ring-ink" : ""}
                    enabled:hover:ring-2 enabled:hover:ring-inset enabled:hover:ring-primary/50 enabled:active:scale-[0.97]
                  `}
                >
                  {names.length > 0 ? (
                    <SlotNames
                      names={names}
                      tone={willBeClosed ? "closed" : level >= 4 ? "heat" : "light"}
                      avatarOf={avatarOf}
                    />
                  ) : null}
                  {willBeClosed && (
                    <Lock
                      className={
                        names.length
                          ? "absolute left-1 top-1 h-2.5 w-2.5 text-ink/40"
                          : "absolute inset-0 m-auto h-3.5 w-3.5 text-ink/30"
                      }
                    />
                  )}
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
    </>
  );
}

const NO_PENDING = new Set<string>();

/** 창이 닫히는 애니메이션 동안 마지막 내용을 그대로 보여준다 */
function useLastOpen<T>(open: boolean, value: T) {
  const last = useRef(value);
  if (open) last.current = value;
  return last.current;
}

/** 칸을 누르면 아래에서 올라오는 명단. 여기서 바로 닫거나 다시 열 수 있다 */
export function SlotSheet({
  slotKey: openKey,
  avatarOf,
  renderName = (name) => name,
  onClose,
  onToggleClosed,
  ...current
}: {
  slotKey: string | null;
  names: string[];
  isClosed: boolean;
  canChange: boolean;
  /** 지금 시간표에서 이 시간에 배정된 회원 */
  assignedNames: string[];
  avatarOf?: (name: string) => string | null | undefined;
  renderName?: (name: string) => ReactNode;
  onClose: () => void;
  onToggleClosed: () => void;
}) {
  const { slotKey, names, isClosed, canChange, assignedNames } = useLastOpen(openKey !== null, {
    slotKey: openKey,
    ...current,
  });
  return (
    <Sheet open={openKey !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side="bottom"
        className="mx-auto max-h-[80dvh] w-full max-w-[560px] overflow-y-auto rounded-t-[28px] border-0 px-5 pb-6 pt-7 sm:px-7"
      >
        <SheetHeader className="text-left">
          <SheetTitle className="flex items-center gap-2 text-[22px] font-black text-ink">
            {slotKey && slotLabel(slotKey)}
            {isClosed && (
              <span className="inline-flex items-center gap-1 rounded-full bg-surface-muted px-2.5 py-1 text-[12px] font-bold text-ink-soft">
                <Lock className="h-3 w-3" /> 닫힌 시간
              </span>
            )}
          </SheetTitle>
          <SheetDescription className="text-[14px]">
            {names.length
              ? `가능하다고 답한 회원 ${names.length}명`
              : "아직 이 시간을 고른 회원이 없어요."}
          </SheetDescription>
        </SheetHeader>
        {names.length > 0 && (
          <ul className="mt-4 grid grid-cols-2 gap-2">
            {names.map((name) => {
              const avatar = avatarOf?.(name);
              return (
                <li
                  key={name}
                  className={`flex min-h-12 min-w-0 items-center gap-2 rounded-2xl bg-surface-muted px-3 ${isClosed ? "text-ink/45" : "text-ink"}`}
                >
                  {avatar ? (
                    <img
                      src={avatar}
                      alt=""
                      className={`h-8 w-8 shrink-0 rounded-full object-cover ${isClosed ? "opacity-50 grayscale" : ""}`}
                    />
                  ) : (
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white text-[12px] font-black">
                      {name[0]}
                    </span>
                  )}
                  <span className="min-w-0 truncate text-[14px] font-extrabold">
                    {renderName(name)}
                  </span>
                  {assignedNames.includes(name) && (
                    <span className="ml-auto shrink-0 rounded-full bg-primary px-2 py-0.5 text-[11px] font-bold text-white">
                      배정
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {canChange && (
          <button
            type="button"
            onClick={onToggleClosed}
            className={`mt-5 inline-flex h-12 w-full items-center justify-center gap-1.5 rounded-2xl text-[15px] font-bold ${isClosed ? "bg-primary text-white" : "bg-ink text-white"}`}
          >
            {isClosed ? <LockOpen className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
            {isClosed ? "이 시간 다시 열기" : "이 시간 닫기"}
          </button>
        )}
      </SheetContent>
    </Sheet>
  );
}

/** 회원이 이미 고른 시간을 닫으려 할 때 한 번 더 묻는다 */
export function CloseWarning({
  slots: openSlots,
  fixedNames: openFixedNames,
  onCancel,
  onConfirm,
}: {
  /** 회원이 고른, 닫으려는 시간들. 비어 있으면 열리지 않는다 */
  slots: { key: string; names: string[] }[];
  /** 이 시간에 이미 확정되어 그대로 유지되는 회원 */
  fixedNames: string[];
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const open = openSlots.length > 0;
  const { slots, fixedNames } = useLastOpen(open, {
    slots: openSlots,
    fixedNames: openFixedNames,
  });
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onCancel()}>
      <DialogContent className="max-w-[520px]">
        <DialogHeader>
          <DialogTitle>이 시간을 고른 회원이 있어요. 그래도 닫을까요?</DialogTitle>
          <DialogDescription className="leading-relaxed">
            회원이 고른 기록은 지워지지 않아요. 닫은 시간만 빼고 시간표를 다시 짜고, 다시 열면
            그대로 돌아와요.
          </DialogDescription>
        </DialogHeader>
        <ul className="max-h-[36dvh] space-y-3 overflow-y-auto rounded-2xl bg-surface-muted p-4">
          {slots.map((slot) => (
            <li key={slot.key}>
              <p className="text-[14px] font-extrabold text-ink">
                {slotLabel(slot.key)}{" "}
                <span className="font-bold text-primary">{slot.names.length}명</span>
              </p>
              <p className="mt-0.5 text-[13px] leading-relaxed text-ink-soft">
                {slot.names.join(", ")}
              </p>
            </li>
          ))}
        </ul>
        {fixedNames.length > 0 && (
          <p className="text-[13px] font-semibold leading-relaxed text-ink">
            이미 확정된 {fixedNames.join(", ")}님의 수업은 그대로 유지돼요.
          </p>
        )}
        <DialogFooter>
          <button
            type="button"
            onClick={onCancel}
            className="h-11 rounded-full border border-border bg-white px-5 text-[14px] font-bold"
          >
            취소
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-full bg-primary px-5 text-[14px] font-extrabold text-white"
          >
            <Check className="h-4 w-4" /> 닫고 다시 짜기
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
