import { AlertTriangle, Boxes, CheckCircle2, Factory, PackageCheck, Truck, Users } from "lucide-react";
import { getCompanies, type OrderDetail } from "@/features/orders/queries";
import { PageHeader } from "@/components/shared/page-header";
import { OrderStatusBadge } from "@/components/shared/status-badges";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatDate, formatDateTime, formatNumber } from "@/lib/utils/format";
import { PROCESSING_TYPE_LABEL } from "@/lib/utils/status";
import { AllocationPanel } from "./allocation-panel";
import { DeliveryPanel } from "./delivery-panel";
import { FilesPanel } from "./files-panel";
import { HistoryFeed } from "./history-feed";
import { LinesTable } from "./lines-table";
import { OrderActions } from "./order-actions";
import { PickupsPanel } from "./pickups-panel";
import { ProcessingPanel } from "./processing-panel";
import { SupplierPanel } from "./supplier-panel";
import { OrderTimeline } from "./timeline";
import { buildContext, type Viewer } from "./types";

const ALLOCATION_STAGE_BLOCKED = ["PROCESSING_COMPLETED", "READY_FOR_DELIVERY", "DISPATCHED", "DELIVERED"];

export async function OrderDetailView({ detail, viewer }: { detail: OrderDetail; viewer: Viewer }) {
  const ctx = buildContext(detail, viewer);
  const { order, overview, items } = detail;
  const suppliers = ctx.isWindowMaker ? await getCompanies("SUPPLIER") : [];
  const wmName = detail.companies[order.window_maker_company_id] ?? overview?.window_maker_name ?? "Window maker";
  const cpName = order.colour_party_company_id
    ? (detail.companies[order.colour_party_company_id] ?? "—")
    : "Not selected";

  const totals = {
    pieces: items.reduce((s, i) => s + (i.effective_pieces ?? 0), 0),
    accepted: items.reduce((s, i) => s + (i.accepted_pieces ?? 0), 0),
    picked: items.reduce((s, i) => s + (i.picked_pieces ?? 0), 0),
    received: items.reduce((s, i) => s + (i.received_pieces ?? 0), 0),
    completed: items.reduce((s, i) => s + (i.completed_pieces ?? 0), 0),
    rejected: items.reduce((s, i) => s + (i.rejected_pieces ?? 0), 0),
    delivered: items.reduce((s, i) => s + (i.delivered_pieces ?? 0), 0),
    runningFeet: items.reduce((s, i) => s + Number(i.running_feet ?? 0), 0),
  };

  const steps = [
    { label: "Accepted", value: totals.accepted, icon: Users },
    { label: "Picked up", value: totals.picked, icon: Truck },
    { label: "Received", value: totals.received, icon: Boxes },
    { label: "Processed", value: totals.completed, icon: Factory },
    { label: "Damaged", value: totals.rejected, icon: AlertTriangle },
    { label: "Delivered", value: totals.delivered, icon: PackageCheck },
  ];

  const showOps = !ctx.isSupplier;
  const defaultTab = ctx.isSupplier ? "allocation" : "overview";
  const notDraft = order.status !== "DRAFT";

  return (
    <div className="grid gap-5">
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-2">
            {order.order_number}
            <OrderStatusBadge status={order.status} />
            {overview?.is_delayed && <Badge variant="red">Delayed</Badge>}
          </span>
        }
        description={
          ctx.isSupplier
            ? `Window maker: ${wmName}`
            : `${wmName} → ${cpName}${order.customer_name ? ` · ${order.customer_name}` : ""}`
        }
        actions={
          <OrderActions
            orderId={order.id}
            status={order.status}
            canManage={ctx.isWindowMaker || ctx.isAdmin}
            isOwner={ctx.isWindowMaker}
            pickedPieces={totals.picked}
          />
        }
      />

      {notDraft && (
        <Card>
          <CardContent className="grid gap-5">
            <OrderTimeline status={order.status} history={detail.history} />
            {showOps && (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {steps.map((s) => (
                  <div key={s.label} className="rounded-md border px-3 py-2">
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <s.icon className="size-3.5" /> {s.label}
                    </div>
                    <div className="mt-0.5 text-lg font-semibold tabular-nums">
                      {formatNumber(s.value)}
                      <span className="text-xs font-normal text-muted-foreground">
                        {" "}
                        / {formatNumber(totals.pieces)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {order.status === "REQUIRES_REALLOCATION" && ctx.isWindowMaker && (
              <p className="flex items-center gap-2 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">
                <AlertTriangle className="size-4" /> Some quantity was rejected by suppliers. Reallocate it from the
                Suppliers tab, or short close it.
              </p>
            )}
            {order.status === "DELIVERED" && ctx.isWindowMaker && (
              <p className="flex items-center gap-2 rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                <CheckCircle2 className="size-4" /> All finished material is delivered. Mark the order completed to
                close it.
              </p>
            )}
          </CardContent>
        </Card>
      )}

      <Tabs defaultValue={defaultTab} className="gap-4">
        <div className="overflow-x-auto">
          <TabsList>
            {!ctx.isSupplier && <TabsTrigger value="overview">Overview</TabsTrigger>}
            {(ctx.isWindowMaker || ctx.isAdmin) && notDraft && <TabsTrigger value="suppliers">Suppliers</TabsTrigger>}
            {ctx.isSupplier && <TabsTrigger value="allocation">Your allocation</TabsTrigger>}
            {notDraft && <TabsTrigger value="pickups">Pickups ({detail.pickups.length})</TabsTrigger>}
            {showOps && notDraft && <TabsTrigger value="processing">Processing</TabsTrigger>}
            {showOps && notDraft && <TabsTrigger value="delivery">Delivery ({detail.deliveries.length})</TabsTrigger>}
            <TabsTrigger value="files">Files ({detail.attachments.length})</TabsTrigger>
            <TabsTrigger value="history">History</TabsTrigger>
          </TabsList>
        </div>

        {!ctx.isSupplier && (
          <TabsContent value="overview" className="grid gap-5 lg:grid-cols-[1fr_300px]">
            <Card className="min-w-0">
              <CardHeader>
                <CardTitle>
                  Material lines · {formatNumber(totals.pieces)} pcs · {formatNumber(totals.runningFeet)} running ft
                </CardTitle>
              </CardHeader>
              <CardContent>
                <LinesTable items={items} showAllocation={!ctx.isColourParty} />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Order details</CardTitle>
              </CardHeader>
              <CardContent>
                <dl className="grid gap-2.5 text-sm">
                  <Detail label="Window maker" value={wmName} />
                  <Detail label="Colour party" value={cpName} />
                  <Detail label="Customer / site" value={order.customer_name} />
                  <Detail label="Reference" value={order.reference} />
                  <Detail
                    label="Required by"
                    value={order.required_by_date ? formatDate(order.required_by_date) : null}
                  />
                  <Detail
                    label="Processing requested"
                    value={
                      order.requested_processing_type
                        ? `${PROCESSING_TYPE_LABEL[order.requested_processing_type]}${order.requested_colour ? ` · ${order.requested_colour}` : ""}`
                        : order.requested_colour
                    }
                  />
                  <Detail label="Delivery address" value={order.delivery_address} />
                  <Detail label="Notes" value={order.notes} />
                  <Detail label="Created" value={formatDateTime(order.created_at)} />
                  <Detail label="Submitted" value={order.submitted_at ? formatDateTime(order.submitted_at) : null} />
                </dl>
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {(ctx.isWindowMaker || ctx.isAdmin) && notDraft && (
          <TabsContent value="suppliers">
            <AllocationPanel
              orderId={order.id}
              items={items}
              allocations={detail.allocations}
              rates={detail.rates}
              suppliers={suppliers}
              canAllocate={ctx.isWindowMaker && ctx.workable && !ALLOCATION_STAGE_BLOCKED.includes(order.status)}
              canEdit={ctx.isWindowMaker && ctx.workable}
            />
          </TabsContent>
        )}

        {ctx.isSupplier && (
          <TabsContent value="allocation">
            <SupplierPanel allocations={detail.allocations} rates={detail.rates} workable={ctx.workable} />
          </TabsContent>
        )}

        {notDraft && (
          <TabsContent value="pickups">
            <PickupsPanel
              orderId={order.id}
              windowMakerId={order.window_maker_company_id}
              windowMakerName={wmName}
              pickups={detail.pickups}
              allocations={detail.allocations}
              attachments={detail.attachments}
              viewerCompanyId={viewer.companyId}
              viewerUserId={viewer.userId}
              isWindowMaker={ctx.isWindowMaker}
              isColourParty={ctx.isColourParty}
              workable={ctx.workable}
              companies={detail.companies}
            />
          </TabsContent>
        )}

        {showOps && notDraft && (
          <TabsContent value="processing">
            <ProcessingPanel
              orderId={order.id}
              processing={detail.processing}
              itemProcessing={detail.itemProcessing}
              items={items}
              requestedType={order.requested_processing_type}
              requestedColour={order.requested_colour}
              canWork={ctx.isColourParty && ctx.workable}
            />
          </TabsContent>
        )}

        {showOps && notDraft && (
          <TabsContent value="delivery">
            <DeliveryPanel
              orderId={order.id}
              deliveryAddress={order.delivery_address}
              deliveries={detail.deliveries}
              itemProcessing={detail.itemProcessing}
              items={items}
              attachments={detail.attachments}
              isWindowMaker={ctx.isWindowMaker}
              isColourParty={ctx.isColourParty}
              workable={ctx.workable}
              viewerUserId={viewer.userId}
              viewerCompanyId={viewer.companyId}
            />
          </TabsContent>
        )}

        <TabsContent value="files">
          <Card>
            <CardHeader>
              <CardTitle>Files</CardTitle>
            </CardHeader>
            <CardContent>
              <FilesPanel
                orderId={order.id}
                files={detail.attachments}
                role={viewer.role}
                canUpload={!ctx.isAdmin && order.status !== "CANCELLED"}
                viewerUserId={viewer.userId}
                viewerCompanyId={viewer.companyId}
                companies={detail.companies}
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="history">
          <Card>
            <CardHeader>
              <CardTitle>Tracking history</CardTitle>
            </CardHeader>
            <CardContent>
              <HistoryFeed
                history={detail.history}
                allocationEvents={detail.allocationEvents}
                movements={detail.movements}
                items={items}
                allocations={detail.allocations}
                companies={detail.companies}
              />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="grid grid-cols-[120px_1fr] gap-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words">{value || "—"}</dd>
    </div>
  );
}
