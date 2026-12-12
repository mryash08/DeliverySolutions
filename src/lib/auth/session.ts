import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ROLE_HOME, type AppRole, type CompanyType } from "@/lib/permissions/roles";
import type { Database } from "@/types/database";

type CompanyStatus = Database["public"]["Enums"]["company_status"];
type MemberRole = Database["public"]["Enums"]["member_role"];

export type AppSession = {
  userId: string;
  email: string | null;
  fullName: string;
  isSuperAdmin: boolean;
  isActive: boolean;
  memberRole: MemberRole | null;
  company: { id: string; name: string; type: CompanyType; status: CompanyStatus } | null;
  /** Effective role for routing; null when the user has no active company. */
  role: AppRole | null;
};

/** Loads the signed-in user, profile and company once per request. */
export const getSession = cache(async (): Promise<AppSession | null> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const [{ data: profile }, { data: membership }] = await Promise.all([
    supabase.from("user_profiles").select("full_name, is_super_admin, is_active").eq("id", user.id).maybeSingle(),
    supabase
      .from("company_members")
      .select("role, is_active, companies(id, name, company_type, status)")
      .eq("user_id", user.id)
      .maybeSingle(),
  ]);

  const company = membership?.companies
    ? {
        id: membership.companies.id,
        name: membership.companies.name,
        type: membership.companies.company_type,
        status: membership.companies.status,
      }
    : null;
  const isSuperAdmin = Boolean(profile?.is_super_admin && profile?.is_active);
  const isActive = profile?.is_active ?? false;
  const companyUsable = Boolean(company && company.status === "ACTIVE" && membership?.is_active);

  return {
    userId: user.id,
    email: user.email ?? null,
    fullName: profile?.full_name || user.email || "User",
    isSuperAdmin,
    isActive,
    memberRole: membership?.role ?? null,
    company,
    role: !isActive ? null : isSuperAdmin ? "ADMIN" : companyUsable ? company!.type : null,
  };
});

export function homeFor(session: AppSession | null): string {
  if (!session) return "/login";
  if (!session.role) return "/pending";
  return ROLE_HOME[session.role];
}

export async function requireSession(): Promise<AppSession> {
  const session = await getSession();
  if (!session) redirect("/login");
  return session;
}

/** Server-side route guard. Never rely on hidden navigation alone. */
export async function requireRole(role: AppRole): Promise<AppSession> {
  const session = await requireSession();
  if (session.role !== role) redirect(homeFor(session));
  return session;
}
