import { useState } from "react";

import { Reveal } from "@/components/Reveal";
import { MUTED, DISPLAY_FONT, SECTION, TITLE, WRAP } from "./ui";

const MAX_MEMBERS = 50;

// 체중 60kg, 시속 8km 달리기(8.3 METs) 기준
const KCAL_PER_MINUTE = (8.3 * 3.5 * 60) / 200;
const KM_PER_MINUTE = 8 / 60;
const RICE_BOWL_KCAL = 300;
const MARATHON_MINUTES = 42.195 / KM_PER_MINUTE;

/** 한 달에 쓴 시간(분)을 운동으로 바꿔 말해준다 */
function workoutFor(minutes: number) {
  if (minutes < 60) return `${(minutes * KM_PER_MINUTE).toFixed(1)}km 러닝을 한 번 할 수 있어요.`;
  if (minutes < MARATHON_MINUTES)
    return `한 시간 하체 운동을 ${Math.floor(minutes / 60)}번 더 할 수 있어요.`;
  if (minutes < 1200)
    return `마라톤 풀코스를 ${Math.floor(minutes / MARATHON_MINUTES)}번 완주할 수 있어요.`;
  if (minutes < 2250) return "서울에서 대전까지 달려갈 수 있어요.";
  if (minutes < 3000) return "서울에서 대구까지 달려갈 수 있어요.";
  return "서울에서 부산까지 달려갈 수 있어요.";
}

function Choice({
  label,
  values,
  unit,
  value,
  onChange,
}: {
  label: string;
  values: number[];
  unit: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <div role="group" aria-label={label} className="mt-3 flex flex-wrap gap-2">
      {values.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={option === value}
          onClick={() => onChange(option)}
          className={`h-11 min-w-[64px] rounded-[9px] px-4 text-[15px] font-semibold tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#21171C] ${option === value ? "bg-[#21171C] text-white" : "bg-[#F6F0E7] hover:bg-[#EDE3D5]"}`}
        >
          {option}
          {unit}
        </button>
      ))}
    </div>
  );
}

/** 지금 일정 맞추는 데 쓰는 시간을 직접 계산해 본다 */
export function TimeCost() {
  const [members, setMembers] = useState(10);
  const [minutes, setMinutes] = useState(5);
  const total = members * minutes * 4;
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  const kcal = Math.round((total * KCAL_PER_MINUTE) / 10) * 10;

  return (
    <section data-scroll="pass" className={SECTION}>
      <div
        className={`${WRAP} grid items-center gap-12 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]`}
      >
        <div>
          <Reveal>
            <h2 className={`${TITLE} lg:whitespace-nowrap`}>
              매주 흩어지는 시간,
              <br />
              <span className={MUTED}>한 달이면 얼마나 될까요?</span>
            </h2>
          </Reveal>
          <div className="mt-10 max-w-[460px] space-y-8">
            <div>
              <p className="flex items-baseline justify-between text-[15px] font-semibold">
                일정을 맞추는 회원
                <span className="text-[20px] tabular-nums text-[#B80049]">{members}명</span>
              </p>
              <Choice
                label="일정을 맞추는 회원"
                values={[3, 5, 10, 20]}
                unit="명"
                value={members}
                onChange={setMembers}
              />
              <input
                type="range"
                min={1}
                max={MAX_MEMBERS}
                value={members}
                onChange={(event) => setMembers(Number(event.target.value))}
                aria-label="회원 수 자유롭게 고르기"
                aria-valuetext={`${members}명`}
                className="mt-3 h-11 w-full cursor-pointer accent-[#F5146E]"
              />
              <p aria-hidden="true" className={`flex justify-between text-[13px] ${MUTED}`}>
                <span>1명</span>
                <span>{MAX_MEMBERS}명</span>
              </p>
            </div>
            <div>
              <p className="text-[15px] font-semibold">한 명당 한 주에 쓰는 시간</p>
              <Choice
                label="한 명당 한 주에 쓰는 시간"
                values={[3, 5, 10, 15]}
                unit="분"
                value={minutes}
                onChange={setMinutes}
              />
            </div>
          </div>
        </div>
        <div style={{ transform: "translateY(calc((0.5 - var(--t, 0.5)) * 90px))" }}>
          <p className={`text-[17px] ${MUTED}`}>지금 일정 맞추는 데 쓰는 시간</p>
          <output
            aria-live="polite"
            className="mt-2 block whitespace-nowrap text-[clamp(44px,6.2vw,80px)] leading-[1.15] text-[#F5146E]"
            style={DISPLAY_FONT}
          >
            {[hours && `${hours}시간`, rest && `${rest}분`].filter(Boolean).join(" ")}
          </output>
          <p className={`mt-3 text-[14px] ${MUTED}`}>
            {members}명 × {minutes}분 × 4주로 계산했어요
          </p>
          <div className="mt-7 rounded-[20px] bg-[#F6F0E7] p-6 sm:p-7">
            <p className={`text-[15px] ${MUTED}`}>이 시간에 운동하면</p>
            <p className="mt-1.5 min-h-[2.7em] text-[clamp(22px,2.2vw,28px)] font-semibold leading-[1.35] tracking-[-0.03em] [word-break:keep-all] sm:min-h-0">
              {workoutFor(total)}
            </p>
            <p className="mt-4 border-t border-[#E0D3C3] pt-4 text-[16px] leading-relaxed [word-break:keep-all]">
              달리기라면 약{" "}
              <b className="tabular-nums text-[#B80049]">{kcal.toLocaleString("ko-KR")}kcal</b>,{" "}
              {kcal < RICE_BOWL_KCAL * 0.75
                ? "밥 반 공기"
                : `밥 ${Math.round(kcal / RICE_BOWL_KCAL)}공기`}
              만큼 더 태워요.
            </p>
            <p className={`mt-2 text-[12px] ${MUTED}`}>체중 60kg, 시속 8km로 달릴 때 기준</p>
          </div>
        </div>
      </div>
    </section>
  );
}
