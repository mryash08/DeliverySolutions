import { describe, expect, it } from "vitest";
import { isCompleteLine, itemSummaries, orderTotals, round2, runningFeet, toNumber } from "@/lib/utils/order-calc";

const S1 = "11111111-1111-4111-8111-111111111111";
const Z60 = "22222222-2222-4222-8222-222222222222";
const Z45 = "33333333-3333-4333-8333-333333333333";

describe("order calculations", () => {
  it("computes running feet as length × pieces", () => {
    expect(runningFeet({ lengthFeet: 15, pieces: 3 })).toBe(45);
    expect(runningFeet({ lengthFeet: "12.5", pieces: "3" })).toBe(37.5);
    expect(runningFeet({ lengthFeet: 0.1, pieces: 3 })).toBe(0.3);
  });

  it("treats blanks and junk as zero", () => {
    expect(toNumber("")).toBe(0);
    expect(toNumber(null)).toBe(0);
    expect(toNumber("abc")).toBe(0);
    expect(round2(0.1 + 0.2)).toBe(0.3);
    expect(round2(12.345)).toBe(12.35);
  });

  it("validates complete lines", () => {
    expect(isCompleteLine({ sectionId: S1, sizeId: Z60, lengthFeet: 15, pieces: 3 })).toBe(true);
    expect(isCompleteLine({ sectionId: S1, sizeId: Z60, lengthFeet: 0, pieces: 3 })).toBe(false);
    expect(isCompleteLine({ sectionId: S1, sizeId: Z60, lengthFeet: 101, pieces: 3 })).toBe(false);
    expect(isCompleteLine({ sectionId: S1, sizeId: Z60, lengthFeet: 12, pieces: 2.5 })).toBe(false);
    expect(isCompleteLine({ sectionId: "", sizeId: Z60, lengthFeet: 12, pieces: 2 })).toBe(false);
  });

  it("keeps same item + size lines separate but summarises them together", () => {
    const lines = [
      { sectionId: S1, sectionName: "2 Track Bottom", sizeId: Z60, sizeMm: 60, lengthFeet: 15, pieces: 3 },
      { sectionId: S1, sectionName: "2 Track Bottom", sizeId: Z60, sizeMm: 60, lengthFeet: 12, pieces: 7 },
      { sectionId: S1, sectionName: "2 Track Bottom", sizeId: Z45, sizeMm: 45, lengthFeet: 10, pieces: 5 },
    ];
    expect(orderTotals(lines)).toEqual({ pieces: 15, runningFeet: 179 });
    const summary = itemSummaries(lines);
    expect(summary).toHaveLength(2);
    expect(summary[0]).toMatchObject({ sizeMm: 60, lines: 2, pieces: 10, runningFeet: 129 });
    expect(summary[1]).toMatchObject({ sizeMm: 45, lines: 1, pieces: 5, runningFeet: 50 });
  });
});
