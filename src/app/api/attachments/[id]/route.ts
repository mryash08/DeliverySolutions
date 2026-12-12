import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, hasAdminKey, STORAGE_BUCKET } from "@/lib/supabase/admin";

/**
 * Redirects an authorised user to a 60-second signed URL for a private file.
 * Authorisation = the attachment row is visible to the user under RLS.
 * ?download=1 forces a download instead of inline preview.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/attachments/[id]">) {
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });

  const { data: file } = await supabase
    .from("attachments")
    .select("storage_path, file_name")
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();
  if (!file) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!hasAdminKey()) return NextResponse.json({ error: "Storage is not configured" }, { status: 503 });

  const download = request.nextUrl.searchParams.get("download") === "1";
  const { data, error } = await createAdminClient()
    .storage.from(STORAGE_BUCKET)
    .createSignedUrl(file.storage_path, 60, download ? { download: file.file_name } : undefined);
  if (error || !data) return NextResponse.json({ error: "Could not open the file" }, { status: 500 });

  return NextResponse.redirect(data.signedUrl, { headers: { "Cache-Control": "no-store" } });
}
