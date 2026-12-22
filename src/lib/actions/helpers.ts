import "server-only";
import type { z } from "zod";
import type { Result } from "@/lib/types";
import { fieldErrors } from "@/lib/validation";

export const fail = (error: string, fields?: Record<string, string>): { ok: false; error: string; fieldErrors?: Record<string, string> } =>
  ({ ok: false, error, ...(fields ? { fieldErrors: fields } : {}) });

export const invalid = (e: z.ZodError) => fail("Please check the highlighted fields.", fieldErrors(e));

/** Turns database errors into messages a person can act on; logs the detail server-side. */
export function dbFail(context: string, e: { code?: string; message: string }): Extract<Result, { ok: false }> {
  console.error(`[${context}]`, e.code, e.message);
  if (e.code === "23505") return fail("This record already exists.");
  if (e.code === "23514" || e.code === "22P02" || e.code === "22003") return fail("Some values are not allowed. Please check the form.");
  if (e.code === "23503") return fail("A linked record no longer exists. Refresh and try again.");
  if (e.code === "PGRST116") return fail("This record no longer exists.");
  return fail("Something went wrong while saving. Please try again.");
}
