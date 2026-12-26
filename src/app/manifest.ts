import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "StreakFlow",
    short_name: "StreakFlow",
    description: "Your tasks. Your streaks. Your progress.",
    start_url: "/app",
    display: "standalone",
    background_color: "#FAFAFC",
    theme_color: "#4F46E5",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
