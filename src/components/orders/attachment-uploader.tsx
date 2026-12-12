"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { registerUploadAction, requestUploadAction } from "@/features/attachments/actions";
import { ALLOWED_MIME_TYPES, MAX_FILE_BYTES } from "@/lib/validations/attachments";
import type { AttachmentCategory } from "@/lib/utils/status";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const STORAGE_BUCKET = "order-files";

export type UploadContext = {
  category: AttachmentCategory;
  description?: string;
  visibleToSuppliers?: boolean;
  orderItemId?: string;
  allocationId?: string;
  pickupBatchId?: string;
  deliveryId?: string;
};

/**
 * Uploads files straight to the private bucket through a server-issued signed
 * URL, then asks the server to verify and register them.
 * `ensureOrderId` lets the order-entry screen save a draft first if needed.
 */
export function AttachmentUploader({
  orderId,
  ensureOrderId,
  context,
  label = "Upload files",
  compact = false,
  onUploaded,
}: {
  orderId?: string | null;
  ensureOrderId?: () => Promise<string | null>;
  context: UploadContext;
  label?: string;
  compact?: boolean;
  onUploaded?: () => void;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  async function uploadFiles(files: FileList | File[]) {
    const list = Array.from(files);
    if (!list.length) return;
    const id = orderId ?? (ensureOrderId ? await ensureOrderId() : null);
    if (!id) {
      toast.error("Save the order before uploading files.");
      return;
    }
    const supabase = createClient();
    let uploaded = 0;
    for (const file of list) {
      if (!(ALLOWED_MIME_TYPES as readonly string[]).includes(file.type)) {
        toast.error(`${file.name}: only JPG, PNG and PDF files are allowed.`);
        continue;
      }
      if (file.size > MAX_FILE_BYTES) {
        toast.error(`${file.name}: files must be smaller than 10 MB.`);
        continue;
      }
      setBusy(file.name);
      const meta = {
        orderId: id,
        fileName: file.name,
        mimeType: file.type,
        sizeBytes: file.size,
        category: context.category,
        description: context.description,
        visibleToSuppliers: context.visibleToSuppliers ?? false,
        orderItemId: context.orderItemId,
        allocationId: context.allocationId,
        pickupBatchId: context.pickupBatchId,
        deliveryId: context.deliveryId,
      };
      const ticket = await requestUploadAction(meta);
      if (!ticket.ok) {
        toast.error(`${file.name}: ${ticket.error}`);
        continue;
      }
      const { error } = await supabase.storage
        .from(STORAGE_BUCKET)
        .uploadToSignedUrl(ticket.data.path, ticket.data.token, file, { contentType: file.type });
      if (error) {
        toast.error(`${file.name}: upload failed. Check your connection and retry.`);
        continue;
      }
      const registered = await registerUploadAction({ ...meta, path: ticket.data.path });
      if (!registered.ok) {
        toast.error(`${file.name}: ${registered.error}`);
        continue;
      }
      uploaded += 1;
    }
    setBusy(null);
    if (uploaded) {
      toast.success(uploaded === 1 ? "File uploaded." : `${uploaded} files uploaded.`);
      onUploaded?.();
      router.refresh();
    }
  }

  const accept = "image/jpeg,image/png,application/pdf,.jpg,.jpeg,.png,.pdf";

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        void uploadFiles(e.dataTransfer.files);
      }}
      className={cn(
        compact
          ? "flex flex-wrap items-center gap-2"
          : "flex flex-col items-center gap-2 rounded-lg border border-dashed bg-muted/30 p-4 text-center",
        dragging && "border-primary bg-accent",
      )}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files) void uploadFiles(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={cameraRef}
        type="file"
        accept="image/jpeg,image/png"
        capture="environment"
        hidden
        onChange={(e) => {
          if (e.target.files) void uploadFiles(e.target.files);
          e.target.value = "";
        }}
      />
      {!compact && (
        <p className="text-sm text-muted-foreground">Drag files here, or choose them. JPG, PNG or PDF up to 10 MB.</p>
      )}
      <div className="flex flex-wrap justify-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={Boolean(busy)}
          onClick={() => inputRef.current?.click()}
        >
          {busy ? <Loader2 className="animate-spin" /> : <Upload />}
          {busy ? `Uploading ${busy.length > 18 ? busy.slice(0, 18) + "…" : busy}` : label}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="sm:hidden"
          disabled={Boolean(busy)}
          onClick={() => cameraRef.current?.click()}
        >
          <Camera /> Take photo
        </Button>
      </div>
    </div>
  );
}
