"use server";

import { z } from "zod";
import { createAdminClient, hasAdminKey } from "@/lib/supabase/admin";
import type { ServerSupabase } from "@/lib/supabase/server";
import { fail, fromDb, ok, type ActionResult } from "@/lib/utils/action";
import { revalidateApp, runAction } from "@/lib/utils/server-action";
import { uuid } from "@/lib/validations/common";
import {
  adminCompanySchema,
  assignMemberSchema,
  broadcastSchema,
  companyStatusSchema,
  createUserSchema,
  mappingSchema,
  sectionSchema,
  sizeSchema,
  userFlagsSchema,
} from "@/lib/validations/admin";

/** Server-side super-admin check (the database re-checks every call). */
async function assertAdmin(supabase: ServerSupabase): Promise<ActionResult<never> | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return fail("Your session has expired.");
  const { data } = await supabase.from("user_profiles").select("is_super_admin, is_active").eq("id", user.id).single();
  if (!data?.is_super_admin || !data.is_active) return fail("Only the super administrator can do this.");
  return null;
}

export async function setCompanyStatusAction(input: unknown) {
  return runAction(companyStatusSchema, input, async (v, supabase) => {
    const { error } = await supabase.rpc("admin_set_company_status", {
      p_company_id: v.companyId,
      p_status: v.status,
      p_remarks: v.remarks,
    });
    if (error) return fromDb(error);
    revalidateApp();
    return ok(
      null,
      `Company ${v.status === "ACTIVE" ? "activated" : v.status === "SUSPENDED" ? "suspended" : "set to pending"}.`,
    );
  });
}

export async function upsertCompanyAction(input: unknown) {
  return runAction(adminCompanySchema, input, async (v, supabase) => {
    const denied = await assertAdmin(supabase);
    if (denied) return denied;
    const { id, ...fields } = v;
    const row = {
      ...fields,
      contact_person: fields.contact_person ?? null,
      phone: fields.phone ?? null,
      email: fields.email ?? null,
      address_line: fields.address_line ?? null,
      city: fields.city ?? null,
      state: fields.state ?? null,
      pincode: fields.pincode ?? null,
      gst_number: fields.gst_number ?? null,
      notes: fields.notes ?? null,
    };
    if (id) {
      // Status changes go through admin_set_company_status for audit + notifications.
      const { status: _status, ...rest } = row;
      void _status;
      const { error } = await supabase.from("companies").update(rest).eq("id", id);
      if (error) return fromDb(error);
      await supabase.rpc("admin_log", {
        p_action: "COMPANY_UPDATED",
        p_entity_type: "company",
        p_entity_id: id,
        p_details: {},
      });
      revalidateApp();
      return ok({ id }, "Company saved.");
    }
    const { data, error } = await supabase
      .from("companies")
      .insert({ ...row, approved_at: row.status === "ACTIVE" ? new Date().toISOString() : null })
      .select("id")
      .single();
    if (error) return fromDb(error);
    await supabase.rpc("admin_log", {
      p_action: "COMPANY_CREATED",
      p_entity_type: "company",
      p_entity_id: data.id,
      p_details: { name: row.name, type: row.company_type },
    });
    revalidateApp();
    return ok({ id: data.id }, "Company created.");
  });
}

/** Creates a confirmed Auth user (service role) and assigns company + role. */
export async function createUserAction(input: unknown) {
  return runAction(createUserSchema, input, async (v, supabase) => {
    const denied = await assertAdmin(supabase);
    if (denied) return denied;
    if (!hasAdminKey()) return fail("SUPABASE_SECRET_KEY is required to create users (see README).");

    const admin = createAdminClient();
    const { data, error } = await admin.auth.admin.createUser({
      email: v.email,
      password: v.password,
      email_confirm: true,
      user_metadata: { full_name: v.fullName, phone: v.phone },
    });
    if (error || !data.user) {
      return fail(
        error?.code === "email_exists"
          ? "A user with this e-mail already exists."
          : (error?.message ?? "Could not create the user."),
      );
    }
    const userId = data.user.id;

    if (v.companyId) {
      const { error: memberError } = await supabase.rpc("admin_assign_member", {
        p_user_id: userId,
        p_company_id: v.companyId,
        p_role: v.role,
        p_active: true,
      });
      if (memberError) return fromDb(memberError);
    }
    if (v.isSuperAdmin) {
      const { error: flagError } = await supabase.rpc("admin_set_user_flags", {
        p_user_id: userId,
        p_is_super_admin: true,
      });
      if (flagError) return fromDb(flagError);
    }
    await supabase.rpc("admin_log", {
      p_action: "USER_CREATED",
      p_entity_type: "user",
      p_entity_id: userId,
      p_details: { email: v.email, company_id: v.companyId ?? null, role: v.role },
    });
    revalidateApp();
    return ok({ userId }, "User created.");
  });
}

export async function assignMemberAction(input: unknown) {
  return runAction(assignMemberSchema, input, async (v, supabase) => {
    const { error } = await supabase.rpc("admin_assign_member", {
      p_user_id: v.userId,
      p_company_id: v.companyId as string,
      p_role: v.role,
      p_active: v.active,
    });
    if (error) return fromDb(error);
    revalidateApp();
    return ok(null, "Membership updated.");
  });
}

export async function setUserFlagsAction(input: unknown) {
  return runAction(userFlagsSchema, input, async (v, supabase) => {
    const { error } = await supabase.rpc("admin_set_user_flags", {
      p_user_id: v.userId,
      p_is_active: v.isActive,
      p_is_super_admin: v.isSuperAdmin,
    });
    if (error) return fromDb(error);
    revalidateApp();
    return ok(null, "User updated.");
  });
}

// ---------------------------------------------------------------- catalogue
export async function upsertSectionAction(input: unknown) {
  return runAction(sectionSchema, input, async (v, supabase) => {
    const denied = await assertAdmin(supabase);
    if (denied) return denied;
    const { id, ...row } = v;
    const values = { ...row, code: row.code ?? null, description: row.description ?? null, is_demo: false };
    const query = id
      ? supabase.from("section_master").update(values).eq("id", id).select("id").single()
      : supabase.from("section_master").insert(values).select("id").single();
    const { data, error } = await query;
    if (error) return fromDb(error);
    await supabase.rpc("admin_log", {
      p_action: id ? "SECTION_UPDATED" : "SECTION_CREATED",
      p_entity_type: "section",
      p_entity_id: data.id,
      p_details: { name: row.name },
    });
    revalidateApp();
    return ok({ id: data.id }, "Item saved.");
  });
}

export async function upsertSizeAction(input: unknown) {
  return runAction(sizeSchema, input, async (v, supabase) => {
    const denied = await assertAdmin(supabase);
    if (denied) return denied;
    const { id, ...row } = v;
    const values = { ...row, label: row.label ?? null, is_demo: false };
    const query = id
      ? supabase.from("size_master").update(values).eq("id", id).select("id").single()
      : supabase.from("size_master").insert(values).select("id").single();
    const { data, error } = await query;
    if (error) return fromDb(error);
    await supabase.rpc("admin_log", {
      p_action: id ? "SIZE_UPDATED" : "SIZE_CREATED",
      p_entity_type: "size",
      p_entity_id: data.id,
      p_details: { size_mm: row.size_mm },
    });
    revalidateApp();
    return ok({ id: data.id }, "Size saved.");
  });
}

export async function setMappingAction(input: unknown) {
  return runAction(mappingSchema, input, async (v, supabase) => {
    const denied = await assertAdmin(supabase);
    if (denied) return denied;
    const { error } = await supabase
      .from("section_size_mapping")
      .upsert(
        { section_id: v.sectionId, size_id: v.sizeId, is_active: v.enabled },
        { onConflict: "section_id,size_id" },
      );
    if (error) return fromDb(error);
    revalidateApp();
    return ok(null);
  });
}

const deleteSchema = z.object({ kind: z.enum(["section", "size"]), id: uuid });

/** Deletes an unused catalogue entry; entries referenced by orders must be deactivated instead. */
export async function deleteCatalogueEntryAction(input: unknown) {
  return runAction(deleteSchema, input, async (v, supabase) => {
    const denied = await assertAdmin(supabase);
    if (denied) return denied;
    const table = v.kind === "section" ? "section_master" : "size_master";
    const { error } = await supabase.from(table).delete().eq("id", v.id);
    if (error) {
      if (error.code === "23503") return fail("This entry is used by existing orders. Deactivate it instead.");
      return fromDb(error);
    }
    await supabase.rpc("admin_log", {
      p_action: v.kind === "section" ? "SECTION_DELETED" : "SIZE_DELETED",
      p_entity_type: v.kind,
      p_entity_id: v.id,
      p_details: {},
    });
    revalidateApp();
    return ok(null, "Deleted.");
  });
}

export async function broadcastAction(input: unknown) {
  return runAction(broadcastSchema, input, async (v, supabase) => {
    const { data, error } = await supabase.rpc("admin_broadcast_notification", {
      p_title: v.title,
      p_body: v.body ?? "",
      p_company_id: v.companyId,
      p_company_type: v.companyType,
    });
    if (error) return fromDb(error);
    revalidateApp();
    return ok({ count: data ?? 0 }, `Sent to ${data ?? 0} user(s).`);
  });
}
