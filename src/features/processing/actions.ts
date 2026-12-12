"use server";

import { fail, fromDb, ok } from "@/lib/utils/action";
import { revalidateApp, runAction } from "@/lib/utils/server-action";
import {
  confirmDeliverySchema,
  dispatchSchema,
  processingInfoSchema,
  processingOutputSchema,
  readyForDeliverySchema,
  reworkSchema,
} from "@/lib/validations/processing";
import type { Json } from "@/types/database";

export async function startProcessingAction(input: unknown) {
  return runAction(processingInfoSchema, input, async (v, supabase) => {
    const { error } = await supabase.rpc("start_processing", {
      p_order_id: v.orderId,
      p_processing_type: v.processingType,
      p_colour_name: v.colourName ?? "",
      p_colour_code: v.colourCode,
      p_details: v.details,
      p_remarks: v.remarks,
    });
    if (error) return fromDb(error);
    revalidateApp();
    return ok(null, "Processing started.");
  });
}

export async function updateProcessingInfoAction(input: unknown) {
  return runAction(processingInfoSchema, input, async (v, supabase) => {
    const { error } = await supabase.rpc("update_processing_info", {
      p_order_id: v.orderId,
      p_processing_type: v.processingType,
      p_colour_name: v.colourName ?? "",
      p_colour_code: v.colourCode ?? "",
      p_details: v.details ?? "",
    });
    if (error) return fromDb(error);
    revalidateApp();
    return ok(null, "Processing details saved.");
  });
}

export async function recordProcessingOutputAction(input: unknown) {
  return runAction(processingOutputSchema, input, async (v, supabase) => {
    const items = v.items.filter((i) => i.completed > 0 || i.rejected > 0);
    if (!items.length) return fail("Enter at least one completed or rejected quantity.");
    const { data, error } = await supabase.rpc("record_processing_output", {
      p_order_id: v.orderId,
      p_items: items as unknown as Json,
      p_remarks: v.remarks,
      p_idempotency_key: v.idempotencyKey,
    });
    if (error) return fromDb(error);
    revalidateApp();
    return ok({ status: data }, data === "COMPLETED" ? "Processing completed." : "Processing output recorded.");
  });
}

export async function markReworkAction(input: unknown) {
  return runAction(reworkSchema, input, async (v, supabase) => {
    const { error } = await supabase.rpc("mark_rework", {
      p_order_item_id: v.orderItemId,
      p_pieces: v.pieces,
      p_remarks: v.remarks,
    });
    if (error) return fromDb(error);
    revalidateApp();
    return ok(null, "Pieces sent for rework.");
  });
}

export async function markReadyForDeliveryAction(input: unknown) {
  return runAction(readyForDeliverySchema, input, async (v, supabase) => {
    const items = v.items.filter((i) => i.pieces > 0);
    if (!items.length) return fail("Enter at least one quantity.");
    const { error } = await supabase.rpc("mark_ready_for_delivery", {
      p_order_id: v.orderId,
      p_items: items as unknown as Json,
      p_remarks: v.remarks,
      p_idempotency_key: v.idempotencyKey,
    });
    if (error) return fromDb(error);
    revalidateApp();
    return ok(null, "Marked ready for delivery.");
  });
}

export async function createDispatchAction(input: unknown) {
  return runAction(dispatchSchema, input, async (v, supabase) => {
    const { orderId, idempotencyKey, items, ...rest } = v;
    const lines = items.filter((i) => i.pieces > 0);
    if (!lines.length) return fail("Enter at least one quantity to dispatch.");
    const { data, error } = await supabase.rpc("create_dispatch", {
      p_order_id: orderId,
      p_payload: { ...rest, items: lines } as unknown as Json,
      p_idempotency_key: idempotencyKey,
    });
    if (error || !data) return fromDb(error);
    revalidateApp();
    return ok({ deliveryId: data }, "Dispatch created.");
  });
}

export async function confirmDeliveryAction(input: unknown) {
  return runAction(confirmDeliverySchema, input, async (v, supabase) => {
    const { data, error } = await supabase.rpc("confirm_delivery", {
      p_delivery_id: v.deliveryId,
      p_otp: v.otp || undefined,
      p_receiver_name: v.receiverName,
      p_remarks: v.remarks,
    });
    if (error) return fromDb(error);
    const result = data as { ok: boolean; error?: string } | null;
    if (!result?.ok) return fail(result?.error ?? "Delivery could not be confirmed.");
    revalidateApp();
    return ok(null, "Delivery confirmed.");
  });
}
