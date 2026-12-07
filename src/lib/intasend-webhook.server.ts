import { receiveIntasendWebhook, verifiedInvoiceSchema } from "./intasend-webhook";

export async function handleIntasendWebhook(request: Request): Promise<Response> {
  return receiveIntasendWebhook(request, {
    challenge: process.env["INTASEND_WEBHOOK_CHALLENGE"],
    verifyInvoice: async (invoiceId) => {
      const secret = process.env["INTASEND_SECRET_KEY"];
      if (!secret) throw new Error("IntaSend not configured");
      const response = await fetch("https://api.intasend.com/api/v1/payment/status/", {
        method: "POST",
        headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
        body: JSON.stringify({ invoice_id: invoiceId }),
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) throw new Error("Invoice verification failed");
      const payload: unknown = await response.json();
      const parsed = (await import("zod")).z.object({ invoice: verifiedInvoiceSchema }).parse(payload);
      return parsed.invoice;
    },
    saveInvoice: async (invoice) => {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { error } = await supabaseAdmin.from("intasend_collection_inbox").upsert({
        invoice_id: invoice.invoice_id,
        api_ref: invoice.api_ref,
        state: invoice.state,
        currency: invoice.currency,
        value_minor: invoice.value,
        charges_minor: invoice.charges,
        net_amount_minor: invoice.net_amount,
        clearing_status: invoice.clearing_status ?? null,
        provider: invoice.provider ?? null,
        verified_at: new Date().toISOString(),
      }, { onConflict: "invoice_id" });
      if (error) throw new Error("Could not store verified invoice");
    },
  });
}