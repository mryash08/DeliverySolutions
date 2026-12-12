"use server";

import { z } from "zod";
import { fail, fromDb, ok } from "@/lib/utils/action";
import { revalidateApp, runAction } from "@/lib/utils/server-action";
import { reasonSchema, uuid } from "@/lib/validations/common";
import { assignPickupSchema, confirmPickupSchema, createPickupSchema, receiptSchema } from "@/lib/validations/pickups";
import type { Json } from "@/types/database";

export async function createPickupAction(input: unknown) {
  return runAction(createPickupSchema, input, async (v, supabase) => {
    const { orderId, idempotencyKey, ...payload } = v;
    const { data, error } = await supabase.rpc("create_pickup_batch", {
      p_order_id: orderId,
      p_payload: payload as unknown as Json,
      p_idempotency_key: idempotencyKey,
    });
    if (error || !data) return fromDb(error);
    revalidateApp();
    return ok({ batchId: data }, "Pickup scheduled.");
  });
}

export async function assignPickupAction(input: unknown) {
  return runAction(assignPickupSchema, input, async (v, supabase) => {
    const { error } = await supabase.rpc("assign_pickup_batch", {
      p_batch_id: v.batchId,
      p_person_name: v.personName,
      p_person_phone: v.personPhone ?? "",
      p_vehicle_number: v.vehicleNumber ?? "",
      p_scheduled_at: v.scheduledAt as string,
    });
    if (error) return fromDb(error);
    revalidateApp();
    return ok(null, "Pickup assigned.");
  });
}

/** Confirms the actual picked-up quantity (OTP checked in the database). */
export async function confirmPickupAction(input: unknown) {
  return runAction(confirmPickupSchema, input, async (v, supabase) => {
    const { data, error } = await supabase.rpc("confirm_pickup", {
      p_batch_id: v.batchId,
      p_items: v.items as unknown as Json,
      p_otp: v.otp || undefined,
      p_remarks: v.remarks,
    });
    if (error) return fromDb(error);
    const result = data as { ok: boolean; error?: string } | null;
    if (!result?.ok) return fail(result?.error ?? "Pickup could not be confirmed.");
    revalidateApp();
    return ok(null, "Pickup confirmed.");
  });
}

export async function confirmReceiptAction(input: unknown) {
  return runAction(receiptSchema, input, async (v, supabase) => {
    const { error } = await supabase.rpc("confirm_pickup_receipt", {
      p_batch_id: v.batchId,
      p_items: v.items as unknown as Json,
      p_remarks: v.remarks,
    });
    if (error) return fromDb(error);
    revalidateApp();
    return ok(null, "Material receipt recorded.");
  });
}

export async function cancelPickupAction(input: unknown) {
  return runAction(reasonSchema, input, async ({ id, reason }, supabase) => {
    const { error } = await supabase.rpc("cancel_pickup_batch", { p_batch_id: id, p_reason: reason });
    if (error) return fromDb(error);
    revalidateApp();
    return ok(null, "Pickup cancelled.");
  });
}

const regenerateSchema = z.object({ purpose: z.enum(["PICKUP", "DELIVERY"]), entityId: uuid });

export async function regenerateCodeAction(input: unknown) {
  return runAction(regenerateSchema, input, async (v, supabase) => {
    const { error } = await supabase.rpc("regenerate_verification_code", {
      p_purpose: v.purpose,
      p_entity_id: v.entityId,
    });
    if (error) return fromDb(error);
    revalidateApp();
    return ok(null, "A new code has been generated.");
  });
}
