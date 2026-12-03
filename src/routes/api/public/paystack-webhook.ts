import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/paystack-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { verifyPaystackSignature, confirmPayment } = await import("@/lib/paystack.server");
        const raw = await request.text();
        if (!verifyPaystackSignature(raw, request.headers.get("x-paystack-signature"))) {
          return new Response("Invalid signature", { status: 401 });
        }
        let payload: { event?: string; data?: { reference?: unknown } };
        try {
          payload = JSON.parse(raw);
        } catch {
          return new Response("ok");
        }
        const ref = payload.data?.reference;
        if (payload.event === "charge.success" && typeof ref === "string" && ref.length <= 100) {
          await confirmPayment(ref); // re-verifies with Paystack and checks the amount
        }
        return new Response("ok");
      },
    },
  },
});
