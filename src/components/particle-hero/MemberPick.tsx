import { createStepHeadDriver, StepHead } from "./StepHead";
import { MUTED, PANEL, smooth, span } from "./ui";

// 회원 쪽: 되는 시간을 고르고 → 급하면 빈칸으로 옮기고 → 당일에 카톡으로 다시 알림을 받는다

const DAYS = ["월", "화", "수", "목", "금"];
const HOURS = ["10:00", "14:00", "19:00", "20:00"];
const PICKS = ["2-1", "3-1", "0-3", "2-4"]; // 누르는 순서대로 (줄-요일)
const BOOKED = "2-1"; // 화 19:00 로 확정
const MOVED = "3-3"; // 목 20:00 로 옮김
const EMPTY = ["0-0", "1-1", "0-2", "3-2", "1-3", "3-3", "1-4"]; // 확정 뒤 남은 칸

const STEPS = [
  {
    tab: "시간 고르기",
    title: ["되는 시간만 톡,", "눈치 볼 필요 없어요."],
    note: "늦게 골라도 밀리지 않아요.",
  },
  {
    tab: "급할 때 바꾸기",
    title: ["급한 일이 생겨도", "빈칸으로 옮기면 끝."],
    note: "묻지 않고 바꾸거나 취소해요.",
    soon: true,
  },
  {
    tab: "당일 알림",
    title: ["PT 있는 날,", "카톡이 먼저 알려줘요."],
    note: "깜빡 잊을 일이 줄어요.",
    soon: true,
  },
] as const;

const NOTICE =
  "absolute -bottom-[52px] left-0 rounded-[12px] px-4 py-3 text-[12px] leading-snug opacity-0 shadow-[0_12px_28px_-10px_rgba(92,58,40,0.45)] wide:-bottom-10 wide:-right-6 wide:left-auto wide:text-[14px]";

export function MemberPick() {
  return (
    <div data-member>
      <StepHead who="회원이라면" steps={STEPS} />

      <div aria-hidden="true" className="relative mt-3 wide:mt-4">
        <div className={`${PANEL} relative overflow-hidden p-4 wide:p-5`}>
          <div className="flex items-center justify-between text-[13px] wide:text-[15px]">
            <span data-question className="font-semibold" />
            <span data-picked className="font-semibold tabular-nums text-[#B80049]" />
          </div>
          <div className="mt-3 grid grid-cols-[40px_repeat(5,1fr)] items-center gap-1.5 text-[11px] wide:mt-4 wide:text-[13px]">
            <span />
            {DAYS.map((day) => (
              <span key={day} className={`text-center ${MUTED}`}>
                {day}
              </span>
            ))}
            {HOURS.map((hour, row) => (
              <div key={hour} className="contents">
                <span className={`tabular-nums ${MUTED}`}>{hour}</span>
                {DAYS.map((day, column) => (
                  <span
                    key={day}
                    data-slot={`${row}-${column}`}
                    className="grid h-[clamp(26px,4.2svh,42px)] place-items-center rounded-[6px] text-[11px] font-bold transition-colors duration-200 wide:text-[13px]"
                  />
                ))}
              </div>
            ))}
          </div>

          {/* PT 당일에 오는 카카오톡 */}
          <div
            data-chat
            className="absolute inset-0 flex flex-col justify-center gap-2 bg-[#BACEE0] px-4 opacity-0 wide:px-6"
          >
            <p className="mx-auto rounded-full bg-black/45 px-3 py-1 text-[11px] font-semibold text-white">
              PT 당일 오전 10:00
            </p>
            <div data-bubble className="flex items-end gap-2">
              <div className="w-[min(100%,280px)] overflow-hidden rounded-[12px] bg-white text-[13px] text-[#191600] wide:text-[15px]">
                <p className="bg-[#FEE500] px-4 py-2 text-[12px] font-bold">알림톡 도착</p>
                <div className="px-4 py-3 leading-snug">
                  <b className="block text-[15px] wide:text-[17px]">오늘 20:00, PT가 있어요</b>
                  <span className={MUTED}>목요일 · 김코치 선생님</span>
                </div>
              </div>
              <span className="shrink-0 pb-1 text-[10px] text-[#3D4C5A]">오전 10:00</span>
            </div>
          </div>
        </div>
        <div data-confirmed className={`${NOTICE} bg-[#FEE500] text-[#191600]`}>
          <b className="block">PT 시간이 확정됐어요</b>
          화요일 19:00 · 김코치 선생님
        </div>
        <div data-changed className={`${NOTICE} bg-[#21171C] text-white`}>
          <b className="block">목요일 20:00로 바꿨어요</b>
          선생님께도 바로 알렸어요
        </div>
      </div>
    </div>
  );
}

export function createMemberDriver(track: HTMLElement) {
  const root = track.querySelector<HTMLElement>("[data-member]")!;
  const find = (name: string) => root.querySelector<HTMLElement>(`[data-${name}]`)!;
  const slots = Array.from(root.querySelectorAll<HTMLElement>("[data-slot]")).map((element) => ({
    element,
    id: element.dataset.slot!,
  }));
  const question = find("question");
  const picked = find("picked");
  const confirmed = find("confirmed");
  const changed = find("changed");
  const chat = find("chat");
  const bubble = find("bubble");
  const driveHead = createStepHeadDriver(root, [
    [0.32, 0.42],
    [0.66, 0.76],
  ]);

  const pop = (element: HTMLElement, shown: number) => {
    element.style.opacity = shown.toFixed(3);
    element.style.transform = `translateY(${((1 - shown) * 18).toFixed(1)}px)`;
  };

  return (progress: number) => {
    driveHead(progress, [
      span(progress, 0, 0.3),
      span(progress, 0.4, 0.62),
      span(progress, 0.74, 0.92),
    ]);

    const changing = progress > 0.37;
    const moved = progress > 0.54;
    const count = Math.round(span(progress, 0.02, 0.2) * PICKS.length);
    for (const { element, id } of slots) {
      const on = changing ? id === (moved ? MOVED : BOOKED) : PICKS.slice(0, count).includes(id);
      const free = changing && !on && (EMPTY.includes(id) || (moved && id === BOOKED));
      element.style.backgroundColor = on ? "#F5146E" : free ? "#FFE3EC" : "#F4EDE3";
      element.style.color = on ? "#fff" : "#B80049";
      element.textContent = on ? (changing ? "PT" : "✓") : free ? "빈칸" : "";
    }
    question.textContent = changing ? "어디로 옮길까요?" : "언제 운동할까요?";
    picked.textContent = changing ? (moved ? "변경 완료" : "빈칸 선택") : `${count}개 선택`;

    pop(confirmed, smooth(span(progress, 0.22, 0.27)) * (1 - smooth(span(progress, 0.33, 0.37))));
    pop(changed, smooth(span(progress, 0.55, 0.6)) * (1 - smooth(span(progress, 0.65, 0.69))));
    chat.style.opacity = smooth(span(progress, 0.68, 0.75)).toFixed(3);
    pop(bubble, smooth(span(progress, 0.76, 0.84)));
  };
}
