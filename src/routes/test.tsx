import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";

import { AutoAllocationLab } from "@/components/scheduling-lab/AutoAllocationLab";
import { TrainerConfirmLab } from "@/components/scheduling-lab/TrainerConfirmLab";

export const Route = createFileRoute("/test")({
  head: () => ({
    meta: [{ title: "수업시간 배정 방식 비교 테스트 | PickGymPT" }],
  }),
  component: SchedulingComparePage,
});

const MODES = [
  { id: "auto", label: "A. 자동 배분", desc: "학생이 10분 단위로 선택", Lab: AutoAllocationLab },
  { id: "confirm", label: "B. 트레이너 확정", desc: "트레이너가 분 단위로 조정", Lab: TrainerConfirmLab },
] as const;

type Mode = (typeof MODES)[number]["id"];

function SchedulingComparePage() {
  const [mode, setMode] = useState<Mode>("auto");

  return (
    <>
      <nav
        aria-label="배정 방식 선택"
        className="sticky top-0 z-40 border-b border-border bg-white px-4 py-3"
      >
        <div className="mx-auto grid max-w-[640px] grid-cols-2 gap-2">
          {MODES.map(({ id, label, desc }) => (
            <button
              key={id}
              type="button"
              aria-pressed={mode === id}
              onClick={() => setMode(id)}
              className={`rounded-[8px] border px-3 py-2 text-center transition-colors ${
                mode === id
                  ? "border-ink bg-ink text-white"
                  : "border-border bg-white text-ink hover:bg-[#F6F7FB]"
              }`}
            >
              <span className="block text-[14px] font-black">{label}</span>
              <span className={`block text-[11.5px] ${mode === id ? "text-white/75" : "text-ink-soft"}`}>
                {desc}
              </span>
            </button>
          ))}
        </div>
      </nav>

      {/* 방식을 오가도 입력한 내용이 남도록 둘 다 마운트해두고 숨기기만 한다 */}
      {MODES.map(({ id, Lab }) => (
        <div key={id} hidden={mode !== id}>
          <Lab />
        </div>
      ))}
    </>
  );
}
