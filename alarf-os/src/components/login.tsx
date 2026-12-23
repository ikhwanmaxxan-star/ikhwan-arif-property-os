"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Mark } from "./display";
import { Field } from "./ui";

type Mode = "masuk" | "daftar" | "lupa" | "reset";
const TITLE: Record<Mode, string> = { masuk: "Log masuk", daftar: "Cipta akaun", lupa: "Lupa kata laluan", reset: "Kata laluan baru" };

export function Login({ start, notice }: { start: Mode; notice?: string }) {
  const [mode, setMode] = useState<Mode>(start), [msg, setMsg] = useState(notice ?? ""), [busy, setBusy] = useState(false), router = useRouter();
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
    <main className="grid min-h-dvh lg:grid-cols-[1.15fr_1fr]">
      <div className="relative hidden overflow-hidden bg-panel lg:block" aria-hidden><svg viewBox="0 0 800 1000" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 size-full"><path d="M400 210 0 560v440h400z" fill="#2b3130" /><path d="m400 210 400 350v440H400z" fill="#f4b94a" /><path d="M110 690h170v190H110z" fill="#1c201f" /><path d="M195 690v190M110 785h170" stroke="#2b3130" strokeWidth="10" /><path d="M520 690h170v190H520z" fill="#fff3d6" /><path d="M605 690v190M520 785h170" stroke="#f4b94a" strokeWidth="10" /></svg></div>
      <div className="flex items-center justify-center p-6">
      <form onSubmit={submit} className="rise grid w-full max-w-sm gap-5">
        <div className="mb-6 flex items-center gap-3"><Mark className="w-9" /><span className="wide text-xl font-semibold">Al-Arf OS</span></div>
        <h1 className="text-3xl font-semibold">{TITLE[mode]}</h1>
        {mode !== "reset" && <Field label="Email"><input name="email" type="email" required autoComplete="email" className="field" /></Field>}
        {mode !== "lupa" && <Field label="Kata laluan" hint={mode === "masuk" ? undefined : "Sekurang-kurangnya 10 aksara"}><input name="password" type="password" required autoComplete={mode === "masuk" ? "current-password" : "new-password"} className="field" /></Field>}
        {msg && <p role="alert" className="rounded-[10px] bg-raised px-3 py-2.5 text-sm">{msg}</p>}
        <button className="btn btn-main" disabled={busy}>{TITLE[mode]}</button>
        {(mode === "masuk" || mode === "lupa") && <button type="button" className="justify-self-start text-sm text-dim underline underline-offset-4 hover:text-ink" onClick={() => { setMode(mode === "masuk" ? "lupa" : "masuk"); setMsg(""); }}>{mode === "masuk" ? "Lupa kata laluan" : "Kembali ke log masuk"}</button>}
      </form>
      </div>
    </main>
  );
}
