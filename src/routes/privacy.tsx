import { createFileRoute, redirect } from "@tanstack/react-router";

/** Old address, kept because it is linked from outside the site. */
export const Route = createFileRoute("/privacy")({
  beforeLoad: () => {
    throw redirect({ to: "/terms/$id", params: { id: "2" }, statusCode: 301 });
  },
});
