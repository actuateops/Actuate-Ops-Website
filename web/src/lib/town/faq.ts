// FAQPage JSON-LD for a FAQ block (components/town/Faq.astro). Questions and
// answers are passed through exactly as the page shows them.
import type { Faq } from "../../data/town/faq.ts";

export function faqJsonLd(items: Faq[], url?: string): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    ...(url ? { url } : {}),
    mainEntity: items.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };
}
