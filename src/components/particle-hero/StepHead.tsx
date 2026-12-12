import { MUTED, clamp, smooth, span } from "./ui";

export type Step = {
  tab: string;
  title: readonly [string, string];
  note: string;
  /** 아직 서비스에 없는 기능. 기능이 나오면 이 표시를 지운다 */
  soon?: boolean;
};

/** 회원·트레이너 장면이 함께 쓰는 머리글: 굴러가며 바뀌는 제목과 세 단계 막대 */
export function StepHead({ who, steps }: { who: string; steps: readonly Step[] }) {
  return (
    <>
      <p className="text-[14px] font-bold text-[#DB0058] wide:text-[15px]">{who}</p>
      <div className="relative mt-1.5 h-[70px] wide:mt-3 wide:h-[clamp(112px,11.5vw,170px)]">
        {steps.map((step, i) => (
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
              {step.soon && (
                <span className="ml-1.5 whitespace-nowrap rounded-[5px] bg-[#FFE3EC] px-1.5 py-0.5 text-[11px] font-bold text-[#B80049] wide:text-[12px]">
                  오픈 예정
                </span>
              )}
            </p>
          </div>
        ))}
      </div>

      <ol className="mt-2 grid grid-cols-3 gap-2 text-[12px] font-semibold wide:mt-4 wide:text-[14px]">
        {steps.map((step, i) => (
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
    </>
  );
}

/** 제목이 넘어가는 두 구간을 받아, 진행도(0~1)와 막대 값으로 머리글을 그린다 */
export function createStepHeadDriver(
  root: HTMLElement,
  turns: readonly [readonly [number, number], readonly [number, number]],
) {
  const steps = Array.from(root.querySelectorAll<HTMLElement>("[data-step]"));
  const bars = Array.from(root.querySelectorAll<HTMLElement>("[data-bar]"));

  return (progress: number, fills: number[]) => {
    // 제목은 바퀴가 구르듯 이어서 넘어간다
    const turn = turns.reduce((sum, [from, to]) => sum + smooth(span(progress, from, to)), 0);
    steps.forEach((element, i) => {
      const away = i - turn;
      const opacity = clamp(1 - Math.abs(away) * 1.8);
      element.style.opacity = opacity.toFixed(3);
      element.style.visibility = opacity < 0.02 ? "hidden" : "visible";
      element.style.transform = `perspective(700px) translateY(${(away * 78).toFixed(1)}%) rotateX(${(-away * 48).toFixed(1)}deg)`;
    });
    fills.forEach((value, i) => {
      bars[i].style.transform = `scaleX(${value.toFixed(3)})`;
    });
  };
}
