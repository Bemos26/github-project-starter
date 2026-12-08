declare module "intasend-inlinejs-sdk" {
  export interface IntaSendInstance {
    on(event: "COMPLETE" | "FAILED" | "IN-PROGRESS", cb: (message?: Record<string, unknown>) => void): IntaSendInstance;
    run(payload: Record<string, unknown>): IntaSendInstance;
    exitPay(): void;
    /** Set by the SDK after the checkout is created. Read defensively. */
    _checkoutID?: unknown;
    _signature?: unknown;
  }
  const IntaSend: new (options: {
    publicAPIKey: string;
    redirectURL?: string;
    live?: boolean;
    mode?: "popup" | "inline";
  }) => IntaSendInstance;
  export default IntaSend;
}
