"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Mark } from "./display";
import { Terrace } from "./masthead";
import { Field } from "./ui";

type Mode = "masuk" | "daftar" | "lupa" | "reset";
const TITLE: Record<Mode, string> = { masuk: "Log masuk", daftar: "Cipta akaun", lupa: "Lupa kata laluan", reset: "Kata laluan baru" };

export function Login({ start, notice }: { start: Mode; notice?: string }) {
  const [mode, setMode] = useState<Mode>(start), [msg, setMsg] = useState(notice ?? ""), [busy, setBusy] = useState(false), router = useRouter();
  const [show, setShow] = useState(false), page = useRef<HTMLElement>(null), form = useRef<HTMLFormElement>(null);
  /** The street lights up house by house as the form is filled in, and fully while signing in. */
  const light = () => {
    const all = [...form.current!.querySelectorAll("input")], left = all.filter((i) => !i.value || !i.validity.valid).length / all.length;
    page.current!.style.setProperty("--scan", `${busy ? 0 : 10 + 68 * left}%`);
  };
  useEffect(light);
  const go = (path: string) => { router.replace(path); router.refresh(); };
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget), email = String(f.get("email") ?? "").trim(), password = String(f.get("password") ?? ""), { auth } = createClient();
    if ((mode === "daftar" || mode === "reset") && password.length < 10) return setMsg("Guna sekurang-kurangnya 10 aksara untuk kata laluan.");
    setBusy(true); setMsg("");
    const back = `${location.origin}/auth/callback`;
    if (mode === "masuk") {
      const { error } = await auth.signInWithPassword({ email, password });
      if (!error) return go("/");
      setMsg(error.code === "invalid_credentials" ? "Email atau kata laluan salah." : error.code === "email_not_confirmed" ? "Sahkan email dulu. Semak inbox kau." : "Tak dapat log masuk. Cuba lagi sekejap lagi.");
    } else if (mode === "daftar") {
      const { data, error } = await auth.signUp({ email, password, options: { emailRedirectTo: back } });
      if (data.session) return go("/");
      setMsg(error ? "Akaun tak dapat dicipta. Guna kata laluan yang lebih kuat dan cuba lagi." : "Semak inbox kau dan tekan link untuk sahkan email.");
    } else if (mode === "lupa") {
      await auth.resetPasswordForEmail(email, { redirectTo: `${back}?next=/reset` });
      setMsg("Kalau email itu betul, link untuk tukar kata laluan dah dihantar.");
    } else {
      const { error } = await auth.updateUser({ password });
      if (!error) return go("/");
      setMsg("Kata laluan tak dapat ditukar. Guna kata laluan yang lain.");
    }
    setBusy(false);
  };
  return (
    <main ref={page} style={{ "--scan": "78%" } as React.CSSProperties} className="masthead street flex min-h-dvh flex-col overflow-hidden">
      <div className="mx-auto grid w-full max-w-[1360px] flex-1 content-center items-center gap-8 px-6 py-8 sm:px-10 lg:grid-cols-[1fr_400px] lg:gap-16">
        <div>
          <div className="mb-6 flex items-center gap-2.5 lg:mb-10"><Mark className="w-7" /><span className="wide font-semibold">Al-Arf OS</span></div>
          <p className="wordmark text-[clamp(3.25rem,17vw,6rem)] whitespace-nowrap lg:text-[clamp(5rem,10.5vw,10rem)]">AL ARF</p>
          <p className="mt-5 hidden max-w-md text-xl text-dim lg:block">Setiap projek flip, dari hari sign sampai duit masuk.</p>
        </div>
        <form ref={form} onSubmit={submit} onInput={light} className="rise panel grid w-full gap-5 p-6 sm:p-8">
          <h1 className="text-2xl font-semibold">{TITLE[mode]}</h1>
          {mode !== "reset" && <Field label="Email"><input name="email" type="email" required autoComplete="email" className="field" /></Field>}
          {mode !== "lupa" && <div className="relative"><Field label="Kata laluan" hint={mode === "masuk" ? undefined : "Sekurang-kurangnya 10 aksara"}><input name="password" type={show ? "text" : "password"} required autoComplete={mode === "masuk" ? "current-password" : "new-password"} className="field pr-14!" /></Field>
            <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Sembunyikan aksara" : "Tunjukkan aksara"} className="btn btn-icon absolute right-1.5 top-[30px]">{show ? <EyeOff className="size-5" /> : <Eye className="size-5" />}</button></div>}
          {msg && <p role="alert" className="rounded-[10px] bg-raised px-3 py-2.5 text-sm">{msg}</p>}
          <button className="btn btn-main min-h-12!" disabled={busy}>{busy ? "Sekejap…" : TITLE[mode]}</button>
          {(mode === "masuk" || mode === "lupa") && <button type="button" className="-my-2 min-h-11 justify-self-start text-sm text-dim underline underline-offset-4 hover:text-ink" onClick={() => { setMode(mode === "masuk" ? "lupa" : "masuk"); setMsg(""); }}>{mode === "masuk" ? "Lupa kata laluan" : "Kembali ke log masuk"}</button>}
        </form>
      </div>
      <div className="relative h-[max(8rem,21vw)] shrink-0" aria-hidden>
        <Terrace lit={false} />
        <div className="scan-lit absolute inset-0"><Terrace lit /></div>
        <span className="scan-line" />
      </div>
    </main>
  );
}
