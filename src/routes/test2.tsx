import { createFileRoute } from "@tanstack/react-router";

import { FontPicker } from "@/components/particle-hero/FontPicker";
import { ParticleHero } from "@/components/particle-hero/ParticleHero";

export const Route = createFileRoute("/test2")({
  head: () => ({
    meta: [{ title: "새 랜딩페이지 시안 | PickGymPT" }],
    links: [
      { rel: "stylesheet", href: "https://cdn.jsdelivr.net/npm/galmuri@2.40.3/dist/galmuri.css" },
    ],
  }),
  component: Test2Page,
});

function Test2Page() {
  return (
    <>
      <ParticleHero />
      <FontPicker />
    </>
  );
}
