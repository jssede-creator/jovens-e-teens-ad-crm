import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/lojinha/")({
  beforeLoad: () => {
    throw redirect({ to: "/lojinha/catalogo" });
  },
});
