"use client";

import { useState } from "react";
import type { AttachmentRow } from "@/features/orders/queries";
import { Label } from "@/components/ui/label";
import { ATTACHMENT_CATEGORY_LABEL, type AttachmentCategory } from "@/lib/utils/status";
import { AttachmentUploader } from "../attachment-uploader";
import { AttachmentList, type AttachmentItem } from "../attachment-list";

const CATEGORIES_BY_ROLE: Record<string, AttachmentCategory[]> = {
  WINDOW_MAKER: ["ORDER_BILL", "SECTION_REFERENCE", "DELIVERY_PROOF", "OTHER"],
  SUPPLIER: ["PICKUP_PHOTO", "SECTION_REFERENCE", "OTHER"],
  COLOUR_PARTY: ["MATERIAL_RECEIVED", "PROCESSING_BEFORE", "PROCESSING_AFTER", "DELIVERY_PROOF", "OTHER"],
  ADMIN: ["OTHER"],
};

export function FilesPanel({
  orderId,
  files,
  role,
  canUpload,
  viewerUserId,
  viewerCompanyId,
  companies,
}: {
  orderId: string;
  files: AttachmentRow[];
  role: string;
  canUpload: boolean;
  viewerUserId: string;
  viewerCompanyId: string | null;
  companies: Record<string, string>;
}) {
  const categories = CATEGORIES_BY_ROLE[role] ?? ["OTHER"];
  const [category, setCategory] = useState<AttachmentCategory>(categories[0]);
  const [description, setDescription] = useState("");
  const [share, setShare] = useState(false);
  return (
    <div className="grid gap-4">
      {canUpload && (
        <div className="grid gap-3 rounded-md border bg-muted/20 p-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="files-pane-file-type">File type</Label>
              <select
                id="files-pane-file-type"
                className="h-9 rounded-md border border-input bg-white px-2 text-sm"
                value={category}
                onChange={(e) => setCategory(e.target.value as AttachmentCategory)}
              >
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {ATTACHMENT_CATEGORY_LABEL[c]}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-1.5">
              <Label>Description (optional)</Label>
              <input
                className="h-9 rounded-md border border-input bg-white px-2.5 text-sm"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={200}
              />
            </div>
          </div>
          {role === "WINDOW_MAKER" && (
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4 accent-primary"
                checked={share}
                onChange={(e) => setShare(e.target.checked)}
              />
              Share with allocated suppliers
            </label>
          )}
          <AttachmentUploader
            orderId={orderId}
            context={{ category, description: description || undefined, visibleToSuppliers: share }}
            onUploaded={() => setDescription("")}
          />
        </div>
      )}
      <AttachmentList
        files={files as AttachmentItem[]}
        currentUserId={viewerUserId}
        currentCompanyId={viewerCompanyId}
        companyNames={companies}
      />
    </div>
  );
}
