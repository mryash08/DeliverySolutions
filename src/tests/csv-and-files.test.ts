import { describe, expect, it } from "vitest";
import { toCsv } from "@/lib/utils/csv";
import { matchesSignature, safeFileName } from "@/features/attachments/file-signature";

describe("CSV export", () => {
  it("escapes quotes, commas and newlines and adds a BOM", () => {
    const csv = toCsv(
      [{ a: 'He said "hi"', b: "x,y", c: "line1\nline2" }],
      [
        { header: "A", value: (r) => r.a },
        { header: "B", value: (r) => r.b },
        { header: "C", value: (r) => r.c },
      ],
    );
    expect(csv.startsWith("﻿")).toBe(true);
    expect(csv).toContain('"He said ""hi"""');
    expect(csv).toContain('"x,y"');
    expect(csv).toContain('"line1\nline2"');
  });

  it("neutralises spreadsheet formulas but keeps negative numbers", () => {
    const csv = toCsv(
      [{ v: "=HYPERLINK(1)", n: -5 }],
      [
        { header: "V", value: (r) => r.v },
        { header: "N", value: (r) => r.n },
      ],
    );
    expect(csv).toContain("'=HYPERLINK(1)");
    expect(csv).toMatch(/,-5$/);
  });
});

describe("upload validation", () => {
  it("checks magic bytes against the declared type", () => {
    expect(matchesSignature(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), "image/jpeg")).toBe(true);
    expect(matchesSignature(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), "image/png")).toBe(true);
    expect(matchesSignature(new TextEncoder().encode("%PDF-1.7"), "application/pdf")).toBe(true);
    expect(matchesSignature(new TextEncoder().encode("<html>"), "image/png")).toBe(false);
    expect(matchesSignature(new Uint8Array([0xff, 0xd8, 0xff]), "image/svg+xml")).toBe(false);
  });

  it("produces safe storage file names", () => {
    expect(safeFileName("../../etc/passwd")).not.toContain("/");
    expect(safeFileName("My bill (1).jpg")).toBe("My_bill_1.jpg");
    expect(safeFileName("???")).toBe("file");
  });
});
