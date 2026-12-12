import { useEffect, type RefObject } from "react";

/**
 * [data-scroll] 요소마다 화면을 지나간 정도를 --t(0~1)로 넣어준다.
 * 값은 관성처럼 부드럽게 따라가므로 휠로 끊어 스크롤해도 움직임이 이어진다.
 * - data-scroll="pass": 아래에서 나타날 때 0, 위로 사라질 때 1
 * - data-scroll="pin": 고정 구간이 시작될 때 0, 끝날 때 1
 * 움직임을 줄인 기기에서는 다 나타난 상태(0.5)로 고정한다.
 */
export function useScrollVars(rootRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const items = Array.from(root.querySelectorAll<HTMLElement>("[data-scroll]")).map(
      (element) => ({ element, pin: element.dataset.scroll === "pin", value: -1 }),
    );
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      for (const { element } of items) element.style.setProperty("--t", "0.5");
      return;
    }

    let frame = 0;
    let previous = 0;
    const tick = (now: number) => {
      const ticks = previous ? Math.min(4, (now - previous) / 16.7) : 1;
      previous = now;
      const follow = 1 - Math.pow(0.86, ticks);
      const height = window.innerHeight;
      let moving = false;
      const targets = items.map(({ element, pin }) => {
        const { top, height: own } = element.getBoundingClientRect();
        const raw = pin ? -top / Math.max(1, own - height) : (height - top) / (height + own);
        return Math.min(1, Math.max(0, raw));
      });
      items.forEach((item, i) => {
        const gap = targets[i] - item.value;
        if (Math.abs(gap) < 0.0004) return;
        item.value = item.value < 0 ? targets[i] : item.value + gap * follow;
        item.element.style.setProperty("--t", item.value.toFixed(4));
        moving = true;
      });
      frame = moving ? requestAnimationFrame(tick) : 0;
      if (!moving) previous = 0;
    };
    const wake = () => {
      if (!frame) frame = requestAnimationFrame(tick);
    };
    wake();
    window.addEventListener("scroll", wake, { passive: true });
    window.addEventListener("resize", wake);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", wake);
      window.removeEventListener("resize", wake);
    };
  }, [rootRef]);
}

/** --t 가 from~to 를 지나는 동안 0에서 1이 되는 CSS 식 */
export const ramp = (from: number, to: number) =>
  `clamp(0, calc((var(--t, 0.5) - ${from.toFixed(4)}) / ${(to - from).toFixed(4)}), 1)`;
