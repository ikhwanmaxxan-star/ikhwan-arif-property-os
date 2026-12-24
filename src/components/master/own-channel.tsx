"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ExternalLink, Link2, Loader2, MessageCircle, RefreshCw, Send } from "lucide-react";
import { toast } from "sonner";
import { copyText } from "@/components/properties/controls";
import { ConfirmDelete } from "@/components/shared/confirm-delete";
import { useFormAction } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import { finishSync, newBoardLink, saveSync, setBoardLink, setOwnChannel, startSync } from "@/lib/actions/own-channel";
import { formatDateTime } from "@/lib/format";
import { changed, findOrigins, postIds, readOwnPost, type OwnPost, type OwnRow } from "@/lib/own-channel";
import { findChannel, forAccount, history, readKeys, reread, whoAmI } from "@/lib/telegram-client";

type Channel = { id: string; title: string; own: boolean; read_at: string | null; read_to: number; read_from: number | null };
const say = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");
const AGAIN = 30 * 60_000;

/** The owner's channel: read with the owner's own Telegram sign-in, in this browser. */
export function OwnChannel({ channel, choices, scope }: { channel: Channel | null; choices: { id: string; title: string }[]; scope: string }) {
  const router = useRouter(), { pending, run } = useFormAction();
  const [on, setOn] = useState<boolean | null>(null), [step, setStep] = useState(""), [error, setError] = useState(""), [done, setDone] = useState("");
  const busy = useRef(false);

  const update = async (quiet: boolean) => {
    if (!channel || busy.current) return;
    busy.current = true; setError(""); setDone(""); setStep("Connecting to Telegram");
    const sum = { added: 0, changed: 0, gone: 0 };
    const save = async (rows: OwnRow[], gone: number[], to: number, from: number | null) => {
      for (let i = 0; i === 0 || i < rows.length; i += 50) {
        const last = i + 50 >= rows.length;
        // The place that was reached is only noted once everything before it is saved
        const r = await saveSync(channel.id, { rows: rows.slice(i, i + 50), gone: i ? [] : gone, to: last ? to : 0, from: last ? from : null });
        if (!r.ok) throw new Error(r.error);
        sum.added += r.data.added; sum.changed += r.data.changed; sum.gone += r.data.gone;
      }
    };
    try {
      await forAccount(scope);
      if (!(await whoAmI())) { setOn(false); return; }
      const s = await startSync(channel.id);
      if (!s.ok) throw new Error(s.error);
      const { username, title, readTo, readFrom, known } = s.data, c = await findChannel(username);
      const seen = new Map<number, OwnPost | null>();
      const read = async (posts: OwnPost[]) => {
        const origins = await findOrigins(posts, (ids) => reread(c, ids), seen);
        return posts.flatMap((p) => readOwnPost(p, username, title, undefined, origins.get(p.id)));
      };

      // 1. Saved posts, in case one was edited or deleted
      const ids = postIds(known);
      for (let i = 0; i < ids.length; i += 100) {
        setStep(`Checking saved posts: ${i.toLocaleString()} of ${ids.length.toLocaleString()}`);
        const part = ids.slice(i, i + 100), now = await reread(c, part), here = new Set(now.map((p) => p.id));
        if (part.length > 5 && !now.length) throw new Error("Telegram did not show any of your saved posts, so nothing was changed. Try again later.");
        const rows = changed(await read(now.filter((p) => p.date)), known), gone = part.filter((id) => !here.has(id));
        if (rows.length || gone.length) await save(rows, gone, 0, null);
      }
      // 2. Posts since the last time
      if (readTo > 0) {
        let before = 0, top = readTo; const fresh: OwnPost[] = [];
        for (;;) {
          setStep("Reading new posts");
          const page = await history(c, before, readTo);
          fresh.push(...page.posts);
          if (!before) top = Math.max(top, ...page.posts.map((p) => p.id));
          if (!page.lowest || page.lowest <= readTo + 1) break;
          before = page.lowest;
        }
        await save((await read(fresh)).filter((r) => known[r.fields.source_key] === undefined), [], top, null);
      }
      // 3. The rest of the history, the first time. It goes on from where it stopped.
      if (readFrom !== 0) {
        let before = readFrom ?? 0, seen = 0, top = 0, rows: OwnRow[] = [];
        for (let n = 1; ; n++) {
          const page = await history(c, before, 0);
          seen += page.posts.length;
          if (!before) top = Math.max(0, ...page.posts.map((p) => p.id));
          setStep(`Reading your channel: ${seen.toLocaleString()} posts read, ${sum.added.toLocaleString()} listings saved. Keep this page open.`);
          rows.push(...await read(page.posts));
          const end = !page.lowest || page.lowest <= 1 || page.lowest === before;
          if (end || n % 3 === 0) { await save(rows, [], top, end ? 0 : page.lowest); rows = []; }
          if (end) break;
          before = page.lowest;
        }
      }
      const parts = [[sum.added, "new"], [sum.changed, "changed"], [sum.gone, "deleted from the channel"]].filter(([n]) => n).map(([n, w]) => `${n.toLocaleString()} ${w}`);
      setDone(parts.length ? `Up to date: ${parts.join(", ")}.` : "Up to date. Nothing new.");
      if (parts.length || !quiet) await finishSync();
    } catch (e) { setError(say(e)); if (sum.added) await finishSync().catch(() => {}); }
    finally { setStep(""); busy.current = false; router.refresh(); }
  };

  const auto = useRef(update);
  useEffect(() => { auto.current = update; });
  const due = Boolean(channel && channel.read_to > 0), last = channel?.read_at ?? null, half = channel?.read_from !== 0;
  useEffect(() => {
    let live = true;
    void (async () => {
      await forAccount(scope);
      if (!live) return;
      const ready = Boolean(readKeys());
      setOn(ready);
      if (ready && due && (half || !last || Date.now() - Date.parse(last) > AGAIN)) void auto.current(true);
    })();
    return () => { live = false; };
    // Once for each visit
  }, [scope]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!channel) return (
    <div>
      <h2 className="font-semibold">My Telegram channel</h2>
      {choices.length ? (
        <><p className="mt-1 text-sm text-muted-foreground">Which channel is yours? Its listings are read into this page.</p>
          <div className="mt-3 flex flex-wrap gap-2">{choices.map((c) => <Button key={c.id} variant="outline" className="h-auto bg-card py-2 whitespace-normal" disabled={pending} onClick={() => run(() => setOwnChannel(c.id), () => { toast.success("This is now your channel"); })}>{c.title}</Button>)}</div></>
      ) : <><p className="mt-1 text-sm text-muted-foreground">Add your bot to your own public channel first.</p><Button asChild variant="outline" className="mt-3 bg-card"><Link href="/master/telegram"><Send />Telegram Sources</Link></Button></>}
    </div>
  );
  return (
    <div>
      <h2 className="font-semibold">My Telegram channel</h2>
      <p className="mt-1 text-sm break-words text-muted-foreground">{channel.title}{last && ` · updated ${formatDateTime(last)}`}</p>
      {on === false ? <Button asChild className="mt-3"><Link href="/telegram"><Send />Connect Telegram</Link></Button>
        : <Button className="mt-3" disabled={Boolean(step) || on === null} onClick={() => void update(false)}>{step ? <Loader2 className="animate-spin" /> : <RefreshCw />}{due ? "Update now" : "Get all my listings"}</Button>}
      {step && <p role="status" className="mt-3 text-sm text-muted-foreground">{step}</p>}
      {done && !step && <p role="status" className="mt-3 text-sm text-ok">{done}</p>}
      {error && <p role="alert" className="mt-3 rounded-lg bg-warn-soft px-4 py-3 text-sm text-warn">{error}</p>}
    </div>
  );
}

/** One private address that shows the channel's listings to agents, without an account. */
export function BoardLink({ url, active }: { url: string | null; active: boolean }) {
  const { pending, run } = useFormAction();
  return (
    <div>
      <h2 className="font-semibold">Link for agents</h2>
      <p className="mt-1 text-sm text-muted-foreground">Agents who open it see only your channel&apos;s listings. They cannot change anything, and they do not need an account.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {!url ? <Button disabled={pending} onClick={() => run(newBoardLink, () => { toast.success("Link ready"); })}><Link2 />Create link</Button> : <>
          {active && <><Button onClick={() => copyText(url, "Link copied")}><Link2 />Copy link</Button>
            <Button asChild variant="outline" className="bg-card"><a href={`https://wa.me/?text=${encodeURIComponent(`Hi, ni semua listing saya. Boleh check mana yang available, harga dan jenis: ${url}`)}`} target="_blank" rel="noopener noreferrer"><MessageCircle />WhatsApp</a></Button>
            <Button asChild variant="outline" className="bg-card"><a href={url} target="_blank" rel="noopener noreferrer"><ExternalLink />Open</a></Button></>}
          <Button variant="outline" className="bg-card" disabled={pending} onClick={() => run(() => setBoardLink(!active), () => { toast.success(active ? "Link closed" : "Link open"); })}>{active ? "Close link" : "Open link again"}</Button>
          <ConfirmDelete title="Make a new link?" description="The old link stops working. Agents who have it will need the new one." confirmLabel="Make new link" success="New link ready" action={newBoardLink} trigger={<Button variant="ghost"><RefreshCw />New link</Button>} />
        </>}
      </div>
      {url && !active && <p className="mt-3 text-sm text-warn">The link is closed. Agents cannot see your listings.</p>}
    </div>
  );
}
