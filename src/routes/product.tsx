import { createFileRoute } from "@tanstack/react-router";
import { ProductPage } from "@/components/ProductPage";

// The product page has its own route so it can be shared and indexed,
// instead of living as a first-visit overlay over the editor. The
// editor stays at "/" — share links (#s=, #s2=, #room=) keep landing
// there exactly as before.
export const Route = createFileRoute("/product")({
  head: () => ({
    meta: [
      { title: "zet-tel — one text. Write, present, publish." },
      {
        name: "description",
        content:
          "Calm notes with a serious writing surface: markdown with LaTeX, diagrams and code, a linked library, slides from the same text. Free in your browser, no account — your words stay on your device.",
      },
      { name: "robots", content: "index, follow" },
      { property: "og:title", content: "zet-tel — one text. Write, present, publish." },
      {
        property: "og:description",
        content:
          "Write like a document, present like slides. Free in your browser, no account — your words stay on your device.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "twitter:title", content: "zet-tel — one text. Write, present, publish." },
      {
        name: "twitter:description",
        content:
          "Write like a document, present like slides. Free in your browser, no account — your words stay on your device.",
      },
    ],
  }),
  component: ProductPage,
});
