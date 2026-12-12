import "server-only";
import { revalidatePath } from "next/cache";
import type { z } from "zod";
import { createClient, type ServerSupabase } from "@/lib/supabase/server";
import { fail, fromZod, type ActionResult } from "@/lib/utils/action";

/**
 * Validates input with Zod on the server, then runs the handler with a
 * user-scoped Supabase client. Authorisation is enforced again inside the
 * database functions and RLS, so a forged request cannot bypass it.
 */
export async function runAction<S extends z.ZodType, T>(
  schema: S,
  input: unknown,
  handler: (data: z.infer<S>, supabase: ServerSupabase) => Promise<ActionResult<T>>,
): Promise<ActionResult<T>> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) return fromZod(parsed.error);
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return fail("Your session has expired. Please sign in again.");
    return await handler(parsed.data, supabase);
  } catch (error) {
    console.error("Action failed", error);
    return fail("Something went wrong. Please try again.");
  }
}

/** Refreshes every dashboard after a workflow change. */
export function revalidateApp() {
  revalidatePath("/", "layout");
}
