import { createFileRoute } from "@tanstack/react-router";

import { TrainerConfirmLab } from "@/components/scheduling-lab/TrainerConfirmLab";

export const Route = createFileRoute("/test1")({
  head: () => ({
    meta: [{ title: "확정 단계 분단위 조정 테스트 | PickGymPT" }],
  }),
  component: TrainerConfirmLab,
});
