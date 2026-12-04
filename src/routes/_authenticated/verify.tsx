import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  LayoutDashboard,
  LogOut,
  RefreshCw,
  Search,
  UserCheck,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { getStaffSession } from "@/lib/staff.functions";
import {
  checkInTicket,
  getGateStats,
  lookupTicket,
  type ScannedTicketDetails,
} from "@/lib/checkin.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const Route = createFileRoute("/_authenticated/verify")({
  head: () => ({
    meta: [
      { title: "Gate QR Scanner — Kiambu Philharmonic Orchestra" },
      { name: "description", content: "Verify concert tickets and check in Kiambu Philharmonic Orchestra guests." },
      { property: "og:title", content: "Gate QR Scanner — Kiambu Philharmonic Orchestra" },
      { property: "og:description", content: "Verify concert tickets and check in Kiambu Philharmonic Orchestra guests." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: VerifyGatePage,
});

function playGateTone(type: "success" | "warning" | "error") {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      if (type === "success") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(784, ctx.currentTime);
        osc.frequency.setValueAtTime(1046, ctx.currentTime + 0.1);
      } else if (type === "warning") {
        osc.type = "triangle";
        osc.frequency.setValueAtTime(440, ctx.currentTime);
      } else {
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(180, ctx.currentTime);
      }
      gain.gain.setValueAtTime(0.25, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.35);
    }
  } catch {
    // Audio feedback is best-effort.
  }
  try {
    if (navigator?.vibrate) {
      if (type === "success") navigator.vibrate([80, 40, 80]);
      else if (type === "warning") navigator.vibrate([150, 60, 150]);
      else navigator.vibrate([250, 100, 250]);
    }
  } catch {
    // Vibration is best-effort.
  }
}

type ScanOutcome =
  | { state: "idle" }
  | { state: "admitted"; ticket: ScannedTicketDetails }
  | { state: "ready"; ticket: ScannedTicketDetails }
  | { state: "already_checked_in"; ticket: ScannedTicketDetails }
  | { state: "invalid"; message: string; ticket?: ScannedTicketDetails };

function VerifyGatePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const fetchSession = useServerFn(getStaffSession);
  const fetchStats = useServerFn(getGateStats);
  const lookupFn = useServerFn(lookupTicket);
  const checkInFn = useServerFn(checkInTicket);

  const session = useQuery({
    queryKey: ["staff-session"],
    queryFn: () => fetchSession(),
    retry: false,
  });
  const isStaff = session.data?.isSuperAdmin === true || session.data?.isUsher === true;

  const statsQuery = useQuery({
    queryKey: ["gate-stats"],
    queryFn: () => fetchStats(),
    enabled: isStaff,
    refetchInterval: 15_000,
  });

  const [manualInput, setManualInput] = useState("");
  const [autoCheckIn, setAutoCheckIn] = useState(true);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<ScanOutcome>({ state: "idle" });

  const scannerRef = useRef<{ stop: () => Promise<void>; clear: () => void } | null>(null);
  const lastScanRef = useRef<{ raw: string; at: number }>({ raw: "", at: 0 });
  const processingRef = useRef(false);

  const stopCamera = useCallback(async () => {
    const instance = scannerRef.current;
    scannerRef.current = null;
    setCameraActive(false);
    if (!instance) return;
    try {
      await instance.stop();
      instance.clear();
    } catch {
      // Ignore cleanup errors if camera wasn't running.
    }
  }, []);

  useEffect(() => {
    return () => {
      void stopCamera();
    };
  }, [stopCamera]);

  const handleCheckIn = useCallback(
    async (ticketId: string) => {
      setBusy(true);
      try {
        const res = await checkInFn({ data: { ticketId } });
        if (res.status === "checked_in") {
          playGateTone("success");
          setOutcome({ state: "admitted", ticket: res.ticket });
          queryClient.invalidateQueries({ queryKey: ["gate-stats"] });
        } else if (res.status === "already_checked_in") {
          playGateTone("warning");
          setOutcome({ state: "already_checked_in", ticket: res.ticket });
        } else {
          playGateTone("error");
          setOutcome({
            state: "invalid",
            message: res.error ?? "Ticket cannot be admitted.",
            ...(res.ticket ? { ticket: res.ticket } : {}),
          });
        }
      } catch (err) {
        playGateTone("error");
        toast.error(err instanceof Error ? err.message : "Check-in failed");
      } finally {
        setBusy(false);
      }
    },
    [checkInFn, queryClient],
  );

  const processRawCode = useCallback(
    async (raw: string) => {
      if (processingRef.current) return;
      const trimmed = raw.trim();
      if (!trimmed) return;
      const now = Date.now();
      if (lastScanRef.current.raw === trimmed && now - lastScanRef.current.at < 3000) return;
      lastScanRef.current = { raw: trimmed, at: now };

      processingRef.current = true;
      setBusy(true);
      try {
        const res = await lookupFn({ data: { raw: trimmed } });
        if (!res.found) {
          playGateTone("error");
          setOutcome({ state: "invalid", message: res.error });
          return;
        }
        const t = res.ticket;
        if (t.orderStatus !== "paid") {
          playGateTone("error");
          setOutcome({
            state: "invalid",
            message: `Order status is "${t.orderStatus}" (not paid).`,
            ticket: t,
          });
          return;
        }
        if (t.checkedInAt) {
          playGateTone("warning");
          setOutcome({ state: "already_checked_in", ticket: t });
          return;
        }
        if (autoCheckIn) {
          await handleCheckIn(t.id);
        } else {
          playGateTone("success");
          setOutcome({ state: "ready", ticket: t });
        }
      } catch (err) {
        playGateTone("error");
        setOutcome({
          state: "invalid",
          message: err instanceof Error ? err.message : "Lookup failed.",
        });
      } finally {
        setBusy(false);
        processingRef.current = false;
      }
    },
    [autoCheckIn, handleCheckIn, lookupFn],
  );

  async function startCamera() {
    setCameraError(null);
    setCameraStarting(true);
    try {
      await stopCamera();
      const { Html5Qrcode } = await import("html5-qrcode");
      const containerId = "kpo-qr-reader";
      const el = document.getElementById(containerId);
      if (!el) throw new Error("Scanner container missing");

      const qr = new Html5Qrcode(containerId);
      scannerRef.current = qr;
      const cameras = await Html5Qrcode.getCameras();
      if (!cameras.length) throw new Error("No camera detected on this device.");

      const backCam = cameras.find((c) => /back|rear|environment/i.test(c.label));
      const cameraConfig = backCam ? backCam.id : { facingMode: "environment" };

      await qr.start(
        cameraConfig,
        { fps: 10, qrbox: { width: 240, height: 240 } },
        (decodedText) => {
          void processRawCode(decodedText);
        },
        () => {
          // Ignore per-frame decode misses.
        },
      );
      setCameraActive(true);
    } catch (err) {
      setCameraError(
        err instanceof Error ? err.message : "Could not access camera. Check browser permissions.",
      );
      await stopCamera();
    } finally {
      setCameraStarting(false);
    }
  }

  async function signOut() {
    await stopCamera();
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  if (session.isLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background text-muted-foreground">
        <RefreshCw className="mr-2 h-4 w-4 animate-spin text-gold" /> Loading scanner…
      </main>
    );
  }

  if (!isStaff) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-6 text-foreground">
        <Card className="max-w-md">
          <CardHeader>
            <CardTitle>Staff Role Required</CardTitle>
            <CardDescription>
              Only invited Ushers or Super Admins can check in tickets.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button type="button" variant="outline" onClick={signOut}>
              Sign out
            </Button>
          </CardContent>
        </Card>
      </main>
    );
  }

  const stats = statsQuery.data;
  const pct =
    stats && stats.totalPaid > 0 ? Math.round((stats.checkedIn / stats.totalPaid) * 100) : 0;

  return (
    <main className="min-h-screen bg-background px-4 py-6 text-foreground sm:px-6">
      <div className="mx-auto max-w-2xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-gold">Gate Check-In</p>
            <h1 className="font-display text-3xl">Ticket Scanner</h1>
          </div>
          <div className="flex items-center gap-2">
            {session.data?.isSuperAdmin && (
              <Button asChild variant="outline" size="sm">
                <Link to="/admin">
                  <LayoutDashboard className="h-4 w-4" /> Admin
                </Link>
              </Button>
            )}
            <Button type="button" variant="ghost" size="sm" onClick={signOut}>
              <LogOut className="h-4 w-4" /> Sign out
            </Button>
          </div>
        </header>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-baseline justify-between">
              <span className="text-xs uppercase tracking-wider text-muted-foreground">
                Door Progress
              </span>
              <span className="font-semibold tabular-nums">
                {stats?.checkedIn ?? 0} / {stats?.totalPaid ?? 0} admitted ({pct}%)
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-secondary">
              <div className="h-full bg-gold transition-all" style={{ width: `${pct}%` }} />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle className="text-lg">Phone Camera QR Scanner</CardTitle>
              <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  checked={autoCheckIn}
                  onChange={(e) => setAutoCheckIn(e.target.checked)}
                />
                Auto-admit on valid scan
              </label>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="overflow-hidden rounded-xl border border-border bg-black/50">
              <div
                id="kpo-qr-reader"
                className={cameraActive || cameraStarting ? "min-h-[280px] w-full" : "hidden"}
              />
              {!cameraActive && !cameraStarting && (
                <div className="flex min-h-[180px] flex-col items-center justify-center gap-3 p-6 text-center">
                  <Camera className="h-8 w-8 text-gold" />
                  <p className="text-sm text-muted-foreground">
                    Point your phone camera at the guest&apos;s ticket QR code.
                  </p>
                </div>
              )}
              {cameraStarting && (
                <div className="flex min-h-[180px] items-center justify-center p-6 text-center text-sm text-muted-foreground">
                  Starting camera…
                </div>
              )}
            </div>

            {cameraError && <p className="text-sm text-destructive">{cameraError}</p>}

            <div className="flex flex-wrap gap-2">
              {!cameraActive ? (
                <Button
                  type="button"
                  disabled={cameraStarting}
                  onClick={startCamera}
                  className="flex-1 rounded-full bg-gold text-background hover:bg-gold/90"
                >
                  <Camera className="h-4 w-4" />
                  {cameraStarting ? "Starting camera…" : "Start Camera Scanner"}
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void stopCamera()}
                  className="flex-1 rounded-full"
                >
                  <CameraOff className="h-4 w-4" /> Stop Camera
                </Button>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void processRawCode(manualInput);
              }}
              className="flex gap-2 border-t border-border pt-4"
            >
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Manual code e.g. KPO-7A4B9C"
                  className="pl-9 uppercase"
                  value={manualInput}
                  onChange={(e) => setManualInput(e.target.value)}
                />
              </div>
              <Button type="submit" variant="secondary" disabled={busy || !manualInput.trim()}>
                Verify
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* RESULT BANNER */}
        {outcome.state === "admitted" && (
          <div className="rounded-2xl border border-emerald-500/50 bg-emerald-500/15 p-6">
            <div className="flex items-center gap-3 text-emerald-400">
              <CheckCircle2 className="h-7 w-7 shrink-0" />
              <div>
                <p className="text-lg font-semibold">VALID — ADMITTED</p>
                <p className="text-sm text-emerald-200">
                  {outcome.ticket.buyerName} · {outcome.ticket.tierName}
                </p>
              </div>
            </div>
            <p className="mt-3 font-mono text-sm text-foreground">{outcome.ticket.ticketCode}</p>
          </div>
        )}

        {outcome.state === "ready" && (
          <div className="space-y-4 rounded-2xl border border-gold/50 bg-gold/10 p-6">
            <div className="flex items-center gap-3 text-gold">
              <UserCheck className="h-7 w-7 shrink-0" />
              <div>
                <p className="text-lg font-semibold">VALID TICKET — READY</p>
                <p className="text-sm text-foreground">
                  {outcome.ticket.buyerName} · {outcome.ticket.tierName} ·{" "}
                  <span className="font-mono">{outcome.ticket.ticketCode}</span>
                </p>
              </div>
            </div>
            <Button
              type="button"
              disabled={busy}
              onClick={() => void handleCheckIn(outcome.ticket.id)}
              className="w-full rounded-full bg-gold text-background hover:bg-gold/90"
            >
              Confirm Check-In
            </Button>
          </div>
        )}

        {outcome.state === "already_checked_in" && (
          <div className="rounded-2xl border border-amber-500/50 bg-amber-500/15 p-6">
            <div className="flex items-center gap-3 text-amber-400">
              <AlertTriangle className="h-7 w-7 shrink-0" />
              <div>
                <p className="text-lg font-semibold">ALREADY CHECKED IN</p>
                <p className="text-sm text-amber-200">
                  {outcome.ticket.buyerName} · {outcome.ticket.tierName} (
                  {outcome.ticket.ticketCode})
                </p>
              </div>
            </div>
            {outcome.ticket.checkedInAt && (
              <p className="mt-2 text-xs text-amber-200/80">
                First scanned at {new Date(outcome.ticket.checkedInAt).toLocaleString("en-KE")}
              </p>
            )}
          </div>
        )}

        {outcome.state === "invalid" && (
          <div className="rounded-2xl border border-destructive/50 bg-destructive/15 p-6">
            <div className="flex items-center gap-3 text-destructive">
              <XCircle className="h-7 w-7 shrink-0" />
              <div>
                <p className="text-lg font-semibold">DO NOT ADMIT</p>
                <p className="text-sm text-foreground">{outcome.message}</p>
              </div>
            </div>
          </div>
        )}

        {stats && stats.recentCheckIns.length > 0 && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Recent Gate Check-Ins</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="divide-y divide-border text-sm">
                {stats.recentCheckIns.map((r) => (
                  <li key={r.id} className="flex items-center justify-between py-2">
                    <div>
                      <span className="font-mono text-xs text-gold">{r.ticketCode}</span>{" "}
                      <span className="ml-1.5 font-medium">{r.buyerName}</span>
                      <span className="ml-1.5 text-xs text-muted-foreground">({r.tierName})</span>
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {new Date(r.checkedInAt).toLocaleTimeString("en-KE")}
                    </span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}
      </div>
    </main>
  );
}
