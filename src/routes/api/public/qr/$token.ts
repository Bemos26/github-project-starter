import { createFileRoute } from "@tanstack/react-router";

// PNG QR image for a ticket's qr_token, used in ticket emails (email clients block data: images).
export const Route = createFileRoute("/api/public/qr/$token")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const token = params.token.replace(/\.png$/, "");
        if (!/^[0-9a-f]{48}$/.test(token)) return new Response("Not found", { status: 404 });
        const QRCode = (await import("qrcode")).default;
        const png = await QRCode.toBuffer(`KPO:${token}`, { type: "png", width: 360, margin: 2 });
        return new Response(new Uint8Array(png), { headers: { "content-type": "image/png", "cache-control": "public, max-age=31536000, immutable" } });
      },
    },
  },
});
