"use server";

import { z } from "zod";
import { fromDb, ok } from "@/lib/utils/action";
import { revalidateApp, runAction } from "@/lib/utils/server-action";
import { uuid } from "@/lib/validations/common";

const schema = z.object({ ids: z.array(uuid).max(500).optional() });

/** Marks the given notifications (or all when ids is omitted) as read. */
export async function markNotificationsReadAction(input: unknown) {
  return runAction(schema, input, async ({ ids }, supabase) => {
    const { data, error } = await supabase.rpc("mark_notifications_read", { p_ids: ids });
    if (error) return fromDb(error);
    revalidateApp();
    return ok({ count: data ?? 0 });
  });
}
