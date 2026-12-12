"use server";

import { z } from "zod";
import { createAdminClient, hasAdminKey, STORAGE_BUCKET } from "@/lib/supabase/admin";
import { fail, fromDb, ok, type ActionResult } from "@/lib/utils/action";
import { revalidateApp, runAction } from "@/lib/utils/server-action";
import { uuid } from "@/lib/validations/common";
import { ALLOWED_MIME_TYPES, MAX_FILE_BYTES, uploadRequestSchema } from "@/lib/validations/attachments";
import { matchesSignature, safeFileName } from "./file-signature";

const MISSING_KEY = "File storage is not configured. Set SUPABASE_SECRET_KEY on the server (see README).";

/**
 * Step 1: authorise the upload and hand the browser a short-lived signed URL
 * for a server-chosen path inside the private bucket.
 */
export async function requestUploadAction(input: unknown): Promise<ActionResult<{ path: string; token: string }>> {
  return runAction(uploadRequestSchema, input, async (v, supabase) => {
    if (!hasAdminKey()) return fail(MISSING_KEY);
    const { data: allowed, error } = await supabase.rpc("can_upload_attachment", { p_order_id: v.orderId });
    if (error) return fromDb(error);
    if (!allowed) return fail("You cannot add files to this order.");

    const ext = v.fileName.split(".").pop()!.toLowerCase();
    const path = `${v.orderId}/${crypto.randomUUID()}.${ext}`;
    const { data, error: signError } = await createAdminClient()
      .storage.from(STORAGE_BUCKET)
      .createSignedUploadUrl(path);
    if (signError || !data) return fail("Could not prepare the upload. Try again.");
    return ok({ path: data.path, token: data.token });
  });
}

const registerSchema = uploadRequestSchema.and(z.object({ path: z.string().min(10).max(300) }));

/**
 * Step 2: after the browser uploads, verify the stored object (size, type and
 * file signature) and record its metadata. Invalid files are deleted.
 */
export async function registerUploadAction(input: unknown): Promise<ActionResult<{ attachmentId: string }>> {
  return runAction(registerSchema, input, async (v, supabase) => {
    if (!hasAdminKey()) return fail(MISSING_KEY);
    if (!v.path.startsWith(`${v.orderId}/`)) return fail("Invalid upload path.");
    const storage = createAdminClient().storage.from(STORAGE_BUCKET);

    const { data: info, error: infoError } = await storage.info(v.path);
    if (infoError || !info) return fail("The uploaded file was not found. Please upload again.");
    const size = info.size ?? 0;
    const mime = (info.contentType ?? v.mimeType).toLowerCase();

    const reject = async (message: string) => {
      await storage.remove([v.path]);
      return fail(message);
    };
    if (!(ALLOWED_MIME_TYPES as readonly string[]).includes(mime))
      return reject("Only JPG, PNG and PDF files are allowed.");
    if (size <= 0 || size > MAX_FILE_BYTES) return reject("Files must be smaller than 10 MB.");

    const { data: blob } = await storage.download(v.path);
    if (!blob) return reject("Could not read the uploaded file.");
    const head = new Uint8Array(await blob.slice(0, 16).arrayBuffer());
    if (!matchesSignature(head, mime)) return reject("The file content does not match its type.");

    const { data: id, error } = await supabase.rpc("register_attachment", {
      p: {
        order_id: v.orderId,
        storage_path: v.path,
        file_name: safeFileName(v.fileName),
        mime_type: mime,
        size_bytes: size,
        category: v.category,
        description: v.description ?? null,
        visible_to_suppliers: v.visibleToSuppliers,
        order_item_id: v.orderItemId ?? null,
        allocation_id: v.allocationId ?? null,
        pickup_batch_id: v.pickupBatchId ?? null,
        delivery_id: v.deliveryId ?? null,
      },
    });
    if (error || !id) {
      await storage.remove([v.path]);
      return fromDb(error);
    }
    revalidateApp();
    return ok({ attachmentId: id }, "File uploaded.");
  });
}

export async function deleteAttachmentAction(attachmentId: string) {
  return runAction(uuid, attachmentId, async (id, supabase) => {
    const { data: path, error } = await supabase.rpc("delete_attachment", { p_attachment_id: id });
    if (error) return fromDb(error);
    if (path && hasAdminKey()) {
      await createAdminClient().storage.from(STORAGE_BUCKET).remove([path]);
    }
    revalidateApp();
    return ok(null, "File deleted.");
  });
}

const ATTACHMENT_COLUMNS =
  "id, file_name, mime_type, size_bytes, category, description, created_at, uploaded_by, uploaded_by_company_id, visible_to_suppliers";

/** Files visible to the current user for an order (RLS applies). Used to refresh lists without a page reload. */
export async function listOrderAttachmentsAction(orderId: string) {
  return runAction(uuid, orderId, async (id, supabase) => {
    const { data, error } = await supabase
      .from("attachments")
      .select(ATTACHMENT_COLUMNS)
      .eq("order_id", id)
      .is("deleted_at", null)
      .order("created_at", { ascending: false });
    if (error) return fromDb(error);
    return ok(data ?? []);
  });
}
