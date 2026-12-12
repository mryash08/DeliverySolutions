"use client";

import { useState } from "react";
import { Loader2, Pencil, ShieldCheck, UserPlus } from "lucide-react";
import { assignMemberAction, createUserAction, setUserFlagsAction } from "@/features/admin/actions";
import type { AdminUserRow } from "@/features/admin/queries";
import { DataTable, type DataColumn } from "@/components/tables/data-table";
import { ConfirmButton } from "@/components/shared/confirm-button";
import { EmptyState } from "@/components/shared/empty-state";
import { useAction } from "@/components/shared/use-action";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatDate } from "@/lib/utils/format";

type CompanyOpt = { id: string; name: string; type: string };
const ROLES = ["OWNER", "MANAGER", "STAFF", "DRIVER"] as const;

export function CreateUserButton({
  companies,
  adminKeyConfigured,
}: {
  companies: CompanyOpt[];
  adminKeyConfigured: boolean;
}) {
  const [open, setOpen] = useState(false);
  const empty = { email: "", fullName: "", phone: "", password: "", companyId: "", role: "STAFF", isSuperAdmin: false };
  const [form, setForm] = useState(empty);
  const { run, pending } = useAction();
  return (
    <>
      <Button onClick={() => (setForm(empty), setOpen(true))}>
        <UserPlus /> Create user
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create user</DialogTitle>
            <DialogDescription>
              Creates a confirmed login with the password you set. Share it securely; the user can change it after
              signing in.
            </DialogDescription>
          </DialogHeader>
          {!adminKeyConfigured && (
            <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">
              SUPABASE_SECRET_KEY is not set on the server, so users cannot be created here. Users can still register
              themselves on the sign-up page.
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor="users-admi-full-name">Full name *</Label>
              <Input
                id="users-admi-full-name"
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                maxLength={120}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="users-admi-e-mail">E-mail *</Label>
              <Input
                id="users-admi-e-mail"
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="users-admi-phone">Phone</Label>
              <Input
                id="users-admi-phone"
                inputMode="tel"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                maxLength={20}
              />
            </div>
            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor="users-admi-initial-password-min-8-c">Initial password * (min 8 characters)</Label>
              <Input
                id="users-admi-initial-password-min-8-c"
                type="password"
                autoComplete="new-password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="users-admi-company">Company</Label>
              <select
                id="users-admi-company"
                className="h-9 rounded-md border border-input bg-white px-2 text-sm"
                value={form.companyId}
                onChange={(e) => setForm({ ...form, companyId: e.target.value })}
              >
                <option value="">No company</option>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="users-admi-role-in-company">Role in company</Label>
              <select
                id="users-admi-role-in-company"
                className="h-9 rounded-md border border-input bg-white px-2 text-sm"
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
              >
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r.toLowerCase()}
                  </option>
                ))}
              </select>
            </div>
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <input
                type="checkbox"
                className="size-4 accent-primary"
                checked={form.isSuperAdmin}
                onChange={(e) => setForm({ ...form, isSuperAdmin: e.target.checked })}
              />
              Super administrator (full platform access)
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={
                pending ||
                !adminKeyConfigured ||
                !form.email ||
                form.password.length < 8 ||
                form.fullName.trim().length < 2
              }
              onClick={() => run(() => createUserAction(form), { onSuccess: () => setOpen(false) })}
            >
              {pending && <Loader2 className="animate-spin" />} Create user
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function MembershipDialog({ user, companies }: { user: AdminUserRow; companies: CompanyOpt[] }) {
  const [open, setOpen] = useState(false);
  const [companyId, setCompanyId] = useState(user.membership?.company_id ?? "");
  const [role, setRole] = useState<string>(user.membership?.role ?? "STAFF");
  const [active, setActive] = useState(user.membership?.is_active ?? true);
  const { run, pending } = useAction();
  return (
    <>
      <Button size="icon-sm" variant="ghost" title="Edit company membership" onClick={() => setOpen(true)}>
        <Pencil />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Company membership</DialogTitle>
            <DialogDescription>{user.full_name || user.email}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="users-admi-company-2">Company</Label>
              <select
                id="users-admi-company-2"
                className="h-9 rounded-md border border-input bg-white px-2 text-sm"
                value={companyId}
                onChange={(e) => setCompanyId(e.target.value)}
              >
                <option value="">No company (remove membership)</option>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="users-admi-role">Role</Label>
              <select
                id="users-admi-role"
                className="h-9 rounded-md border border-input bg-white px-2 text-sm"
                value={role}
                onChange={(e) => setRole(e.target.value)}
              >
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r.toLowerCase()}
                  </option>
                ))}
              </select>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4 accent-primary"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
              />
              Membership active
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={pending}
              onClick={() =>
                run(() => assignMemberAction({ userId: user.id, companyId: companyId || null, role, active }), {
                  onSuccess: () => setOpen(false),
                })
              }
            >
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function UsersTable({
  rows,
  companies,
  currentUserId,
}: {
  rows: AdminUserRow[];
  companies: CompanyOpt[];
  currentUserId: string;
}) {
  const columns: DataColumn<AdminUserRow>[] = [
    {
      id: "name",
      header: "User",
      accessorKey: "full_name",
      cell: ({ row }) => (
        <div>
          <div className="flex items-center gap-1.5 font-medium">
            {row.original.full_name || "—"}
            {row.original.is_super_admin && <ShieldCheck className="size-4 text-primary" aria-label="Super admin" />}
          </div>
          <div className="text-xs text-muted-foreground">
            {[row.original.email, row.original.phone].filter(Boolean).join(" · ")}
          </div>
        </div>
      ),
    },
    {
      id: "company",
      header: "Company",
      accessorKey: "company_name",
      cell: ({ row }) =>
        row.original.company_name ? (
          <div>
            <div>{row.original.company_name}</div>
            <div className="text-xs text-muted-foreground">
              {row.original.membership?.role.toLowerCase()}
              {row.original.membership && !row.original.membership.is_active && " · inactive"}
            </div>
          </div>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
    },
    {
      id: "created",
      header: "Created",
      accessorKey: "created_at",
      cell: ({ getValue }) => formatDate(getValue() as string),
    },
    {
      id: "status",
      header: "Status",
      accessorKey: "is_active",
      cell: ({ row }) => (
        <Badge variant={row.original.is_active ? "green" : "red"}>
          {row.original.is_active ? "active" : "disabled"}
        </Badge>
      ),
    },
    {
      id: "actions",
      header: "",
      enableSorting: false,
      cell: ({ row }) => {
        const u = row.original;
        const self = u.id === currentUserId;
        return (
          <div className="flex justify-end gap-1">
            <MembershipDialog user={u} companies={companies} />
            {!self && (
              <ConfirmButton
                trigger={
                  <Button size="sm" variant="outline">
                    {u.is_super_admin ? "Remove admin" : "Make admin"}
                  </Button>
                }
                title={u.is_super_admin ? "Remove super admin access?" : "Grant super admin access?"}
                description="Super admins can see and manage every company and order."
                confirmLabel="Confirm"
                onConfirm={() => setUserFlagsAction({ userId: u.id, isSuperAdmin: !u.is_super_admin })}
              />
            )}
            {!self && (
              <ConfirmButton
                trigger={
                  <Button size="sm" variant="outline" className={u.is_active ? "text-destructive" : ""}>
                    {u.is_active ? "Disable" : "Enable"}
                  </Button>
                }
                title={u.is_active ? "Disable this user?" : "Enable this user?"}
                description={u.is_active ? "The user can no longer access the platform." : undefined}
                confirmLabel="Confirm"
                destructive={u.is_active}
                onConfirm={() => setUserFlagsAction({ userId: u.id, isActive: !u.is_active })}
              />
            )}
          </div>
        );
      },
    },
  ];
  return <DataTable columns={columns} data={rows} empty={<EmptyState title="No users found" />} />;
}
