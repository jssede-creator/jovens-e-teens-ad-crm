import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/atividades/")({
  beforeLoad: () => {
    throw redirect({ to: "/atividades/lista" });
  },
});
