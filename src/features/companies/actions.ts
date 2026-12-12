"use server";

import { z } from "zod";
import { fromDb, ok } from "@/lib/utils/action";
import { revalidateApp, runAction } from "@/lib/utils/server-action";
import { companyProfileSchema } from "@/lib/validations/admin";
import type { Json } from "@/types/database";

/** Company owner / manager edits contact details of their own company. */
export async function updateMyCompanyAction(input: unknown) {
  return runAction(companyProfileSchema, input, async (v, supabase) => {
    const { error } = await supabase.rpc("update_my_company", { p: v as unknown as Json });
    if (error) return fromDb(error);
    revalidateApp();
    return ok(null, "Company profile saved.");
  });
}

const profileSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your name").max(120),
  phone: z.string().trim().max(20).optional(),
});

/** Users may edit only their own name and phone (column-level grant). */
export async function updateMyProfileAction(input: unknown) {
  return runAction(profileSchema, input, async (v, supabase) => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const { error } = await supabase
      .from("user_profiles")
      .update({ full_name: v.fullName, phone: v.phone || null })
      .eq("id", user!.id);
    if (error) return fromDb(error);
    revalidateApp();
    return ok(null, "Profile saved.");
  });
}
