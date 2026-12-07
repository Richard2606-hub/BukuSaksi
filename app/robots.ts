import type { MetadataRoute } from "next";

// Search engines may list the public pages. Customer record links stay out of search results,
// and crawlers that collect pages to train AI models are asked not to (see LICENSE).
const AI_TRAINING_CRAWLERS = [
  "GPTBot",
  "ClaudeBot",
  "anthropic-ai",
  "CCBot",
  "Google-Extended",
  "Applebot-Extended",
  "Bytespider",
  "meta-externalagent",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: ["/api/", "/c/", "/*/c/"] },
      { userAgent: AI_TRAINING_CRAWLERS, disallow: "/" },
    ],
  };
}
