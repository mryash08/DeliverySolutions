import { describe, expect, it } from "vitest";
import { allocateSchema, respondSchema } from "@/lib/validations/allocations";
import { orderLineSchema, submitOrderSchema } from "@/lib/validations/orders";
import { confirmPickupSchema, createPickupSchema } from "@/lib/validations/pickups";
import { processingOutputSchema } from "@/lib/validations/processing";

const id = "4f6b1f7e-8a2c-4c1d-9e3f-0a1b2c3d4e5f";

describe("order validation", () => {
  it("accepts a valid line and coerces numbers", () => {
    const line = orderLineSchema.parse({ section_id: id, size_id: id, length_feet: "15.25", pieces: "3" });
    expect(line).toMatchObject({ length_feet: 15.25, pieces: 3 });
  });

  it("rejects fractional pieces, zero length and >2 decimals", () => {
    expect(orderLineSchema.safeParse({ section_id: id, size_id: id, length_feet: 10, pieces: 2.5 }).success).toBe(
      false,
    );
    expect(orderLineSchema.safeParse({ section_id: id, size_id: id, length_feet: 0, pieces: 2 }).success).toBe(false);
    expect(orderLineSchema.safeParse({ section_id: id, size_id: id, length_feet: 10.123, pieces: 2 }).success).toBe(
      false,
    );
  });

  it("requires a colour party and at least one line to submit", () => {
    const base = { orderId: null, header: {}, items: [{ section_id: id, size_id: id, length_feet: 10, pieces: 1 }] };
    expect(submitOrderSchema.safeParse(base).success).toBe(false);
    expect(submitOrderSchema.safeParse({ ...base, header: { colour_party_company_id: id } }).success).toBe(true);
    expect(submitOrderSchema.safeParse({ ...base, header: { colour_party_company_id: id }, items: [] }).success).toBe(
      false,
    );
  });
});

describe("workflow validation", () => {
  it("requires a supplier unless material is own stock", () => {
    const entry = { order_item_id: id, pieces: 5 };
    expect(allocateSchema.safeParse({ orderId: id, allocations: [entry] }).success).toBe(false);
    expect(allocateSchema.safeParse({ orderId: id, allocations: [{ ...entry, source: "OWN_STOCK" }] }).success).toBe(
      true,
    );
    expect(
      allocateSchema.safeParse({ orderId: id, allocations: [{ ...entry, supplier_company_id: id }] }).success,
    ).toBe(true);
  });

  it("requires a reason to reject and a quantity for partial acceptance", () => {
    expect(respondSchema.safeParse({ allocation_id: id, decision: "REJECT" }).success).toBe(false);
    expect(respondSchema.safeParse({ allocation_id: id, decision: "REJECT", remarks: "No stock" }).success).toBe(true);
    expect(respondSchema.safeParse({ allocation_id: id, decision: "PARTIAL" }).success).toBe(false);
    expect(respondSchema.safeParse({ allocation_id: id, decision: "PARTIAL", confirmed_pieces: 3 }).success).toBe(true);
  });

  it("validates pickups", () => {
    const item = { allocation_id: id, expected_pieces: 4 };
    expect(
      createPickupSchema.safeParse({ orderId: id, source_type: "SUPPLIER_WAREHOUSE", items: [item] }).success,
    ).toBe(false);
    expect(
      createPickupSchema.safeParse({ orderId: id, source_type: "WINDOW_MAKER_WORKSHOP", items: [item] }).success,
    ).toBe(true);
    expect(confirmPickupSchema.safeParse({ batchId: id, items: [{ item_id: id, picked_pieces: -1 }] }).success).toBe(
      false,
    );
  });

  it("rejects negative processing output", () => {
    expect(
      processingOutputSchema.safeParse({ orderId: id, items: [{ order_item_id: id, completed: -1, rejected: 0 }] })
        .success,
    ).toBe(false);
  });
});
