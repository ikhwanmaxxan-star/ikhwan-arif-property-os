// One answer: ask the AI, check it against the fixed rules, correct it once, otherwise call Ikhwan in. Pure; used by live chats, Practice and the tests alike.
import type { Line } from "./prompt.ts";
import { mergeFacts, nextStep, replyProblems, scoreOf, type Facts, type Score, type Signals, type Step } from "./rules.ts";

export type Turn = { reply: string; facts: Facts; signals: Signals; cost?: number };
/** Null means no usable answer. */
export type Ask = (lines: Line[], facts: Facts, services: string, fix?: string[]) => Promise<Turn | null>;
export type Answer = { reply: string | null; facts: Facts; score: Score | null; step: Step; problems: string[]; cost: number };

export async function answer(ask: Ask, lines: Line[], known: Facts, services: string): Promise<Answer> {
  const said = lines.filter((l) => l.author === "Client").map((l) => l.body), first = !lines.some((l) => l.author !== "Client");
  let facts = known, problems: string[] = [], cost = 0;
  for (let attempt = 0; attempt < 2; attempt++) {
    const turn = await ask(lines, known, services, problems.length ? problems : undefined);
    if (!turn) continue;
    cost += turn.cost ?? 0;
    facts = mergeFacts(known, turn.facts);
    const step = nextStep(known, facts, turn.signals), score = scoreOf(facts);
    if (step.optOut) return { reply: null, facts, score, step, problems: [], cost };
    problems = replyProblems(turn.reply, said, first);
    if (!problems.length) return { reply: turn.reply.trim(), facts, score, step, problems, cost };
  }
  return { reply: null, facts, score: scoreOf(facts), step: { stop: true, optOut: false, alerts: ["Could not write a reply"] }, problems, cost };
}
