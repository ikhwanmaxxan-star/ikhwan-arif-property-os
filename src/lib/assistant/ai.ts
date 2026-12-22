import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { CATEGORIES, TIMELINES } from "@/lib/constants";
import { messagesFor, MODEL, systemPrompt } from "./prompt.ts";
import type { Ask } from "./turn.ts";

const Output = z.object({
  reply: z.string(),
  facts: z.object({
    ownership: z.enum(["owner", "family", "agent", "buyer", "tenant", "unknown"]),
    name: z.string().nullable(), phone: z.string().nullable(), location: z.string().nullable(), property_type: z.enum(CATEGORIES).nullable(), expected_price: z.number().nullable(),
    timeline: z.enum(TIMELINES).nullable(), motivation: z.string().nullable(), wants_consultation: z.boolean().nullable(), preferred_time: z.string().nullable(),
  }),
  signals: z.object({ opt_out: z.boolean(), wants_human: z.boolean(), complaint: z.boolean(), cannot_answer: z.boolean() }),
});

export const aiReady = () => Boolean(process.env.ANTHROPIC_API_KEY);
// US$ per million tokens for MODEL, only used to show what a reply costs
const PRICE = { input: 4, write: 5, read: 0.2, output: 20 };

/** One call, one checked answer. Failures are logged without any of the conversation. */
export const askClaude: Ask = async (lines, facts, services, fix) => {
  try {
    const client = new Anthropic({ timeout: 40_000, maxRetries: 1 });
    const r = await client.beta.messages.parse({
      model: MODEL, max_tokens: 16000, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default",
      system: [{ type: "text", text: systemPrompt(services), cache_control: { type: "ephemeral" } }],
      messages: messagesFor(lines, facts, fix),
      output_config: { effort: "low", format: betaZodOutputFormat(Output) },
    });
    const u = r.usage, cost = (u.input_tokens * PRICE.input + (u.cache_creation_input_tokens ?? 0) * PRICE.write + (u.cache_read_input_tokens ?? 0) * PRICE.read + u.output_tokens * PRICE.output) / 1e6;
    if (r.stop_reason !== "end_turn" || !r.parsed_output) { console.error("[assistant] no usable answer:", r.stop_reason); return null; }
    const f = r.parsed_output.facts, price = f.expected_price;
    return { ...r.parsed_output, facts: { ...f, expected_price: price !== null && price > 0 && price < 1e10 ? Math.round(price) : null }, cost };
  } catch (e) {
    console.error("[assistant] AI call failed:", e instanceof Anthropic.APIError ? `${e.name} ${e.status ?? ""}` : e instanceof Error ? e.name : "unknown");
    return null;
  }
};
