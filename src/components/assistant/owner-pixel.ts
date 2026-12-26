// Called only after explicit opt-in on a public KL seller page.
const pixelId = "1165315176491315";
type EventName = "PageView" | "Lead" | "Contact";
type Fbq = ((...args: unknown[]) => void) & {
  queue: unknown[][];
  callMethod?: (...args: unknown[]) => void;
  push?: Fbq;
  loaded: boolean;
  version: string;
};
type MetaWindow = Window & { fbq?: Fbq; _fbq?: Fbq };

export function startOwnerPixel() {
  const w = window as MetaWindow;
  const sent = new Set<EventName>();
  const send = (event: EventName) => {
    if (sent.has(event)) return;
    sent.add(event);
    try {
      w.fbq?.("trackSingle", pixelId, event);
    } catch {
      // Tracking should never block a submission or the WhatsApp handoff.
    }
  };
  try {
    if (!w.fbq) {
      const fbq: Fbq = Object.assign((...args: unknown[]) => {
        if (fbq.callMethod) fbq.callMethod(...args);
        else fbq.queue.push(args);
      }, { queue: [] as unknown[][], loaded: true, version: "2.0" });
      w.fbq = w._fbq = fbq;
      fbq.push = fbq;
      const script = document.createElement("script");
      script.async = true;
      script.src = "https://connect.facebook.net/en_US/fbevents.js";
      document.head.appendChild(script);
    }
    w.fbq("set", "autoConfig", false, pixelId);
    w.fbq("init", pixelId);
    send("PageView");
  } catch {
    return () => {};
  }
  return send;
}
