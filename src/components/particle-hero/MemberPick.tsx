import { HEADING, MUTED, PANEL, smooth, span } from "./ui";

// 회원 쪽: 되는 시간을 누르고 확정 알림을 받는 모습

const DAYS = ["월", "화", "수", "목", "금"];
const HOURS = ["10:00", "14:00", "19:00", "20:00"];
const PICKS = ["2-1", "3-1", "0-3", "2-4"]; // 누르는 순서대로 (줄-요일)

export function MemberPick() {
  return (
    <div>
      <p className="text-[14px] font-bold text-[#DB0058] wide:text-[15px]">회원이라면</p>
      <h2 className={`mt-1.5 wide:mt-3 ${HEADING}`}>
        되는 시간만 톡,
        <br />
        <span className={MUTED}>눈치 볼 필요 없어요.</span>
      </h2>
      <p className={`mt-2 text-[14px] [word-break:keep-all] wide:mt-3 wide:text-[16px] ${MUTED}`}>
        선착순이 아니라서 늦게 골라도 밀리지 않아요.
      </p>

      <div aria-hidden="true" className="relative mt-4 wide:mt-7">
        <div className={`${PANEL} p-4 wide:p-5`}>
          <div className="flex items-center justify-between text-[13px] wide:text-[15px]">
            <span className="font-semibold">언제 운동할까요?</span>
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
                    className="grid h-[clamp(26px,4.2svh,42px)] place-items-center rounded-[6px] bg-[#F4EDE3] text-[12px] font-bold text-white"
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
        <div
          data-notice
          className="absolute -bottom-[52px] left-0 rounded-[12px] bg-[#FEE500] px-4 py-3 text-[12px] leading-snug text-[#191600] opacity-0 shadow-[0_12px_28px_-10px_rgba(92,58,40,0.45)] wide:-bottom-12 wide:-right-6 wide:left-auto wide:text-[14px]"
        >
          <b className="block">PT 시간이 확정됐어요</b>
          화요일 19:00 · 김코치 선생님
        </div>
      </div>
    </div>
  );
}

export function createMemberDriver(root: HTMLElement) {
  const slots = Array.from(root.querySelectorAll<HTMLElement>("[data-slot]")).map((element) => ({
    element,
    order: PICKS.indexOf(element.dataset.slot!),
  }));
  const picked = root.querySelector<HTMLElement>("[data-picked]")!;
  const notice = root.querySelector<HTMLElement>("[data-notice]")!;

  return (progress: number) => {
    const count = Math.round(span(progress, 0.05, 0.6) * PICKS.length);
    for (const { element, order } of slots) {
      const on = order >= 0 && order < count;
      element.style.transition = "background-color 200ms ease-out";
      element.style.backgroundColor = on ? "#F5146E" : "#F4EDE3";
      element.textContent = on ? "✓" : "";
    }
    picked.textContent = `${count}개 선택`;
    const shown = smooth(span(progress, 0.7, 0.88));
    notice.style.opacity = shown.toFixed(3);
    notice.style.transform = `translateY(${((1 - shown) * 18).toFixed(1)}px)`;
  };
}
