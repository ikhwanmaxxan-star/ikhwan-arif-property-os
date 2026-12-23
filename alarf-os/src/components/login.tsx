"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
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
    <main className="flex min-h-dvh items-center justify-center p-5">
      <form onSubmit={submit} className="grid w-full max-w-sm gap-4">
        <div className="mb-2 flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.svg" alt="" className="size-11" /><span className="wide text-xl font-extrabold">Al-Arf OS</span>
        </div>
        <h1 className="text-2xl font-extrabold">{TITLE[mode]}</h1>
        {mode !== "reset" && <Field label="Email"><input name="email" type="email" required autoComplete="email" className="field" /></Field>}
        {mode !== "lupa" && <Field label="Kata laluan" hint={mode === "masuk" ? undefined : "Sekurang-kurangnya 10 aksara"}><input name="password" type="password" required autoComplete={mode === "masuk" ? "current-password" : "new-password"} className="field" /></Field>}
        {msg && <p role="alert" className="rounded-[10px] bg-raised px-3 py-2.5 text-sm">{msg}</p>}
        <button className="btn btn-main" disabled={busy}>{TITLE[mode]}</button>
        {(mode === "masuk" || mode === "lupa") && <button type="button" className="justify-self-start text-sm text-dim underline underline-offset-4 hover:text-ink" onClick={() => { setMode(mode === "masuk" ? "lupa" : "masuk"); setMsg(""); }}>{mode === "masuk" ? "Lupa kata laluan" : "Kembali ke log masuk"}</button>}
      </form>
    </main>
  );
}
