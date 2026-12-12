import type { PostgrestError } from "@supabase/supabase-js";
import type { ZodError } from "zod";

export type ActionResult<T = undefined> =
  | { ok: true; data: T; message?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> };

export function ok<T>(data: T, message?: string): ActionResult<T> {
  return { ok: true, data, message };
}

export function fail(error: string, fieldErrors?: Record<string, string[]>): ActionResult<never> {
  return { ok: false, error, fieldErrors };
}

export function fromZod(error: ZodError): ActionResult<never> {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_";
    (fieldErrors[key] ??= []).push(issue.message);
  }
  const first = error.issues[0];
  const where = first?.path?.length ? ` (${first.path.join(".")})` : "";
  return fail(`${first?.message ?? "Invalid input"}${where}`, fieldErrors);
}

/**
 * Converts a database error into a user-facing message. Business rule
 * violations raised by our SQL functions carry readable messages; anything
 * else is reported generically so internals are not leaked.
 */
export function dbErrorMessage(error: PostgrestError | { message?: string; code?: string } | null | undefined): string {
  if (!error) return "Something went wrong.";
  const code = error.code ?? "";
  if (code === "P0001" || code === "P0002" || code === "42501") {
    return error.message ?? "Not allowed.";
  }
  if (code === "23505") return "This record already exists.";
  if (code === "23503") return "This record is linked to other data and cannot be changed.";
  if (code === "23514") return "The quantities entered break a business rule.";
  if (code === "22P02") return "Some values are not in a valid format.";
  if (code === "PGRST202") return "This action is not available. Run the latest database migrations.";
  console.error("Database error", error);
  return "Something went wrong. Please try again.";
}

export function fromDb(error: PostgrestError | { message?: string; code?: string } | null): ActionResult<never> {
  return fail(dbErrorMessage(error));
}
