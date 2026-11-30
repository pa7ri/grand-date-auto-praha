import { createFileRoute } from "@tanstack/react-router";
import Game from "@/game/Game";

export const Route = createFileRoute("/")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Grand Date Auto: Praha Stories" },
      { name: "description", content: "A San Andreas-style mini game through Prague: get ready for date night at the National Theatre." },
      { property: "og:title", content: "Grand Date Auto: Praha Stories" },
      { property: "og:description", content: "Three missions across Wenceslas Square to make it to date night on time." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Game,
});
