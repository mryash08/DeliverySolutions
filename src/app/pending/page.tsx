import { redirect } from "next/navigation";
import { Clock, ShieldAlert } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { signOutAction } from "@/features/auth/actions";
import { Brand } from "@/components/layout/brand";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { COMPANY_TYPE_LABEL, ROLE_HOME } from "@/lib/permissions/roles";

export default async function PendingPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role) redirect(ROLE_HOME[session.role]);

  const suspended = session.company?.status === "SUSPENDED";
  const inactiveUser = !session.isActive;
  const noCompany = !session.company;

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-slate-50 p-4">
      <Brand dark />
      <Card className="w-full max-w-md">
        <CardContent className="flex flex-col items-center gap-3 py-4 text-center">
          {suspended || inactiveUser ? (
            <ShieldAlert className="size-10 text-destructive" />
          ) : (
            <Clock className="size-10 text-amber-500" />
          )}
          <div className="text-lg font-semibold">
            {inactiveUser
              ? "Your account is inactive"
              : suspended
                ? "Company account suspended"
                : noCompany
                  ? "No company assigned"
                  : "Awaiting approval"}
          </div>
          <p className="text-sm text-muted-foreground">
            {inactiveUser
              ? "Contact the platform administrator to reactivate your account."
              : suspended
                ? "Your company has been suspended by the administrator. Contact support for details."
                : noCompany
                  ? "Your user is not linked to a company yet. The administrator must assign you to one."
                  : `${session.company!.name} (${COMPANY_TYPE_LABEL[session.company!.type]}) is registered and waiting for the administrator to approve it. You will be able to use the platform once it is approved.`}
          </p>
          <form action={signOutAction}>
            <Button variant="outline" type="submit">
              Sign out
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
