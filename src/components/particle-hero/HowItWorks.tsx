import { MUTED, PANEL, clamp, smooth, span } from "./ui";

// 선생님이 시간을 열고 → 회원이 고르고 → 시간표가 정해지는 과정을 스크롤에 맞춰 보여준다

const DAYS = ["월", "화", "수", "목", "금", "토"];
const HOURS = ["07:00", "10:00", "14:00", "19:00", "21:00"];
const CLOSED = ["0-3", "0-5", "1-1", "2-1", "2-2", "4-5"]; // 줄-요일

/** [이름 첫 글자, 처음 고른 줄, 요일, 정해진 줄, 요일] */
const MEMBERS = [
  ["김", 3, 0, 3, 0],
  ["박", 3, 0, 3, 1],
  ["이", 3, 0, 4, 0],
  ["최", 3, 2, 3, 2],
  ["정", 3, 2, 2, 3],
  ["강", 3, 4, 3, 4],
  ["조", 3, 4, 4, 4],
  ["윤", 0, 1, 0, 1],
  ["장", 1, 3, 1, 3],
  ["임", 1, 5, 1, 5],
] as const;

const picksAt = (row: number, day: number) =>
  MEMBERS.filter((member) => member[1] === row && member[2] === day);
const OPEN_COUNT = DAYS.length * HOURS.length - CLOSED.length;
const CONFLICTS = new Set(
  MEMBERS.filter(([, row, day]) => picksAt(row, day).length > 1).map(
    ([, row, day]) => `${row}-${day}`,
  ),
);

const STEPS = [
  {
    tab: "시간 열기",
    title: ["가능한 시간만", "열어두세요."],
    note: "요청은 카카오톡으로 한 번에 보내요.",
  },
  {
    tab: "회원이 고르기",
    title: ["고르는 건", "회원이 해요."],
    note: "아직 답이 없는 회원만 골라 다시 알려요.",
  },
  {
    tab: "최적 시간표",
    title: ["겹친 시간은", "알아서 풀려요."],
    note: "가장 많은 수업이 들어가는 시간표를 추천해요.",
  },
] as const;

export function HowItWorks() {
  return (
    <div data-how>
      <p className="text-[14px] font-bold text-[#DB0058] wide:text-[15px]">트레이너라면</p>
      <div className="relative mt-1.5 h-[70px] wide:mt-3 wide:h-[clamp(112px,11.5vw,170px)]">
        {STEPS.map((step, i) => (
          <div
            key={step.tab}
            data-step
            className="absolute inset-0"
            style={i ? { opacity: 0, visibility: "hidden" } : undefined}
          >
            <h2 className="text-[clamp(23px,3vw,46px)] font-semibold leading-[1.24] tracking-[-0.03em] [word-break:keep-all]">
              <span className="wide:block">{step.title[0]} </span>
              <span className={`${MUTED} wide:block`}>{step.title[1]}</span>
            </h2>
            <p
              className={`mt-1.5 text-[14px] [word-break:keep-all] wide:mt-3 wide:text-[16px] ${MUTED}`}
            >
              {step.note}
            </p>
          </div>
        ))}
      </div>

      <ol className="mt-2 grid grid-cols-3 gap-2 text-[12px] font-semibold wide:mt-4 wide:text-[14px]">
        {STEPS.map((step, i) => (
          <li key={step.tab}>
            <span className="block h-[3px] overflow-hidden rounded-full bg-[#E9DDCF]">
              <span
                data-bar
                className="block h-full origin-left bg-[#F5146E]"
                style={{ transform: "scaleX(0)" }}
              />
            </span>
            <span className="mt-1.5 block">
              {i + 1}. {step.tab}
            </span>
          </li>
        ))}
      </ol>

      <div aria-hidden="true" className="relative mt-3 wide:mt-4">
        <div className={`${PANEL} p-3 wide:p-5`}>
          <div className="flex items-center justify-between gap-3 text-[13px] wide:text-[15px]">
            <span className="font-semibold">다음 주 시간표</span>
            <span data-status className="font-semibold tabular-nums text-[#B80049]" />
          </div>
          <div className="mt-2.5 grid grid-cols-[38px_1fr] gap-x-2 gap-y-1.5 text-[11px] wide:mt-3.5 wide:grid-cols-[44px_1fr] wide:text-[12px]">
            <span />
            <div className={`grid grid-cols-6 text-center ${MUTED}`}>
              {DAYS.map((day) => (
                <span key={day}>{day}</span>
              ))}
            </div>
            <div className={`grid grid-rows-5 tabular-nums ${MUTED}`}>
              {HOURS.map((hour) => (
                <span key={hour} className="flex items-center">
                  {hour}
                </span>
              ))}
            </div>
            <div className="relative h-[clamp(140px,22svh,200px)] wide:h-[clamp(150px,30svh,300px)]">
              <div className="absolute inset-0 grid grid-cols-6 grid-rows-5">
                {HOURS.flatMap((_, row) =>
                  DAYS.map((_, day) => (
                    <span key={`${row}-${day}`} className="p-[3px]">
                      <span
                        data-cell={`${row}-${day}`}
                        className="block h-full rounded-[6px] bg-[#F4EDE3]"
                      />
                    </span>
                  )),
                )}
              </div>
              <span
                data-scan
                className="absolute inset-x-0 h-[2px] bg-[#F5146E] opacity-0 shadow-[0_0_18px_3px_rgba(245,20,110,0.45)]"
              />
              {MEMBERS.map(([name]) => (
                <span
                  key={name}
                  data-chip
                  className="absolute grid h-6 w-6 place-items-center rounded-full bg-[#21171C] text-[11px] font-bold text-white opacity-0 wide:h-8 wide:w-8 wide:text-[13px]"
                >
                  {name}
                </span>
              ))}
            </div>
          </div>
        </div>
        <div
          data-toast
          className="absolute -bottom-[52px] left-0 flex items-center gap-2.5 rounded-[12px] bg-[#FEE500] px-3.5 py-2.5 text-[12px] font-bold text-[#191600] opacity-0 shadow-[0_12px_28px_-10px_rgba(92,58,40,0.45)] wide:-bottom-5 wide:-right-6 wide:left-auto wide:text-[14px]"
        >
          회원 {MEMBERS.length}명에게 확정 알림을 보냈어요
        </div>
      </div>
    </div>
  );
}

/** 화면 요소를 한 번만 찾아두고, 진행도(0~1)를 받아 그리는 함수를 돌려준다 */
export function createHowDriver(root: HTMLElement) {
  const all = (name: string) => Array.from(root.querySelectorAll<HTMLElement>(`[data-${name}]`));
  const steps = all("step");
  const bars = all("bar");
  const cells = all("cell").map((element) => ({ element, id: element.dataset.cell! }));
  const chips = all("chip");
  const [scan] = all("scan");
  const [status] = all("status");
  const [toast] = all("toast");

  return (progress: number) => {
    const open = span(progress, 0, 0.24);
    const pick = span(progress, 0.34, 0.58);
    const solve = span(progress, 0.68, 0.92);
    const active = progress < 0.31 ? 0 : progress < 0.64 ? 1 : 2;

    // 제목은 바퀴가 구르듯 이어서 넘어간다
    const turn = smooth(span(progress, 0.22, 0.4)) + smooth(span(progress, 0.54, 0.72));
    steps.forEach((element, i) => {
      const away = i - turn;
      const opacity = clamp(1 - Math.abs(away) * 1.8);
      element.style.opacity = opacity.toFixed(3);
      element.style.visibility = opacity < 0.02 ? "hidden" : "visible";
      element.style.transform = `perspective(700px) translateY(${(away * 78).toFixed(1)}%) rotateX(${(-away * 48).toFixed(1)}deg)`;
    });
    [open, pick, solve].forEach((value, i) => {
      bars[i].style.transform = `scaleX(${value.toFixed(3)})`;
    });

    const settled = MEMBERS.map((_, i) => smooth(clamp(solve * 1.8 - i * 0.08)));
    const booked = new Set(
      MEMBERS.filter((_, i) => settled[i] > 0.97).map(([, , , row, day]) => `${row}-${day}`),
    );

    cells.forEach(({ element, id }, i) => {
      const opened = !CLOSED.includes(id) && open * (cells.length + 4) > i + 2;
      const crowded = CONFLICTS.has(id) && pick > 0.75 && solve < 0.35;
      element.style.background = booked.has(id)
        ? "#F5146E"
        : crowded
          ? "#FFD9A0"
          : opened
            ? "#FFE3EC"
            : "#F4EDE3";
      element.style.transition = "background-color 240ms ease-out";
    });

    MEMBERS.forEach(([, row, day, toRow, toDay], i) => {
      const chip = chips[i];
      const shown = smooth(clamp(pick * 2.2 - i * 0.12));
      const moved = settled[i];
      // 같은 칸을 고른 회원끼리는 조금씩 비껴 놓는다
      const group = picksAt(row, day);
      const offset = (group.indexOf(MEMBERS[i]) - (group.length - 1) / 2) * 76 * (1 - moved);
      const x = ((day + (toDay - day) * moved + 0.5) / DAYS.length) * 100;
      const y = ((row + (toRow - row) * moved + 0.5) / HOURS.length) * 100;
      chip.style.left = `${x.toFixed(2)}%`;
      chip.style.top = `${y.toFixed(2)}%`;
      chip.style.opacity = shown.toFixed(3);
      chip.style.transform = `translate(calc(-50% + ${offset.toFixed(1)}%), calc(-50% - ${((1 - shown) * 22).toFixed(1)}px)) scale(${(group.length > 1 ? 0.74 + 0.26 * moved : 1).toFixed(3)})`;
      chip.style.backgroundColor = moved > 0.97 ? "transparent" : "#21171C";
    });

    scan.style.top = `${(solve * 100).toFixed(2)}%`;
    scan.style.opacity = solve > 0 && solve < 1 ? "1" : "0";
    const sent = smooth(span(progress, 0.92, 0.97));
    toast.style.opacity = sent.toFixed(3);
    toast.style.transform = `translateY(${((1 - sent) * 16).toFixed(1)}px)`;

    status.textContent =
      active === 0
        ? `${Math.round(open * OPEN_COUNT)}칸 열림`
        : active === 1
          ? `${Math.round(clamp(pick * 1.4) * MEMBERS.length)}명 응답${pick > 0.75 ? ` · ${CONFLICTS.size}곳 겹침` : ""}`
          : `${booked.size}명 확정`;
  };
}
