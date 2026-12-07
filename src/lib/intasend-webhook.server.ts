import { receiveIntasendWebhook } from "./intasend-webhook";
import {
  confirmIntasendOrder,
  fetchIntasendPaymentStatus,
  saveVerifiedIntasendInvoice,
} from "./intasend.server";

export async function handleIntasendWebhook(request: Request): Promise<Response> {
  return receiveIntasendWebhook(request, {
    challenge: process.env["INTASEND_WEBHOOK_CHALLENGE"],
    verifyInvoice: (invoiceId) => fetchIntasendPaymentStatus({ invoiceId }),
    saveInvoice: async (invoice) => {
      await saveVerifiedIntasendInvoice(invoice);
      await confirmIntasendOrder(invoice);
    },
  });
}
