"use server";

import { z } from "zod";
import { fromDb, ok } from "@/lib/utils/action";
import { revalidateApp, runAction } from "@/lib/utils/server-action";
import { reasonSchema } from "@/lib/validations/common";
import {
  allocateSchema,
  rateSchema,
  readySchema,
  respondManySchema,
  respondSchema,
} from "@/lib/validations/allocations";
import type { Json } from "@/types/database";

/** Window maker assigns quantities of bill lines to one or more suppliers (or own stock). */
export async function allocateAction(input: unknown) {
  return runAction(allocateSchema, input, async (v, supabase) => {
    const { data, error } = await supabase.rpc("allocate_order_items", {
      p_order_id: v.orderId,
      p_allocations: v.allocations as unknown as Json,
      p_idempotency_key: v.idempotencyKey,
    });
    if (error) return fromDb(error);
    revalidateApp();
    return ok({ count: data ?? 0 }, data ? `${data} allocation(s) sent.` : "Already submitted.");
  });
}

export async function cancelAllocationAction(input: unknown) {
  return runAction(reasonSchema, input, async ({ id, reason }, supabase) => {
    const { error } = await supabase.rpc("cancel_allocation", { p_allocation_id: id, p_reason: reason });
    if (error) return fromDb(error);
    revalidateApp();
    return ok(null, "Allocation withdrawn.");
  });
}

/** Supplier accepts, partially accepts or rejects one allocation. */
export async function respondAllocationAction(input: unknown) {
  return runAction(respondSchema, input, async (v, supabase) => {
    const { error } = await supabase.rpc("respond_to_allocation", {
      p_allocation_id: v.allocation_id,
      p_decision: v.decision,
      p_confirmed_pieces: v.confirmed_pieces,
      p_remarks: v.remarks,
      p_rate: v.rate,
      p_rate_unit: v.rate_unit,
    });
    if (error) return fromDb(error);
    revalidateApp();
    return ok(null, v.decision === "REJECT" ? "Allocation rejected." : "Allocation confirmed.");
  });
}

/** Supplier answers several allocations of one order at once (all-or-nothing). */
export async function respondAllocationsAction(input: unknown) {
  return runAction(respondManySchema, input, async (v, supabase) => {
    const { data, error } = await supabase.rpc("respond_to_allocations", {
      p_responses: v.responses as unknown as Json,
    });
    if (error) return fromDb(error);
    revalidateApp();
    return ok({ count: data ?? 0 }, `${data} response(s) submitted.`);
  });
}

export async function markReadyAction(input: unknown) {
  return runAction(readySchema, input, async (v, supabase) => {
    const { error } = await supabase.rpc("mark_allocation_ready", {
      p_allocation_id: v.allocationId,
      p_ready_pieces: v.readyPieces,
      p_remarks: v.remarks,
    });
    if (error) return fromDb(error);
    revalidateApp();
    return ok(null, "Material marked ready for pickup.");
  });
}

export async function updateRateAction(input: unknown) {
  return runAction(rateSchema, input, async (v, supabase) => {
    const { error } = await supabase.rpc("update_allocation_rate", {
      p_allocation_id: v.allocationId,
      p_rate: v.rate as number,
      p_rate_unit: v.rateUnit as string,
      p_notes: v.notes,
    });
    if (error) return fromDb(error);
    revalidateApp();
    return ok(null, "Rate saved.");
  });
}

export type RespondInput = z.input<typeof respondSchema>;
