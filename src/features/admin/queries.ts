import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

type Tables = Database["public"]["Tables"];
export type CompanyRow = Tables["companies"]["Row"];
export type AdminUserRow = Tables["user_profiles"]["Row"] & {
  membership: { company_id: string; role: Database["public"]["Enums"]["member_role"]; is_active: boolean } | null;
  company_name: string | null;
};

export async function listCompanies(
  filters: { type?: string; status?: string; q?: string } = {},
): Promise<CompanyRow[]> {
  const supabase = await createClient();
  let query = supabase.from("companies").select("*").order("created_at", { ascending: false });
  if (filters.type) query = query.eq("company_type", filters.type as CompanyRow["company_type"]);
  if (filters.status) query = query.eq("status", filters.status as CompanyRow["status"]);
  if (filters.q) {
    const q = filters.q.replace(/[%,()*]/g, " ").trim();
    if (q) query = query.or(`name.ilike.%${q}%,city.ilike.%${q}%,contact_person.ilike.%${q}%,phone.ilike.%${q}%`);
  }
  const { data } = await query.limit(1000);
  return data ?? [];
}

export async function listUsers(q?: string): Promise<AdminUserRow[]> {
  const supabase = await createClient();
  let query = supabase
    .from("user_profiles")
    .select("*, company_members(company_id, role, is_active, companies(name))")
    .order("created_at", { ascending: false });
  if (q) {
    const s = q.replace(/[%,()*]/g, " ").trim();
    if (s) query = query.or(`full_name.ilike.%${s}%,email.ilike.%${s}%,phone.ilike.%${s}%`);
  }
  const { data } = await query.limit(1000);
  return (data ?? []).map((u) => {
    const { company_members, ...profile } = u;
    const m = Array.isArray(company_members) ? company_members[0] : company_members;
    return {
      ...profile,
      membership: m ? { company_id: m.company_id, role: m.role, is_active: m.is_active } : null,
      company_name: m?.companies?.name ?? null,
    };
  });
}

export type CatalogueAdmin = {
  sections: Tables["section_master"]["Row"][];
  sizes: Tables["size_master"]["Row"][];
  mapping: Tables["section_size_mapping"]["Row"][];
};

export async function getCatalogueAdmin(): Promise<CatalogueAdmin> {
  const supabase = await createClient();
  const [sections, sizes, mapping] = await Promise.all([
    supabase.from("section_master").select("*").order("sort_order").order("name"),
    supabase.from("size_master").select("*").order("sort_order").order("size_mm"),
    supabase.from("section_size_mapping").select("*"),
  ]);
  return { sections: sections.data ?? [], sizes: sizes.data ?? [], mapping: mapping.data ?? [] };
}

export async function listAuditLogs(filters: { q?: string; limit?: number } = {}) {
  const supabase = await createClient();
  let query = supabase.from("audit_logs").select("*").order("created_at", { ascending: false });
  if (filters.q) {
    const q = filters.q.replace(/[%,()*]/g, " ").trim();
    if (q) query = query.or(`action.ilike.%${q}%,entity_type.ilike.%${q}%`);
  }
  const { data } = await query.limit(filters.limit ?? 300);
  const rows = data ?? [];
  const userIds = [...new Set(rows.map((r) => r.actor_id).filter((x): x is string => Boolean(x)))];
  const companyIds = [...new Set(rows.map((r) => r.actor_company_id).filter((x): x is string => Boolean(x)))];
  const orderIds = [...new Set(rows.map((r) => r.order_id).filter((x): x is string => Boolean(x)))];
  const [users, companies, orders] = await Promise.all([
    userIds.length ? supabase.from("user_profiles").select("id, full_name, email").in("id", userIds) : { data: [] },
    companyIds.length ? supabase.from("companies").select("id, name").in("id", companyIds) : { data: [] },
    orderIds.length ? supabase.from("orders").select("id, order_number").in("id", orderIds) : { data: [] },
  ]);
  const userMap = new Map((users.data ?? []).map((u) => [u.id, u.full_name || u.email]));
  const companyMap = new Map((companies.data ?? []).map((c) => [c.id, c.name]));
  const orderMap = new Map((orders.data ?? []).map((o) => [o.id, o.order_number]));
  return rows.map((r) => ({
    ...r,
    actor_name: r.actor_id ? (userMap.get(r.actor_id) ?? null) : null,
    company_name: r.actor_company_id ? (companyMap.get(r.actor_company_id) ?? null) : null,
    order_number: r.order_id ? (orderMap.get(r.order_id) ?? null) : null,
  }));
}
