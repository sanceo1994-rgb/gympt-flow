import { useState } from "react";

import { BUTTON, MUTED } from "./ui";

const DAYS = ["월", "화", "수", "목", "금"];
const HOURS = ["07:00", "09:00", "12:00", "18:00", "19:00", "20:00"];

/** 회원처럼 시간을 골라보는 작은 체험. 아무것도 저장하거나 보내지 않는다 */
export function TryPicking() {
  const [day, setDay] = useState("월");
  const [picks, setPicks] = useState<string[]>([]);
  const [sent, setSent] = useState(false);

  const toggle = (time: string) =>
    setPicks((now) => (now.includes(time) ? now.filter((item) => item !== time) : [...now, time]));
  const ordered = DAYS.flatMap((name) => HOURS.map((hour) => `${name} ${hour}`)).filter((time) =>
    picks.includes(time),
  );

  return (
    <div className="flex min-h-[440px] flex-col rounded-[20px] bg-[#F6F0E7] p-6 sm:p-9">
      {sent ? (
        <div role="status" className="my-auto">
          <p className="text-[clamp(24px,2.6vw,34px)] font-semibold leading-[1.3] tracking-[-0.03em]">
            끝났어요. 정말 이게 다예요.
          </p>
          <ul className="mt-5 flex flex-wrap gap-2">
            {ordered.map((time) => (
              <li
                key={time}
                className="rounded-[8px] bg-[#FFDCE8] px-3 py-2 text-[15px] font-semibold tabular-nums text-[#B80049]"
              >
                {time}
              </li>
            ))}
          </ul>
          <p className={`mt-5 text-[15px] leading-relaxed [word-break:keep-all] ${MUTED}`}>
            실제로는 다른 회원의 응답까지 모아 시간표를 추천해요.
          </p>
          <button
            type="button"
            onClick={() => {
              setPicks([]);
              setSent(false);
            }}
            className="mt-6 text-[15px] font-semibold underline underline-offset-4"
          >
            다시 골라보기
          </button>
        </div>
      ) : (
        <>
          <p className="text-[clamp(22px,2.2vw,28px)] font-semibold tracking-[-0.03em]">
            다음 운동, 언제가 좋으세요?
          </p>
          <div role="group" aria-label="요일" className="mt-6 grid grid-cols-5 gap-1.5">
            {DAYS.map((name) => {
              const count = picks.filter((time) => time.startsWith(name)).length;
              return (
                <button
                  key={name}
                  type="button"
                  aria-pressed={day === name}
                  onClick={() => setDay(name)}
                  className={`relative h-12 rounded-[10px] text-[16px] font-semibold transition-colors ${day === name ? "bg-[#21171C] text-white" : "bg-[#EADFD0] hover:bg-[#E0D3C3]"}`}
                >
                  {name}
                  {count > 0 && (
                    <span className="absolute -right-1 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-[#DB0058] text-[11px] text-white">
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <div
            role="group"
            aria-label={`${day}요일 시간`}
            className="mt-3 grid grid-cols-3 gap-1.5"
          >
            {HOURS.map((hour) => {
              const on = picks.includes(`${day} ${hour}`);
              return (
                <button
                  key={hour}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(`${day} ${hour}`)}
                  className={`h-14 rounded-[10px] text-[16px] font-semibold tabular-nums transition-[background-color,color,scale] active:scale-95 ${on ? "bg-[#DB0058] text-white" : "bg-white hover:bg-[#FFE9F0]"}`}
                >
                  {hour}
                </button>
              );
            })}
          </div>
          <div className="mt-auto flex items-center justify-between gap-4 pt-7">
            <p className={`text-[15px] ${MUTED}`}>
              {picks.length ? `${picks.length}개 골랐어요` : "되는 시간을 모두 눌러보세요"}
            </p>
            <button
              type="button"
              disabled={!picks.length}
              onClick={() => setSent(true)}
              className={`${BUTTON} h-12 shrink-0 px-6 text-[15px] disabled:bg-[#D9CBBB] disabled:text-[#6B5750]`}
            >
              보내기
            </button>
          </div>
        </>
      )}
    </div>
  );
}
