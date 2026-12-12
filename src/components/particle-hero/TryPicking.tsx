import { Ban, Check, X } from "lucide-react";
import { Fragment, useState } from "react";

import { HOUR_CELLS, formatHourPick } from "@/lib/maximize-schedule";
import { getWeekDates } from "@/lib/week-dates";
import { MUTED } from "./ui";

// 실제 회원 예약 화면(/booking)과 같은 모양의 체험. 아무것도 저장하거나 보내지 않는다

const DAYS = ["월", "화", "수", "목", "금", "토", "일"];
const HOURS = [10, 11, 12, 18, 19, 20, 21];

/** 다른 회원이 먼저 고른 수 (줄: 시간, 칸: 요일). -1은 닫힌 시간 */
const OTHERS = [
  [1, 0, 2, 0, 0, 3, -1],
  [0, 1, 0, 0, 1, 2, -1],
  [-1, 0, 0, 1, 0, 1, -1],
  [0, 2, 0, 1, 2, -1, -1],
  [4, 3, 4, 2, 3, -1, -1],
  [3, 1, 2, 0, 4, -1, -1],
  [0, -1, 1, 0, 0, -1, -1],
];

const label = (key: string, minutes: number[]) => {
  const [day, hour] = key.split("-");
  return formatHourPick(day, Number(hour), minutes);
};

export function TryPicking() {
  const [picks, setPicks] = useState<Map<string, number[]>>(new Map());
  const [active, setActive] = useState<string | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [sent, setSent] = useState(false);
  const dates = getWeekDates(1);

  const setMinutes = (key: string, minutes: number[]) =>
    setPicks((previous) => {
      const next = new Map(previous);
      if (minutes.length) next.set(key, minutes);
      else next.delete(key);
      return next;
    });

  // 처음 누르면 한 시간을 통째로 고르고 10분 칸을 연다. 열린 칸을 다시 누르면 지운다
  const toggle = (key: string) => {
    if (!picks.has(key)) {
      setMinutes(key, HOUR_CELLS);
      setActive(key);
    } else if (active === key) {
      setMinutes(key, []);
      setActive(null);
    } else setActive(key);
  };

  const toggleMinute = (key: string, minute: number) => {
    const now = picks.get(key) ?? [];
    setMinutes(
      key,
      now.includes(minute)
        ? now.filter((item) => item !== minute)
        : [...now, minute].sort((a, b) => a - b),
    );
  };

  const ordered = DAYS.flatMap((day) => HOURS.map((hour) => `${day}-${hour}`)).filter((key) =>
    picks.has(key),
  );
  const locked = sent || unavailable;
  const started = picks.size > 0 || active !== null || unavailable;

  return (
    <div className="relative flex min-w-0 flex-col rounded-[20px] border border-[#EADFD0] bg-white p-3.5 pt-6 sm:p-7">
      <div className="px-1 sm:px-0">
        <p className="text-[clamp(22px,2.2vw,28px)] font-semibold tracking-[-0.03em]">
          다음 운동, 언제가 좋으세요?
        </p>
        <p className={`mt-1 text-[15px] [word-break:keep-all] ${MUTED}`}>
          되는 시간을 누르고, 아래에서 10분 단위로 다듬어 보세요.
        </p>
      </div>

      <div className="mt-5 grid grid-cols-[26px_repeat(7,minmax(0,1fr))] gap-1 sm:grid-cols-[40px_repeat(7,minmax(0,1fr))] sm:gap-1.5">
        <span />
        {DAYS.map((day, i) => (
          <p
            key={day}
            className={`pb-2 text-center leading-tight ${i === 5 ? "text-blue-600" : i === 6 ? "text-red-600" : ""}`}
          >
            <span className="block text-[12px] font-semibold opacity-70">{day}</span>
            <span className="mt-1 block text-[16px] font-extrabold tabular-nums">
              {dates[i].getDate()}
            </span>
          </p>
        ))}
        {HOURS.map((hour, row) => (
          <Fragment key={hour}>
            <span className="flex items-center justify-center text-[12px] font-semibold tabular-nums text-ink/60 sm:text-[13px]">
              {hour}
              <span className="sr-only sm:not-sr-only">시</span>
            </span>
            {DAYS.map((day, column) => {
              const key = `${day}-${hour}`;
              const mine = picks.get(key) ?? [];
              const others = OTHERS[row][column];
              const closed = others < 0;
              const whole = mine.length === HOUR_CELLS.length;
              return (
                <button
                  key={key}
                  type="button"
                  disabled={closed || locked}
                  aria-pressed={mine.length > 0}
                  aria-label={`${label(key, mine.length ? mine : HOUR_CELLS)}${closed ? ", 닫힌 시간" : `, 다른 회원 ${others}명 선택`}`}
                  onClick={() => toggle(key)}
                  className={`relative h-11 overflow-hidden rounded-[10px] transition sm:rounded-[12px] ${
                    closed
                      ? ""
                      : `${whole ? "heat-5" : others ? `heat-${others}` : "bg-[#f4f4f6]"} enabled:hover:ring-2 enabled:hover:ring-inset enabled:hover:ring-primary/50 enabled:active:scale-95`
                  } ${active === key && !locked ? "ring-2 ring-ink ring-offset-2" : ""}`}
                >
                  {mine.length > 0 && !whole && (
                    <span className="absolute inset-0 flex" aria-hidden="true">
                      {HOUR_CELLS.map((minute) => (
                        <span
                          key={minute}
                          className={`flex-1 ${mine.includes(minute) ? "bg-primary" : ""}`}
                        />
                      ))}
                    </span>
                  )}
                  {closed && (
                    <span className="absolute inset-0 m-auto h-0.5 w-2.5 rounded-full bg-ink/15" />
                  )}
                  {whole && (
                    <Check className="absolute inset-0 m-auto h-5 w-5 text-white" strokeWidth={3} />
                  )}
                </button>
              );
            })}
          </Fragment>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 px-1 text-[13px] text-ink/65 sm:px-0">
        <span className="inline-flex items-center gap-2">
          비어 있음
          <span className="flex gap-1" aria-hidden="true">
            {["bg-[#f4f4f6]", "heat-1", "heat-2", "heat-3", "heat-4"].map((tone) => (
              <span key={tone} className={`h-3.5 w-3.5 rounded-[4px] ${tone}`} />
            ))}
          </span>
          다른 회원이 많이 고름
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-0.5 w-2.5 rounded-full bg-ink/25" /> 닫힌 시간
        </span>
      </div>

      {/* 실제 화면의 하단 플로팅 바. 시간을 누르면 올라온다 */}
      <div
        data-bottom-floating={started ? "tall" : undefined}
        className="sticky bottom-3 z-10 mt-5 flex min-h-[128px] flex-col justify-end"
      >
        {!started ? (
          <p className={`my-auto text-center text-[15px] ${MUTED}`}>시간을 하나 눌러보세요</p>
        ) : (
          <div className="rounded-[24px] bg-ink p-3 text-white shadow-[0_16px_50px_rgba(0,0,0,0.28)] animate-in fade-in slide-in-from-bottom-6 duration-300 motion-reduce:animate-none">
            {active && !locked && (
              <div
                role="group"
                aria-label="10분 단위 선택"
                className="mb-2.5 flex items-center gap-2"
              >
                <span className="shrink-0 text-[14px] font-extrabold tabular-nums">
                  {label(active, HOUR_CELLS)}
                </span>
                <div className="grid flex-1 grid-cols-6 gap-1">
                  {HOUR_CELLS.map((minute) => {
                    const on = picks.get(active)?.includes(minute) ?? false;
                    return (
                      <button
                        key={minute}
                        type="button"
                        aria-pressed={on}
                        aria-label={`${minute}분부터 10분`}
                        onClick={() => toggleMinute(active, minute)}
                        className={`h-10 rounded-lg text-[13px] font-extrabold tabular-nums transition ${on ? "bg-primary text-white" : "bg-white/15 text-white/70 hover:bg-white/25"}`}
                      >
                        :{String(minute).padStart(2, "0")}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            <div className="flex items-center gap-2.5">
              {!sent && (
                <button
                  type="button"
                  aria-pressed={unavailable}
                  onClick={() => setUnavailable(!unavailable)}
                  className={`inline-flex h-12 shrink-0 items-center gap-1 rounded-2xl px-3 text-[13px] font-bold transition ${unavailable ? "bg-destructive" : "bg-white/10 hover:bg-white/20"}`}
                >
                  <Ban className="h-3.5 w-3.5" /> PT 불가
                </button>
              )}
              <div className="min-w-0 flex-1">
                {sent ? (
                  <p className="flex items-center gap-1.5 pl-1 text-[14px] font-semibold text-white/90 [word-break:keep-all]">
                    <Check className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
                    {unavailable
                      ? "‘이번 주 PT 불가’로 트레이너에게 전달됐어요"
                      : `${ordered.length}개 시간이 트레이너에게 전달됐어요`}
                  </p>
                ) : unavailable ? (
                  <p className="text-[13px] font-semibold [word-break:keep-all]">
                    이번 주는 PT가 어려워요.
                  </p>
                ) : (
                  <div className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none]">
                    {ordered.map((key) => (
                      <span
                        key={key}
                        className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full bg-white/15 pl-2.5 pr-1.5 text-[13px] font-bold"
                      >
                        <button type="button" onClick={() => setActive(key)}>
                          {label(key, picks.get(key)!)}
                        </button>
                        <button
                          type="button"
                          aria-label={`${label(key, picks.get(key)!)} 선택 취소`}
                          onClick={() => {
                            setMinutes(key, []);
                            if (active === key) setActive(null);
                          }}
                          className="opacity-70 hover:opacity-100"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <button
                type="button"
                disabled={!sent && !unavailable && picks.size === 0}
                onClick={() => {
                  setSent(!sent);
                  setActive(null);
                }}
                className="inline-flex h-12 shrink-0 items-center gap-1 rounded-2xl bg-primary px-4 text-[15px] font-bold hover:brightness-110 disabled:opacity-40"
              >
                {sent ? "수정 제출" : "제출"} <Check className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 제출하면 트레이너에게 알림이 간 것을 보여준다 */}
      <div role="status" className="pointer-events-none absolute inset-x-4 top-4 z-20">
        {sent && (
          <div className="mx-auto flex w-fit items-center gap-2.5 rounded-2xl bg-ink px-4 py-3 text-white shadow-[0_16px_50px_rgba(0,0,0,0.28)] animate-in fade-in slide-in-from-top-4 duration-300 motion-reduce:animate-none">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary">
              <Check className="h-4 w-4" />
            </span>
            <span>
              <b className="block text-[14px] leading-tight">PT쌤에게 알림이 갔어요</b>
              <span className="mt-0.5 block text-[12px] text-white/70">
                {unavailable ? "이번 주 PT 불가" : `고른 시간 ${ordered.length}개`}
              </span>
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
