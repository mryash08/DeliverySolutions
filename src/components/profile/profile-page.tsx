import Link from "next/link";
import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { AppSession } from "@/lib/auth/session";
import { COMPANY_TYPE_LABEL } from "@/lib/permissions/roles";
import { createClient } from "@/lib/supabase/server";
import { CompanyForm, UserForm } from "./profile-forms";

export async function ProfilePage({ session }: { session: AppSession }) {
  const supabase = await createClient();
  const [{ data: company }, { data: profile }] = await Promise.all([
    supabase.from("companies").select("*").eq("id", session.company!.id).single(),
    supabase.from("user_profiles").select("full_name, phone").eq("id", session.userId).single(),
  ]);
  const s = (v: string | null | undefined) => v ?? "";
  return (
    <>
      <PageHeader
        title="Company profile"
        description={`${session.company?.name} · ${COMPANY_TYPE_LABEL[session.company!.type]}`}
      />
      <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
        <Card>
          <CardHeader>
            <CardTitle>Company details</CardTitle>
          </CardHeader>
          <CardContent>
            {company && (
              <CompanyForm
                canEdit={session.memberRole === "OWNER" || session.memberRole === "MANAGER"}
                initial={{
                  name: company.name,
                  contact_person: s(company.contact_person),
                  phone: s(company.phone),
                  email: s(company.email),
                  address_line: s(company.address_line),
                  city: s(company.city),
                  state: s(company.state),
                  pincode: s(company.pincode),
                  gst_number: s(company.gst_number),
                }}
              />
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Your account</CardTitle>
              <CardDescription>
                {session.email} · {session.memberRole?.toLowerCase()}
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="grid gap-4">
            <UserForm initial={{ fullName: s(profile?.full_name), phone: s(profile?.phone) }} />
            <Link href="/reset-password" className="text-sm text-primary hover:underline">
              Change password
            </Link>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
