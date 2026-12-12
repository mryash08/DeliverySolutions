"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCheck, Pause, Pencil, Play, Trash2, XCircle } from "lucide-react";
import {
  cancelOrderAction,
  completeOrderAction,
  deleteDraftAction,
  holdOrderAction,
  resumeOrderAction,
} from "@/features/orders/actions";
import { ConfirmButton } from "@/components/shared/confirm-button";
import { ReasonDialog } from "@/components/shared/reason-dialog";
import { Button } from "@/components/ui/button";
import type { OrderStatus } from "@/lib/utils/status";

export function OrderActions({
  orderId,
  status,
  canManage,
  isOwner,
  pickedPieces,
}: {
  orderId: string;
  status: OrderStatus;
  /** Window maker of the order, or an administrator. */
  canManage: boolean;
  /** Window maker of the order (edit / delete / complete). */
  isOwner: boolean;
  pickedPieces: number;
}) {
  const router = useRouter();
  if (!canManage) return null;
  const closed = status === "CANCELLED" || status === "COMPLETED";

  return (
    <div className="flex flex-wrap gap-2">
      {isOwner && status === "DRAFT" && (
        <>
          <Button asChild size="sm">
            <Link href={`/window-maker/orders/${orderId}/edit`}>
              <Pencil /> Continue editing
            </Link>
          </Button>
          <ConfirmButton
            trigger={
              <Button size="sm" variant="outline" className="text-destructive">
                <Trash2 /> Delete draft
              </Button>
            }
            title="Delete this draft?"
            description="The draft and its uploaded files will be removed permanently."
            confirmLabel="Delete"
            destructive
            onConfirm={() => deleteDraftAction(orderId)}
            onDone={() => router.push("/window-maker/orders?view=draft")}
          />
        </>
      )}
      {isOwner && status === "DELIVERED" && (
        <ReasonDialog
          trigger={
            <Button size="sm" variant="success">
              <CheckCheck /> Mark completed
            </Button>
          }
          title="Mark order completed?"
          description="Confirms that all finished material has been delivered and the order is closed."
          reasonLabel="Remarks"
          requireReason={false}
          confirmLabel="Mark completed"
          onConfirm={(remarks) => completeOrderAction({ id: orderId, remarks })}
        />
      )}
      {status === "ON_HOLD" && (
        <ReasonDialog
          trigger={
            <Button size="sm">
              <Play /> Resume
            </Button>
          }
          title="Resume order?"
          reasonLabel="Remarks"
          requireReason={false}
          confirmLabel="Resume"
          onConfirm={(remarks) => resumeOrderAction({ id: orderId, remarks })}
        />
      )}
      {!closed && status !== "DRAFT" && status !== "ON_HOLD" && (
        <ReasonDialog
          trigger={
            <Button size="sm" variant="outline">
              <Pause /> Hold
            </Button>
          }
          title="Put order on hold?"
          description="Suppliers and the colour party cannot continue work until the order is resumed."
          confirmLabel="Put on hold"
          onConfirm={(reason) => holdOrderAction({ id: orderId, reason })}
        />
      )}
      {!closed && status !== "DRAFT" && pickedPieces === 0 && (
        <ReasonDialog
          trigger={
            <Button size="sm" variant="outline" className="text-destructive">
              <XCircle /> Cancel order
            </Button>
          }
          title="Cancel this order?"
          description="All open allocations and pickups will be cancelled and every party notified. This cannot be undone."
          confirmLabel="Cancel order"
          destructive
          onConfirm={(reason) => cancelOrderAction({ id: orderId, reason })}
        />
      )}
    </div>
  );
}
