"use server";

import { z } from "zod";
import { fromDb, ok, type ActionResult } from "@/lib/utils/action";
import { revalidateApp, runAction } from "@/lib/utils/server-action";
import { uuid, reasonSchema } from "@/lib/validations/common";
import { saveDraftSchema, shortCloseSchema, submitOrderSchema } from "@/lib/validations/orders";
import type { ServerSupabase } from "@/lib/supabase/server";
import type { Json } from "@/types/database";

async function persistDraft(
  supabase: ServerSupabase,
  data: z.infer<typeof saveDraftSchema>,
): Promise<ActionResult<{ orderId: string }>> {
  const { data: orderId, error } = await supabase.rpc("save_order_draft", {
    // null creates a new draft (the SQL parameter is nullable)
    p_order_id: data.orderId as string,
    p_header: data.header as Json,
    p_items: data.items as unknown as Json,
    p_idempotency_key: data.orderId ? undefined : data.idempotencyKey,
  });
  if (error || !orderId) return fromDb(error);
  return ok({ orderId });
}

/** Saves (or auto-saves) a draft. Bill lines are replaced as a whole. */
export async function saveDraftAction(input: unknown) {
  return runAction(saveDraftSchema, input, async (data, supabase) => {
    const result = await persistDraft(supabase, data);
    if (result.ok) revalidateApp();
    return result;
  });
}

/** Saves the latest lines and submits the order in one step. */
export async function submitOrderAction(input: unknown) {
  return runAction(submitOrderSchema, input, async (data, supabase) => {
    const saved = await persistDraft(supabase, data);
    if (!saved.ok) return saved;
    const { error } = await supabase.rpc("submit_order", { p_order_id: saved.data.orderId });
    if (error) return fromDb(error);
    revalidateApp();
    return ok({ orderId: saved.data.orderId }, "Order submitted.");
  });
}

export async function deleteDraftAction(orderId: string) {
  return runAction(uuid, orderId, async (id, supabase) => {
    const { data: files } = await supabase.from("attachments").select("storage_path").eq("order_id", id);
    const { error } = await supabase.rpc("delete_draft_order", { p_order_id: id });
    if (error) return fromDb(error);
    if (files?.length) {
      const { createAdminClient, hasAdminKey, STORAGE_BUCKET } = await import("@/lib/supabase/admin");
      if (hasAdminKey()) {
        await createAdminClient()
          .storage.from(STORAGE_BUCKET)
          .remove(files.map((f) => f.storage_path));
      }
    }
    revalidateApp();
    return ok(null, "Draft deleted.");
  });
}

export async function cancelOrderAction(input: unknown) {
  return runAction(reasonSchema, input, async ({ id, reason }, supabase) => {
    const { error } = await supabase.rpc("cancel_order", { p_order_id: id, p_reason: reason });
    if (error) return fromDb(error);
    revalidateApp();
    return ok(null, "Order cancelled.");
  });
}

export async function holdOrderAction(input: unknown) {
  return runAction(reasonSchema, input, async ({ id, reason }, supabase) => {
    const { error } = await supabase.rpc("hold_order", { p_order_id: id, p_reason: reason });
    if (error) return fromDb(error);
    revalidateApp();
    return ok(null, "Order put on hold.");
  });
}

const remarksSchema = z.object({ id: uuid, remarks: z.string().trim().max(500).optional() });

export async function resumeOrderAction(input: unknown) {
  return runAction(remarksSchema, input, async ({ id, remarks }, supabase) => {
    const { error } = await supabase.rpc("resume_order", { p_order_id: id, p_remarks: remarks || undefined });
    if (error) return fromDb(error);
    revalidateApp();
    return ok(null, "Order resumed.");
  });
}

export async function completeOrderAction(input: unknown) {
  return runAction(remarksSchema, input, async ({ id, remarks }, supabase) => {
    const { error } = await supabase.rpc("complete_order", { p_order_id: id, p_remarks: remarks || undefined });
    if (error) return fromDb(error);
    revalidateApp();
    return ok(null, "Order marked completed.");
  });
}

export async function shortCloseItemAction(input: unknown) {
  return runAction(shortCloseSchema, input, async (v, supabase) => {
    const { error } = await supabase.rpc("short_close_item", {
      p_order_item_id: v.orderItemId,
      p_pieces: v.pieces,
      p_remarks: v.remarks,
    });
    if (error) return fromDb(error);
    revalidateApp();
    return ok(null, "Quantity short closed.");
  });
}
