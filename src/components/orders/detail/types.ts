import type { AppRole } from "@/lib/permissions/roles";
import type { OrderDetail } from "@/features/orders/queries";

export type Viewer = { role: AppRole; companyId: string | null; userId: string };

export type DetailContext = {
  detail: OrderDetail;
  viewer: Viewer;
  isWindowMaker: boolean;
  isColourParty: boolean;
  isSupplier: boolean;
  isAdmin: boolean;
  /** Order accepts workflow actions (not draft, on hold, cancelled or completed). */
  workable: boolean;
};

export function buildContext(detail: OrderDetail, viewer: Viewer): DetailContext {
  const o = detail.order;
  return {
    detail,
    viewer,
    isWindowMaker: viewer.role === "WINDOW_MAKER" && viewer.companyId === o.window_maker_company_id,
    isColourParty: viewer.role === "COLOUR_PARTY" && viewer.companyId === o.colour_party_company_id,
    isSupplier: viewer.role === "SUPPLIER",
    isAdmin: viewer.role === "ADMIN",
    workable: !["DRAFT", "ON_HOLD", "CANCELLED", "COMPLETED"].includes(o.status),
  };
}
