import { createFileRoute, redirect } from "@tanstack/react-router";

/** Old address, kept because it is linked from outside the site. */
export const Route = createFileRoute("/refund")({
  beforeLoad: () => {
    throw redirect({ to: "/terms/$id", params: { id: "4" }, statusCode: 301 });
  },
});
