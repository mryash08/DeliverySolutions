/**
 * Pure order-entry calculations (shared by the client UI and unit tests).
 * Running feet = length in feet × pieces (Nug).
 */
export type CalcLine = {
  sectionId: string;
  sectionName?: string;
  sizeId: string;
  sizeMm?: number | string;
  lengthFeet: number | string | null | undefined;
  pieces: number | string | null | undefined;
};

export function toNumber(value: number | string | null | undefined): number {
  if (value === null || value === undefined || value === "") return 0;
  const n = typeof value === "number" ? value : Number(String(value).trim());
  return Number.isFinite(n) ? n : 0;
}

/** Rounds to 2 decimals to avoid floating point artefacts (e.g. 12.5 × 3). */
export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function runningFeet(line: Pick<CalcLine, "lengthFeet" | "pieces">): number {
  return round2(toNumber(line.lengthFeet) * Math.trunc(toNumber(line.pieces)));
}

export function isCompleteLine(line: CalcLine): boolean {
  const length = toNumber(line.lengthFeet);
  const pieces = toNumber(line.pieces);
  return Boolean(
    line.sectionId && line.sizeId && length > 0 && length <= 100 && Number.isInteger(pieces) && pieces > 0,
  );
}

export function orderTotals(lines: CalcLine[]) {
  return lines.reduce(
    (acc, line) => {
      acc.pieces += Math.trunc(toNumber(line.pieces));
      acc.runningFeet = round2(acc.runningFeet + runningFeet(line));
      return acc;
    },
    { pieces: 0, runningFeet: 0 },
  );
}

export type ItemSummary = {
  key: string;
  sectionName: string;
  sizeMm: number | string;
  lines: number;
  pieces: number;
  runningFeet: number;
};

/** Item-wise summary grouped by item + size (lengths are aggregated). */
export function itemSummaries(lines: CalcLine[]): ItemSummary[] {
  const map = new Map<string, ItemSummary>();
  for (const line of lines) {
    if (!line.sectionId || !line.sizeId) continue;
    const key = `${line.sectionId}:${line.sizeId}`;
    const current = map.get(key) ?? {
      key,
      sectionName: line.sectionName ?? "",
      sizeMm: line.sizeMm ?? "",
      lines: 0,
      pieces: 0,
      runningFeet: 0,
    };
    current.lines += 1;
    current.pieces += Math.trunc(toNumber(line.pieces));
    current.runningFeet = round2(current.runningFeet + runningFeet(line));
    map.set(key, current);
  }
  return [...map.values()];
}
