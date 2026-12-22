"use client";

import { useState } from "react";
import { Loader2, Play, RotateCcw, Send } from "lucide-react";
import { Bubble, FactsList } from "@/components/assistant/facts";
import { useFormAction } from "@/components/shared/form";
import { Panel, StatusBadge } from "@/components/shared/display";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { practiseReply, runScenario, type Practised, type Tested } from "@/lib/actions/assistant";
import type { Line } from "@/lib/assistant/prompt";
import { EMPTY_FACTS } from "@/lib/assistant/rules";

const dollars = (n: number) => `US$${n.toFixed(3)}`;

export function PracticeChat() {
  const { pending, run } = useFormAction();
  const [lines, setLines] = useState<Line[]>([]), [last, setLast] = useState<Practised | null>(null), [cost, setCost] = useState(0), [text, setText] = useState("");
  const send = () => {
    const body = text.trim();
    if (!body || pending || last?.stopped) return;
    const next: Line[] = [...lines, { author: "Client", body }];
    setLines(next); setText("");
    run(() => practiseReply(next, last?.facts ?? EMPTY_FACTS), (r) => { setLast(r); setCost((c) => c + r.cost); if (r.reply) setLines([...next, { author: "AI", body: r.reply }]); });
  };
  const replies = lines.filter((l) => l.author === "AI").length;
  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <Panel title="Chat as a pretend owner" className="lg:col-span-2" action={lines.length > 0 && <Button size="sm" variant="ghost" disabled={pending} onClick={() => { setLines([]); setLast(null); setCost(0); }}><RotateCcw />Start again</Button>}>
        {lines.length === 0 && <p className="mb-4 text-sm text-muted-foreground">Write as an owner who tapped your ad. Nothing here reaches WhatsApp or your leads.</p>}
        <ul className="mb-4 space-y-3" aria-live="polite">
          {lines.map((l, i) => <Bubble key={i} side={l.author === "Client" ? "client" : "us"}>{l.body}</Bubble>)}
          {pending && <li className="flex items-center justify-end gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />Writing</li>}
        </ul>
        {last && last.alerts.length > 0 && <p className="mb-3 rounded-lg bg-warn-soft px-3 py-2 text-sm text-warn">You would be alerted: {last.alerts.join(", ")}</p>}
        {last?.stopped ? <p className="text-sm font-medium">{last.optOut ? "The client opted out, so no reply is sent." : "The assistant stops here and waits for you."}</p> : (
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); send(); }}>
            <Input aria-label="Your message" value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} autoComplete="off" className="bg-card" />
            <Button type="submit" disabled={pending}><Send />Send</Button>
          </form>
        )}
      </Panel>
      <div data-testid="practice-score"><Panel title="What it understood">
        <FactsList facts={last?.facts ?? EMPTY_FACTS} score={last?.score ?? null} />
        {replies > 0 && <p className="mt-4 border-t pt-3 text-[13px] text-muted-foreground">AI cost: {dollars(cost)}, about {dollars(cost / replies)} a reply</p>}
      </Panel></div>
    </div>
  );
}

export function TestSuite({ names, passed, ready }: { names: string[]; passed: number[]; ready: boolean }) {
  const [results, setResults] = useState<Record<number, Tested | string>>({}), [running, setRunning] = useState<number | null>(null);
  const start = async (only?: number) => {
    const list = only === undefined ? names.map((_, i) => i) : [only];
    if (only === undefined) setResults({});
    for (const i of list) {
      setRunning(i);
      let r: Tested | string;
      try { const x = await runScenario(i); r = x.ok ? x.data : x.error; } catch { r = "Could not reach the server. Try this one again."; }
      setResults((old) => ({ ...old, [i]: r }));
      if (typeof r === "string") break;
    }
    setRunning(null);
  };
  const isOk = (i: number) => { const r = results[i]; return r === undefined ? passed.includes(i) : typeof r === "object" && r.passed; };
  const count = names.filter((_, i) => isOk(i)).length, cost = Object.values(results).reduce((n, r) => n + (typeof r === "object" ? r.cost : 0), 0);
  return (
    <Panel title="Test conversations" action={<Button size="sm" disabled={!ready || running !== null} onClick={() => start()}>{running !== null ? <Loader2 className="animate-spin" /> : <Play />}Run all tests</Button>}>
      <p className="text-sm">The assistant plays {names.length} different clients. All must pass before Live.</p>
      <p className="mt-1 text-sm font-medium" aria-live="polite">{running !== null ? `Running ${running + 1} of ${names.length}` : `${count} of ${names.length} passed`}{cost > 0 && <span className="font-normal text-muted-foreground"> · AI cost {dollars(cost)}</span>}</p>
      <ul className="mt-4 divide-y border-t">
        {names.map((name, i) => {
          const r = results[i];
          return (
            <li key={name} className="py-2.5 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="min-w-0">{name}</span>
                {running === i ? <Loader2 className="size-4 animate-spin" /> : isOk(i) ? <StatusBadge value="Passed" className="bg-ok-soft text-ok" /> : r === undefined ? <StatusBadge value="Not run" />
                  : <span className="flex items-center gap-2"><StatusBadge value="Failed" className="bg-bad-soft text-bad" /><Button size="sm" variant="ghost" disabled={running !== null} onClick={() => start(i)}>Try again</Button></span>}
              </div>
              {typeof r === "string" ? <p className="mt-1 text-[13px] text-bad">{r}</p> : r && (
                <details className="mt-1" open={!r.passed}><summary className="cursor-pointer text-[13px] text-muted-foreground">{r.passed ? "Read the conversation" : r.problems.join(" · ")}</summary>
                  <ul className="mt-3 space-y-2">{r.lines.map((l, k) => <Bubble key={k} side={l.author === "Client" ? "client" : "us"}>{l.body}</Bubble>)}</ul>
                </details>
              )}
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
