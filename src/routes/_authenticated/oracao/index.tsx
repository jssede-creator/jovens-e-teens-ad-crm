import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/oracao/")({
  beforeLoad: () => {
    throw redirect({ to: "/oracao/pedir" });
  },
});
