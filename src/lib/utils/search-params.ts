import type { OrderFilters } from "@/features/orders/queries";
import { ORDER_STATUS, type OrderStatus } from "@/lib/utils/status";

export type RawSearchParams = Record<string, string | string[] | undefined>;

export function param(sp: RawSearchParams, key: string): string | undefined {
  const v = sp[key];
  const s = Array.isArray(v) ? v[0] : v;
  return s && s.length <= 200 ? s : undefined;
}

const UUID = /^[0-9a-f-]{36}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Safely maps URL search params onto order list filters. */
export function orderFiltersFrom(sp: RawSearchParams): OrderFilters {
  const status = param(sp, "status");
  const id = (k: string) => {
    const v = param(sp, k);
    return v && UUID.test(v) ? v : undefined;
  };
  const date = (k: string) => {
    const v = param(sp, k);
    return v && DATE.test(v) ? v : undefined;
  };
  return {
    q: param(sp, "q"),
    status: status && status in ORDER_STATUS ? (status as OrderStatus) : undefined,
    from: date("from"),
    to: date("to"),
    supplierId: id("supplier"),
    colourPartyId: id("colourParty"),
    windowMakerId: id("windowMaker"),
    sectionId: id("item"),
    delayed: param(sp, "delayed") === "1",
  };
}

export const ORDER_STATUS_OPTIONS = (Object.keys(ORDER_STATUS) as OrderStatus[]).map((s) => ({
  value: s,
  label: ORDER_STATUS[s].label,
}));
