import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "DSAMS by Generali" },
      { name: "description", content: "Sign in to DSAMS, the Kenya school management system." },
      { property: "og:title", content: "DSAMS by Generali" },
      { property: "og:description", content: "Sign in to DSAMS, the Kenya school management system." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  beforeLoad: () => {
    throw redirect({ to: "/app" });
  },
});
