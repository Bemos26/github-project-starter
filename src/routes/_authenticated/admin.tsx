import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Calendar,
  CheckCircle2,
  Copy,
  CreditCard,
  KeyRound,
  LogOut,
  Mail,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  ShieldAlert,
  Ticket,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { getAdminDashboard, upsertEvent, upsertTier, deleteTier } from "@/lib/admin.functions";
import {
  getStaffSession,
  listUshers,
  listSuperAdmins,
  createUsher,
  removeUsher,
  generateSuperAdminPassword,
  resendTicketEmail,
} from "@/lib/staff.functions";
import { formatEventDate, formatKes } from "@/lib/concert";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({
    meta: [
      { title: "Super Admin — Kiambu Philharmonic Orchestra" },
      {
        name: "description",
        content: "Manage Kiambu Philharmonic Orchestra concerts, ticket sales and staff.",
      },
      { property: "og:title", content: "Super Admin — Kiambu Philharmonic Orchestra" },
      {
        property: "og:description",
        content: "Manage Kiambu Philharmonic Orchestra concerts, ticket sales and staff.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminDashboard,
});

function AdminDashboard() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const fetchSession = useServerFn(getStaffSession);
  const fetchDashboard = useServerFn(getAdminDashboard);
  const fetchUshers = useServerFn(listUshers);
  const fetchSuperAdmins = useServerFn(listSuperAdmins);
  const saveEventFn = useServerFn(upsertEvent);
  const saveTierFn = useServerFn(upsertTier);
  const removeTierFn = useServerFn(deleteTier);
  const inviteUsherFn = useServerFn(createUsher);
  const deleteUsherFn = useServerFn(removeUsher);
  const generatePasswordFn = useServerFn(generateSuperAdminPassword);
  const resendEmailFn = useServerFn(resendTicketEmail);

  const session = useQuery({
    queryKey: ["staff-session"],
    queryFn: () => fetchSession(),
    retry: false,
  });
  const isSuperAdmin = session.data?.isSuperAdmin === true;

  const dashboard = useQuery({
    queryKey: ["admin-dashboard"],
    queryFn: () => fetchDashboard(),
    enabled: isSuperAdmin,
  });

  const ushersQuery = useQuery({
    queryKey: ["admin-ushers"],
    queryFn: () => fetchUshers(),
    enabled: isSuperAdmin,
  });

  const superAdminsQuery = useQuery({
    queryKey: ["admin-super-admins"],
    queryFn: () => fetchSuperAdmins(),
    enabled: isSuperAdmin,
  });

  const [orderSearch, setOrderSearch] = useState("");
  const [selectedEventId, setSelectedEventId] = useState<string>("");

  // Event editor state
  const [evId, setEvId] = useState<string | undefined>(undefined);
  const [evTitle, setEvTitle] = useState("");
  const [evSubtitle, setEvSubtitle] = useState("");
  const [evDate, setEvDate] = useState("");
  const [evTime, setEvTime] = useState("");
  const [evVenue, setEvVenue] = useState("");
  const [evActive, setEvActive] = useState(true);

  // Tier form state
  const [tierId, setTierId] = useState<string | undefined>(undefined);
  const [tierName, setTierName] = useState("");
  const [tierPrice, setTierPrice] = useState("");
  const [tierCapacity, setTierCapacity] = useState("");
  const [tierPerks, setTierPerks] = useState("");
  const [tierOrder, setTierOrder] = useState("1");
  const [tierActive, setTierActive] = useState(true);

  // Usher invite state
  const [usherName, setUsherName] = useState("");
  const [usherEmail, setUsherEmail] = useState("");
  const [temporaryPassword, setTemporaryPassword] = useState<{
    email: string;
    password: string;
  } | null>(null);

  useEffect(() => {
    const first = dashboard.data?.events[0];
    if (!first) return;
    if (!selectedEventId) {
      setSelectedEventId(first.id);
      setEvId(first.id);
      setEvTitle(first.title);
      setEvSubtitle(first.subtitle ?? "");
      setEvDate(first.event_date ?? "");
      setEvTime(first.time_label ?? "");
      setEvVenue(first.venue ?? "");
      setEvActive(first.is_active);
    }
  }, [dashboard.data?.events, selectedEventId]);

  function loadEventIntoForm(ev: NonNullable<typeof dashboard.data>["events"][number]) {
    setSelectedEventId(ev.id);
    setEvId(ev.id);
    setEvTitle(ev.title);
    setEvSubtitle(ev.subtitle ?? "");
    setEvDate(ev.event_date ?? "");
    setEvTime(ev.time_label ?? "");
    setEvVenue(ev.venue ?? "");
    setEvActive(ev.is_active);
    resetTierForm();
  }

  function startNewEvent() {
    setEvId(undefined);
    setEvTitle("");
    setEvSubtitle("");
    setEvDate("");
    setEvTime("");
    setEvVenue("");
    setEvActive(true);
  }

  function resetTierForm() {
    setTierId(undefined);
    setTierName("");
    setTierPrice("");
    setTierCapacity("");
    setTierPerks("");
    setTierOrder(String((eventTiers.length || 0) + 1));
    setTierActive(true);
  }

  const eventTiers = useMemo(() => {
    if (!dashboard.data || !selectedEventId) return [];
    return dashboard.data.tiers.filter((t) => t.event_id === selectedEventId);
  }, [dashboard.data, selectedEventId]);

  function editTier(t: (typeof eventTiers)[number]) {
    setTierId(t.id);
    setTierName(t.name);
    setTierPrice(String(t.price_kes));
    setTierCapacity(t.capacity !== null ? String(t.capacity) : "");
    setTierPerks(t.perks.join(", "));
    setTierOrder(String(t.sort_order));
    setTierActive(t.is_active);
  }

  const saveEventMutation = useMutation({
    mutationFn: async () => {
      const res = await saveEventFn({
        data: {
          id: evId,
          title: evTitle.trim(),
          subtitle: evSubtitle.trim() || null,
          eventDate: evDate.trim() || null,
          timeLabel: evTime.trim() || null,
          venue: evVenue.trim() || null,
          isActive: evActive,
        },
      });
      if (!res.ok) throw new Error(res.error);
      return res.event;
    },
    onSuccess: (saved) => {
      toast.success("Event saved");
      setSelectedEventId(saved.id);
      setEvId(saved.id);
      queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["public-catalog"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Could not save event"),
  });

  const saveTierMutation = useMutation({
    mutationFn: async () => {
      if (!selectedEventId) throw new Error("Save or select an event first.");
      const price = Number(tierPrice);
      if (!Number.isInteger(price) || price < 0) throw new Error("Enter a valid KES price.");
      const cap = tierCapacity.trim() === "" ? null : Number(tierCapacity);
      if (cap !== null && (!Number.isInteger(cap) || cap < 1))
        throw new Error("Capacity must be a positive whole number.");
      const perks = tierPerks
        .split(",")
        .map((p) => p.trim())
        .filter(Boolean);
      const res = await saveTierFn({
        data: {
          id: tierId,
          eventId: selectedEventId,
          name: tierName.trim(),
          priceKes: price,
          perks,
          capacity: cap,
          isActive: tierActive,
          sortOrder: Number(tierOrder) || 0,
        },
      });
      if (!res.ok) throw new Error(res.error);
      return res.tier;
    },
    onSuccess: () => {
      toast.success(tierId ? "Ticket tier updated" : "Ticket tier added");
      resetTierForm();
      queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["public-catalog"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Could not save tier"),
  });

  const deleteTierMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await removeTierFn({ data: { tierId: id } });
      if (!res.ok) throw new Error(res.error);
    },
    onSuccess: () => {
      toast.success("Tier deleted");
      queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["public-catalog"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Could not delete tier"),
  });

  const inviteUsherMutation = useMutation({
    mutationFn: async () => {
      const res = await inviteUsherFn({
        data: {
          fullName: usherName.trim(),
          email: usherEmail.trim(),
          origin: window.location.origin,
        },
      });
      if (!res.ok) throw new Error(res.error);
      return res;
    },
    onSuccess: (res) => {
      toast.success(
        res.invited ? "Usher invite email sent" : "Usher role granted to existing account",
      );
      setUsherName("");
      setUsherEmail("");
      queryClient.invalidateQueries({ queryKey: ["admin-ushers"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Could not invite usher"),
  });

  const removeUsherMutation = useMutation({
    mutationFn: async (userId: string) => {
      const res = await deleteUsherFn({ data: { userId } });
      if (!res.ok) throw new Error(res.error);
    },
    onSuccess: () => {
      toast.success("Usher removed");
      queryClient.invalidateQueries({ queryKey: ["admin-ushers"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Could not remove usher"),
  });

  const generatePasswordMutation = useMutation({
    mutationFn: async ({ userId, email }: { userId: string; email: string }) => {
      const result = await generatePasswordFn({ data: { userId } });
      if (!result.ok) throw new Error(result.error);
      return { email, password: result.temporaryPassword };
    },
    onSuccess: (result) => {
      setTemporaryPassword(result);
      toast.success("Temporary password generated");
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Could not generate password"),
  });

  const resendMutation = useMutation({
    mutationFn: async (orderId: string) => resendEmailFn({ data: { orderId } }),
    onSuccess: (res) => {
      if (res.sent) {
        toast.success("Ticket email re-sent");
        queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
      } else if (res.reason === "email_not_configured") {
        toast.info(
          "Email domain is still pending setup in Lovable — ticket QR is available at /ticket/<code>.",
        );
      } else {
        toast.error(`Could not send email (${res.reason ?? "unknown"})`);
      }
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Resend failed"),
  });

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  const filteredOrders = useMemo(() => {
    const list = dashboard.data?.orders ?? [];
    const q = orderSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (o) =>
        o.buyer_name.toLowerCase().includes(q) ||
        o.buyer_email.toLowerCase().includes(q) ||
        (o.buyer_phone ?? "").toLowerCase().includes(q) ||
        (o.paystack_reference ?? "").toLowerCase().includes(q) ||
        o.tickets.some((t) => t.ticket_code.toLowerCase().includes(q)),
    );
  }, [dashboard.data?.orders, orderSearch]);

  if (session.isLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background text-muted-foreground">
        <RefreshCw className="mr-2 h-4 w-4 animate-spin text-gold" /> Verifying access…
      </main>
    );
  }

  if (!isSuperAdmin) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-6 text-foreground">
        <Card className="max-w-md border-border bg-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-destructive">
              <ShieldAlert className="h-5 w-5" /> Super Admin Only
            </CardTitle>
            <CardDescription>Your account does not have Super Admin privileges.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            {session.data?.isUsher && (
              <Button asChild className="rounded-full bg-gold text-background hover:bg-gold/90">
                <Link to="/verify">Open Usher QR Scanner</Link>
              </Button>
            )}
            <Button type="button" variant="outline" onClick={signOut}>
              Sign out
            </Button>
          </CardContent>
        </Card>
      </main>
    );
  }

  const stats = dashboard.data?.stats;

  return (
    <main className="min-h-screen bg-background px-4 py-8 text-foreground sm:px-6">
      <div className="mx-auto max-w-6xl space-y-8">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-6">
          <div>
            <p className="text-xs uppercase tracking-[0.25em] text-gold">Super Admin Console</p>
            <h1 className="mt-1 font-display text-4xl">Kiambu Philharmonic Box Office</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link to="/verify">
                <QrCode className="h-4 w-4" /> Gate Scanner
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link to="/">Public Site</Link>
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={signOut}>
              <LogOut className="h-4 w-4" /> Sign out
            </Button>
          </div>
        </header>

        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="pb-2">
              <CardDescription className="flex items-center justify-between">
                Total Revenue <CreditCard className="h-4 w-4 text-gold" />
              </CardDescription>
              <CardTitle className="text-2xl text-gold">
                {formatKes(stats?.totalRevenueKes ?? 0)}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              {stats?.paidOrdersCount ?? 0} confirmed orders
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription className="flex items-center justify-between">
                Tickets Sold <Ticket className="h-4 w-4 text-gold" />
              </CardDescription>
              <CardTitle className="text-2xl">{stats?.totalTicketsSold ?? 0}</CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              Across all paid orders
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription className="flex items-center justify-between">
                Checked In <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              </CardDescription>
              <CardTitle className="text-2xl">{stats?.checkedInCount ?? 0}</CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              of {stats?.totalTicketsSold ?? 0} paid tickets
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription className="flex items-center justify-between">
                Active Ushers <Users className="h-4 w-4 text-gold" />
              </CardDescription>
              <CardTitle className="text-2xl">{ushersQuery.data?.length ?? 0}</CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">Gate check-in staff</CardContent>
          </Card>
        </section>

        <Tabs defaultValue="orders" className="space-y-6">
          <TabsList className="grid w-full max-w-lg grid-cols-3">
            <TabsTrigger value="orders">Sales &amp; Orders</TabsTrigger>
            <TabsTrigger value="events">Event &amp; Prices</TabsTrigger>
            <TabsTrigger value="ushers">Staff Access</TabsTrigger>
          </TabsList>

          {/* SALES & ORDERS TAB */}
          <TabsContent value="orders" className="space-y-6">
            {stats && (
              <div className="flex flex-wrap gap-3">
                {(["mpesa", "airtel", "bank", "card", "other"] as const).map((ch) => {
                  const bucket = stats.channelBreakdown[ch] ?? { count: 0, revenueKes: 0 };
                  return (
                    <div
                      key={ch}
                      className="rounded-lg border border-border bg-card px-4 py-2 text-xs"
                    >
                      <span className="font-semibold uppercase text-gold">{ch}</span> ·{" "}
                      {bucket.count} orders · {formatKes(bucket.revenueKes)}
                    </div>
                  );
                })}
              </div>
            )}

            <Card>
              <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle>Orders &amp; Issued Tickets</CardTitle>
                  <CardDescription>
                    Search by buyer name, email, phone, order ref, or KPO ticket code.
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative w-full sm:w-72">
                    <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      placeholder="Search orders or KPO-..."
                      className="pl-9"
                      value={orderSearch}
                      onChange={(e) => setOrderSearch(e.target.value)}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={() => dashboard.refetch()}
                    title="Refresh"
                  >
                    <RefreshCw
                      className={`h-4 w-4 ${dashboard.isFetching ? "animate-spin" : ""}`}
                    />
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {filteredOrders.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">No orders found.</p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Buyer</TableHead>
                        <TableHead>Tickets</TableHead>
                        <TableHead>Total</TableHead>
                        <TableHead>Payment</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredOrders.map((o) => (
                        <TableRow key={o.id}>
                          <TableCell>
                            <p className="font-medium">{o.buyer_name}</p>
                            <p className="text-xs text-muted-foreground">{o.buyer_email}</p>
                            {o.buyer_phone && (
                              <p className="text-xs text-muted-foreground">{o.buyer_phone}</p>
                            )}
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-wrap gap-1">
                              {o.tickets.map((t) => (
                                <Link
                                  key={t.ticket_code}
                                  to="/ticket/$code"
                                  params={{ code: t.ticket_code }}
                                  className={`rounded border px-2 py-0.5 font-mono text-xs ${
                                    t.checked_in_at
                                      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-400"
                                      : "border-border bg-secondary/40 hover:border-gold"
                                  }`}
                                >
                                  {t.ticket_code}
                                </Link>
                              ))}
                            </div>
                          </TableCell>
                          <TableCell className="font-medium tabular-nums">
                            {formatKes(o.total_amount_kes)}
                          </TableCell>
                          <TableCell>
                            <span
                              className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${
                                o.status === "paid"
                                  ? "bg-emerald-500/15 text-emerald-400"
                                  : o.status === "failed"
                                    ? "bg-destructive/20 text-destructive"
                                    : "bg-gold/15 text-gold"
                              }`}
                            >
                              {o.status}
                            </span>
                            {o.payment_method && (
                              <span className="ml-1.5 text-xs uppercase text-muted-foreground">
                                {o.payment_method}
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {new Date(o.created_at).toLocaleString("en-KE")}
                          </TableCell>
                          <TableCell className="text-right">
                            {o.status === "paid" && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={resendMutation.isPending}
                                onClick={() => resendMutation.mutate(o.id)}
                              >
                                <Mail className="h-3.5 w-3.5" />
                                {o.email_sent_at ? "Resend" : "Send Email"}
                              </Button>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* EVENTS & PRICES TAB */}
          <TabsContent value="events" className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-2">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <Calendar className="h-5 w-5 text-gold" /> Concert Details
                  </CardTitle>
                  <CardDescription>
                    Changes update the live landing page and checkout immediately.
                  </CardDescription>
                </div>
                <Button type="button" variant="outline" size="sm" onClick={startNewEvent}>
                  <Plus className="h-4 w-4" /> New Event
                </Button>
              </CardHeader>
              <CardContent className="space-y-5">
                {(dashboard.data?.events.length ?? 0) > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {dashboard.data?.events.map((ev) => (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => loadEventIntoForm(ev)}
                        className={`cursor-pointer rounded-full border px-3 py-1 text-xs transition-colors ${
                          selectedEventId === ev.id
                            ? "border-gold bg-gold/15 text-gold"
                            : "border-border text-muted-foreground"
                        }`}
                      >
                        {ev.title} {ev.is_active ? "• Live" : "• Hidden"}
                      </button>
                    ))}
                  </div>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    saveEventMutation.mutate();
                  }}
                  className="space-y-4"
                >
                  <div className="space-y-1.5">
                    <Label htmlFor="ev-title">Event Title</Label>
                    <Input
                      id="ev-title"
                      required
                      value={evTitle}
                      onChange={(e) => setEvTitle(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ev-sub">Subtitle / Description</Label>
                    <Input
                      id="ev-sub"
                      value={evSubtitle}
                      onChange={(e) => setEvSubtitle(e.target.value)}
                    />
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="ev-date">Event Date</Label>
                      <Input
                        id="ev-date"
                        type="date"
                        value={evDate}
                        onChange={(e) => setEvDate(e.target.value)}
                      />
                      {evDate && (
                        <p className="text-xs text-muted-foreground">{formatEventDate(evDate)}</p>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="ev-time">Time Label</Label>
                      <Input
                        id="ev-time"
                        placeholder="e.g. Doors 5:30 PM · Show 6:30 PM"
                        value={evTime}
                        onChange={(e) => setEvTime(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ev-venue">Venue</Label>
                    <Input
                      id="ev-venue"
                      value={evVenue}
                      onChange={(e) => setEvVenue(e.target.value)}
                    />
                  </div>
                  <label className="flex cursor-pointer items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={evActive}
                      onChange={(e) => setEvActive(e.target.checked)}
                    />
                    Active &amp; open for public ticket sales
                  </label>
                  <Button
                    type="submit"
                    disabled={saveEventMutation.isPending}
                    className="rounded-full bg-gold text-background hover:bg-gold/90"
                  >
                    {saveEventMutation.isPending
                      ? "Saving…"
                      : evId
                        ? "Save Event Changes"
                        : "Create Event"}
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-2">
                <div>
                  <CardTitle>Ticket Tiers &amp; Pricing</CardTitle>
                  <CardDescription>
                    Click a tier to edit its price, capacity, or perks.
                  </CardDescription>
                </div>
                {tierId && (
                  <Button type="button" variant="ghost" size="sm" onClick={resetTierForm}>
                    Clear edit
                  </Button>
                )}
              </CardHeader>
              <CardContent className="space-y-6">
                <ul className="space-y-2">
                  {eventTiers.map((t) => (
                    <li
                      key={t.id}
                      className="flex items-center justify-between gap-3 rounded-lg border border-border bg-secondary/20 p-3"
                    >
                      <button
                        type="button"
                        onClick={() => editTier(t)}
                        className="min-w-0 flex-1 cursor-pointer text-left"
                      >
                        <p className="font-medium">
                          {t.name}{" "}
                          {!t.is_active && (
                            <span className="ml-1 text-xs text-muted-foreground">(Hidden)</span>
                          )}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {formatKes(t.price_kes)} · Sold: {t.sold}
                          {t.capacity !== null ? ` / ${t.capacity}` : " (Unlimited)"} · Checked in:{" "}
                          {t.checkedIn}
                        </p>
                      </button>
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => editTier(t)}
                        >
                          Edit
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={deleteTierMutation.isPending}
                          onClick={() => deleteTierMutation.mutate(t.id)}
                          title="Delete tier"
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    saveTierMutation.mutate();
                  }}
                  className="space-y-4 border-t border-border pt-4"
                >
                  <p className="text-sm font-medium text-gold">
                    {tierId ? "Edit Ticket Tier" : "Add New Ticket Tier"}
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="tier-name">Tier Name</Label>
                      <Input
                        id="tier-name"
                        required
                        placeholder="e.g. VVIP"
                        value={tierName}
                        onChange={(e) => setTierName(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="tier-price">Price (KES)</Label>
                      <Input
                        id="tier-price"
                        type="number"
                        min={0}
                        required
                        value={tierPrice}
                        onChange={(e) => setTierPrice(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="tier-cap">Capacity (blank = unlimited)</Label>
                      <Input
                        id="tier-cap"
                        type="number"
                        min={1}
                        value={tierCapacity}
                        onChange={(e) => setTierCapacity(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="tier-order">Sort Order</Label>
                      <Input
                        id="tier-order"
                        type="number"
                        min={0}
                        value={tierOrder}
                        onChange={(e) => setTierOrder(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="tier-perks">Perks (comma-separated)</Label>
                    <Input
                      id="tier-perks"
                      placeholder="Front-section reserved seat, Concert programme"
                      value={tierPerks}
                      onChange={(e) => setTierPerks(e.target.value)}
                    />
                  </div>
                  <label className="flex cursor-pointer items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={tierActive}
                      onChange={(e) => setTierActive(e.target.checked)}
                    />
                    Available for purchase
                  </label>
                  <Button
                    type="submit"
                    disabled={saveTierMutation.isPending}
                    className="rounded-full bg-gold text-background hover:bg-gold/90"
                  >
                    {saveTierMutation.isPending ? "Saving…" : tierId ? "Update Tier" : "Add Tier"}
                  </Button>
                </form>
              </CardContent>
            </Card>
          </TabsContent>

          {/* USHERS TAB */}
          <TabsContent value="ushers" className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <UserPlus className="h-5 w-5 text-gold" /> Invite Gate Usher
                </CardTitle>
                <CardDescription>
                  Sends a passwordless email invite with the Usher role attached. Ushers can scan QR
                  passes and check guests in only.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    inviteUsherMutation.mutate();
                  }}
                  className="space-y-4"
                >
                  <div className="space-y-1.5">
                    <Label htmlFor="usher-name">Full Name</Label>
                    <Input
                      id="usher-name"
                      required
                      minLength={2}
                      placeholder="e.g. Brian Mwangi"
                      value={usherName}
                      onChange={(e) => setUsherName(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="usher-email">Email Address</Label>
                    <Input
                      id="usher-email"
                      type="email"
                      required
                      placeholder="usher@example.com"
                      value={usherEmail}
                      onChange={(e) => setUsherEmail(e.target.value)}
                    />
                  </div>
                  <Button
                    type="submit"
                    disabled={inviteUsherMutation.isPending}
                    className="rounded-full bg-gold text-background hover:bg-gold/90"
                  >
                    {inviteUsherMutation.isPending ? "Sending invite…" : "Send Usher Invite"}
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Invited Ushers</CardTitle>
                <CardDescription>
                  Staff authorized to scan tickets at the concert entrance.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {ushersQuery.isLoading ? (
                  <p className="text-sm text-muted-foreground">Loading ushers…</p>
                ) : (ushersQuery.data?.length ?? 0) === 0 ? (
                  <p className="text-sm text-muted-foreground">No ushers invited yet.</p>
                ) : (
                  <ul className="space-y-3">
                    {ushersQuery.data?.map((u) => (
                      <li
                        key={u.user_id}
                        className="flex items-center justify-between gap-3 rounded-lg border border-border p-3"
                      >
                        <div className="min-w-0">
                          <p className="font-medium">{u.full_name}</p>
                          <p className="truncate text-xs text-muted-foreground">{u.email}</p>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={removeUsherMutation.isPending}
                          onClick={() => removeUsherMutation.mutate(u.user_id)}
                          className="text-destructive hover:text-destructive"
                        >
                          <Trash2 className="h-4 w-4" /> Remove
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <KeyRound className="h-5 w-5 text-gold" /> Super Admin Passwords
                </CardTitle>
                <CardDescription>
                  Generate a temporary password for an existing super admin. It replaces their
                  previous password and is shown only in this window.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {superAdminsQuery.isLoading ? (
                  <p className="text-sm text-muted-foreground">Loading super admins…</p>
                ) : (
                  <ul className="space-y-3">
                    {superAdminsQuery.data?.map((admin) => (
                      <li
                        key={admin.user_id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3"
                      >
                        <div className="min-w-0">
                          <p className="font-medium">{admin.full_name}</p>
                          <p className="truncate text-xs text-muted-foreground">{admin.email}</p>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={generatePasswordMutation.isPending}
                          onClick={() =>
                            generatePasswordMutation.mutate({
                              userId: admin.user_id,
                              email: admin.email,
                            })
                          }
                        >
                          <KeyRound className="h-4 w-4" /> Generate temporary password
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      <Dialog
        open={temporaryPassword !== null}
        onOpenChange={(open) => {
          if (!open) setTemporaryPassword(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Temporary Admin Password</DialogTitle>
            <DialogDescription>
              Share this privately with {temporaryPassword?.email}. Do not post it in a group chat
              or email thread.
            </DialogDescription>
          </DialogHeader>
          {temporaryPassword && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="temporary-password">Temporary password</Label>
                <Input
                  id="temporary-password"
                  readOnly
                  value={temporaryPassword.password}
                  onFocus={(event) => event.target.select()}
                  className="font-mono"
                />
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={async () => {
                  await navigator.clipboard.writeText(temporaryPassword.password);
                  toast.success("Password copied");
                }}
              >
                <Copy className="h-4 w-4" /> Copy password
              </Button>
              <p className="text-xs text-muted-foreground">
                Closing this window clears the password from this page. The admin can request a
                password setup link later if they want to choose a different one.
              </p>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </main>
  );
}
