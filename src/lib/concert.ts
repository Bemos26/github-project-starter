export const concert = {
  title: "Christmas Carols",
  subtitle: "A festive evening of carols and seasonal classics",
  date: "December 2026 (date to be confirmed)",
  time: "Time to be confirmed",
  venue: "Venue to be confirmed, Kiambu",
};

/** Support contact shown in the floating help widget. Digits only, with country code. */
export const supportWhatsApp = "254704329054";

export type TicketTier = { id: string; name: string; price: number; perks: string[] };

export const tiers: TicketTier[] = [
  {
    id: "student",
    name: "Student",
    price: 800,
    perks: ["General seating", "Valid student ID required"],
  },
  { id: "regular", name: "Regular", price: 1500, perks: ["General seating", "Concert programme"] },
  {
    id: "vip",
    name: "VIP",
    price: 3500,
    perks: [
      "Front-section reserved seat",
      "Concert programme",
      "Meet the musicians after the show",
    ],
  },
];

export const formatKes = (n: number) => `KES ${n.toLocaleString("en-KE")}`;

export function formatEventDate(
  dateStr: string | null | undefined,
  fallback = "Date to be confirmed",
): string {
  if (!dateStr) return fallback;
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString("en-KE", {
    weekday: "short",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}
