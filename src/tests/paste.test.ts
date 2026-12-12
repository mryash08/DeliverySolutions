import { describe, expect, it } from "vitest";
import { parsePastedRows, splitRows } from "@/lib/utils/paste";

const sections = [
  { id: "s1", name: "2 Track Bottom", code: "DEMO-01", sizeIds: ["z60", "z45"] },
  { id: "s2", name: "Outer Frame", code: "DEMO-03", sizeIds: ["z60"] },
];
const sizes = [
  { id: "z45", size_mm: 45 },
  { id: "z60", size_mm: "60" },
];

describe("Excel paste parsing", () => {
  it("splits tab, semicolon and comma separated text", () => {
    expect(splitRows("a\tb\r\nc\td")).toEqual([
      ["a", "b"],
      ["c", "d"],
    ]);
    expect(splitRows("a;b\nc;d")).toEqual([
      ["a", "b"],
      ["c", "d"],
    ]);
    expect(splitRows('"a",b')).toEqual([["a", "b"]]);
  });

  it("maps names, codes and sizes to catalogue ids", () => {
    const rows = parsePastedRows("2 track bottom\t60\t15\t3\nDEMO-03\t60 mm\t12 ft\t7 nug", sections, sizes);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ sectionId: "s1", sizeId: "z60", lengthFeet: "15", pieces: "3", errors: [] });
    expect(rows[1]).toMatchObject({ sectionId: "s2", sizeId: "z60", lengthFeet: "12", pieces: "7", errors: [] });
  });

  it("skips a header row", () => {
    const rows = parsePastedRows("Item Name\tSize (mm)\tLength\tPieces\n2 Track Bottom\t45\t10\t5", sections, sizes);
    expect(rows).toHaveLength(1);
    expect(rows[0].row).toBe(2);
  });

  it("reports unknown items, unavailable sizes and bad numbers instead of guessing", () => {
    const rows = parsePastedRows(
      "Mystery\t60\t10\t5\nOuter Frame\t45\t10\t5\n2 Track Bottom\t60\t-1\t2.5",
      sections,
      sizes,
    );
    expect(rows[0].errors.join()).toMatch(/Unknown item/);
    expect(rows[1].errors.join()).toMatch(/not available in 45 mm/);
    expect(rows[2].errors).toEqual(expect.arrayContaining(["Invalid length", "Invalid pieces"]));
  });
});
