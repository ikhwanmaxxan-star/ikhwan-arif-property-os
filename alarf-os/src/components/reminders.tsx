"use client";

import { useEffect, useState } from "react";
import { Bell, BellOff } from "lucide-react";
import { pushKey } from "@/lib/push-key";
import type { Reminder } from "@/lib/reminders";
import { createClient } from "@/lib/supabase/client";
import { ok, useSave } from "./ui";

const bytes = (b64: string) => Uint8Array.from(atob(b64.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
type State = "checking" | "off" | "on" | "blocked" | "install" | "none";

export function PhoneReminders() {
  const { busy, run } = useSave(), [state, setState] = useState<State>("checking");
  useEffect(() => {
    const look = async (): Promise<State> => {
      const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      if (apple && !matchMedia("(display-mode: standalone)").matches) return "install";
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "none";
      if (Notification.permission === "denied") return "blocked";
      const sub = await (await navigator.serviceWorker.getRegistration("/"))?.pushManager.getSubscription();
      if (!sub) return "off";
      const { data } = await createClient().from("push_devices").select("endpoint").eq("endpoint", sub.endpoint).maybeSingle();
      return data ? "on" : "off";
    };
    look().then(setState, () => setState("none"));
  }, []);
  const turnOn = () => run(async () => {
    // Asked first: a phone only shows its question straight after a tap.
    const said = await Notification.requestPermission();
    if (said !== "granted") { setState(said === "denied" ? "blocked" : "off"); throw new Error("Notifications were not allowed on this device."); }
    const key = await pushKey();
    await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
    const reg = await navigator.serviceWorker.ready;
    await (await reg.pushManager.getSubscription())?.unsubscribe();
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) }).catch(() => { throw new Error("This device could not turn on notifications. Check your internet and try again."); }), j = sub.toJSON();
    await ok(createClient().from("push_devices").upsert({ endpoint: j.endpoint, p256dh: j.keys!.p256dh, auth: j.keys!.auth }));
    setState("on");
  }, "Reminders are on for this device");
  const turnOff = () => run(async () => {
    const sub = await (await navigator.serviceWorker.getRegistration("/"))?.pushManager.getSubscription();
    if (sub) { await ok(createClient().from("push_devices").delete().eq("endpoint", sub.endpoint)); await sub.unsubscribe(); }
    setState("off");
  }, "Reminders are off for this device");
  const text: Record<State, string> = {
    checking: "Checking this device…", off: "Get a message at 10 pm on days when nothing was recorded or something is still missing.", on: "On for this device. You get a message at 10 pm when nothing was recorded that day or something is still missing.",
    blocked: "Notifications are blocked for this app. Allow them in your phone or browser settings, then open this page again.", none: "This browser cannot show notifications. Open the app in Chrome, Edge or Safari.",
    install: "On iPhone, the app must be on your Home Screen first. Follow these steps in Safari:",
  };
  return (
    <section aria-label="Phone notifications" className="panel p-6 sm:p-7">
      <h2 className="flex items-center gap-2.5 text-lg font-semibold">{state === "on" ? <Bell className="size-5 text-lamp" /> : <BellOff className="size-5 text-dim" />}Phone notifications</h2>
      <p className="mt-2 max-w-xl text-dim">{text[state]}</p>
      {state === "install" && <ol className="mt-3 list-decimal space-y-1.5 pl-5"><li>Tap the Share button.</li><li>Choose Add to Home Screen, then Add.</li><li>Open Al-Arf OS from the new icon and log in.</li><li>Tap the bell and turn on notifications.</li></ol>}
      {state === "off" && <button type="button" className="btn btn-main mt-5" disabled={busy} onClick={turnOn}>Turn on notifications</button>}
      {state === "on" && <div className="mt-5 flex flex-wrap gap-2"><button type="button" className="btn" disabled={busy} onClick={() => run(async () => { await ok(createClient().rpc("push_test")); }, "Test sent. It should arrive within a minute")}>Send a test</button><button type="button" className="btn" disabled={busy} onClick={turnOff}>Turn off</button></div>}
    </section>
  );
}

export function NoReceipt({ of }: { of: NonNullable<Reminder["receipt"]> }) {
  const { busy, run } = useSave();
  return <button type="button" className="btn" disabled={busy} onClick={() => run(async () => { await ok(createClient().from(of.table).update({ no_receipt: true }).eq("id", of.id)); }, "You will not be reminded about this one again")}>No receipt</button>;
}
