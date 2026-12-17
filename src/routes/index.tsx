import { createFileRoute } from "@tanstack/react-router";

import { ParticleHero } from "@/components/particle-hero/ParticleHero";
import { SHARE_DESCRIPTION, SHARE_TITLE } from "@/lib/social-preview";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [{ title: SHARE_TITLE }, { name: "description", content: SHARE_DESCRIPTION }],
  }),
  component: ParticleHero,
});
