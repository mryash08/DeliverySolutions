/**
 * Parses rows copied from Excel / Google Sheets (tab separated) or CSV into
 * order lines. Columns: Item Name | Size (mm) | Length (Feet) | Pieces (Nug).
 * Item names and sizes are matched against the catalogue; unknown values are
 * reported per row instead of being guessed.
 */
export type CatalogueSection = { id: string; name: string; code?: string | null; sizeIds: string[] };
export type CatalogueSize = { id: string; size_mm: number | string };

export type ParsedPasteRow = {
  row: number;
  raw: string[];
  sectionId: string | null;
  sizeId: string | null;
  lengthFeet: string;
  pieces: string;
  errors: string[];
};

function normalise(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function splitRows(text: string): string[][] {
  const lines = text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .filter((l) => l.trim() !== "");
  const delimiter = lines.some((l) => l.includes("\t")) ? "\t" : lines.some((l) => l.includes(";")) ? ";" : ",";
  return lines.map((line) => line.split(delimiter).map((cell) => cell.trim().replace(/^"|"$/g, "")));
}

export function parsePastedRows(text: string, sections: CatalogueSection[], sizes: CatalogueSize[]): ParsedPasteRow[] {
  const rows = splitRows(text);
  const byName = new Map(sections.map((s) => [normalise(s.name), s]));
  const byCode = new Map(sections.filter((s) => s.code).map((s) => [normalise(s.code!), s]));
  const sizeByMm = new Map(sizes.map((z) => [Number(z.size_mm), z]));

  const result: ParsedPasteRow[] = [];
  rows.forEach((cells, index) => {
    // Skip a header row such as "Item Name | Size (mm) | ..."
    if (index === 0 && cells.length >= 3 && isNaN(Number(cells[2])) && /item|section/i.test(cells[0] ?? "")) {
      return;
    }
    const [itemCell = "", sizeCell = "", lengthCell = "", piecesCell = ""] = cells;
    const errors: string[] = [];
    const section = byName.get(normalise(itemCell)) ?? byCode.get(normalise(itemCell)) ?? null;
    if (!section) errors.push(`Unknown item "${itemCell}"`);

    const mm = Number(sizeCell.replace(/mm/i, "").trim());
    const size = Number.isFinite(mm) ? (sizeByMm.get(mm) ?? null) : null;
    if (!size) errors.push(`Unknown size "${sizeCell}"`);
    if (section && size && !section.sizeIds.includes(size.id)) {
      errors.push(`${section.name} is not available in ${mm} mm`);
    }

    const length = lengthCell.replace(/ft|feet|'/gi, "").trim();
    const pieces = piecesCell.replace(/nug|pcs?/gi, "").trim();
    if (!(Number(length) > 0)) errors.push("Invalid length");
    if (!(Number.isInteger(Number(pieces)) && Number(pieces) > 0)) errors.push("Invalid pieces");

    result.push({
      row: index + 1,
      raw: cells,
      sectionId: section?.id ?? null,
      sizeId: size?.id ?? null,
      lengthFeet: length,
      pieces,
      errors,
    });
  });
  return result;
}
