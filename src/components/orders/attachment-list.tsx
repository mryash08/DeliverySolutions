"use client";

import { Download, Eye, FileText, ImageIcon, Trash2 } from "lucide-react";
import { deleteAttachmentAction } from "@/features/attachments/actions";
import { ConfirmButton } from "@/components/shared/confirm-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ATTACHMENT_CATEGORY_LABEL, type AttachmentCategory } from "@/lib/utils/status";
import { formatBytes, formatDateTime } from "@/lib/utils/format";

export type AttachmentItem = {
  id: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  category: AttachmentCategory;
  description: string | null;
  created_at: string;
  uploaded_by: string | null;
  uploaded_by_company_id: string | null;
  visible_to_suppliers: boolean;
};

export function AttachmentList({
  files,
  currentUserId,
  currentCompanyId,
  companyNames = {},
  emptyText = "No files uploaded yet.",
  onChanged,
}: {
  files: AttachmentItem[];
  currentUserId: string;
  currentCompanyId?: string | null;
  companyNames?: Record<string, string>;
  emptyText?: string;
  onChanged?: () => void;
}) {
  if (!files.length) return <p className="text-sm text-muted-foreground">{emptyText}</p>;
  return (
    <ul className="divide-y rounded-md border bg-white">
      {files.map((f) => {
        const isImage = f.mime_type.startsWith("image/");
        const canDelete =
          f.uploaded_by === currentUserId || (currentCompanyId && f.uploaded_by_company_id === currentCompanyId);
        return (
          <li key={f.id} className="flex flex-wrap items-center gap-3 px-3 py-2">
            <div className="rounded-md bg-muted p-2 text-muted-foreground">
              {isImage ? <ImageIcon className="size-4" /> : <FileText className="size-4" />}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="truncate text-sm font-medium">{f.file_name}</span>
                <Badge variant="gray">{ATTACHMENT_CATEGORY_LABEL[f.category]}</Badge>
                {f.visible_to_suppliers && <Badge variant="blue">Shared with suppliers</Badge>}
              </div>
              <div className="text-xs text-muted-foreground">
                {formatBytes(f.size_bytes)} · {formatDateTime(f.created_at)}
                {f.uploaded_by_company_id && companyNames[f.uploaded_by_company_id]
                  ? ` · ${companyNames[f.uploaded_by_company_id]}`
                  : ""}
                {f.description ? ` · ${f.description}` : ""}
              </div>
            </div>
            <div className="flex items-center gap-1">
              <Button asChild variant="ghost" size="icon-sm" title="Preview">
                <a href={`/api/attachments/${f.id}`} target="_blank" rel="noopener noreferrer">
                  <Eye />
                </a>
              </Button>
              <Button asChild variant="ghost" size="icon-sm" title="Download">
                <a href={`/api/attachments/${f.id}?download=1`}>
                  <Download />
                </a>
              </Button>
              {canDelete && (
                <ConfirmButton
                  trigger={
                    <Button variant="ghost" size="icon-sm" title="Delete" className="text-destructive">
                      <Trash2 />
                    </Button>
                  }
                  title="Delete file?"
                  description={`${f.file_name} will be removed from the order.`}
                  confirmLabel="Delete"
                  destructive
                  onConfirm={() => deleteAttachmentAction(f.id)}
                  onDone={onChanged}
                />
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
