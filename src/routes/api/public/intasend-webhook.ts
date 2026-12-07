import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/intasend-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { handleIntasendWebhook } = await import("@/lib/intasend-webhook.server");
        return handleIntasendWebhook(request);
      },
    },
  },
});