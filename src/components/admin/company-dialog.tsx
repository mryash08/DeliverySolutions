"use client";

import { useState, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { upsertCompanyAction } from "@/features/admin/actions";
import { useAction } from "@/components/shared/use-action";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { COMPANY_TYPE_LABEL } from "@/lib/permissions/roles";
import type { CompanyRow } from "@/features/admin/queries";

const EMPTY = {
  name: "",
  company_type: "WINDOW_MAKER",
  status: "ACTIVE",
  contact_person: "",
  phone: "",
  email: "",
  address_line: "",
  city: "",
  state: "",
  pincode: "",
  gst_number: "",
  notes: "",
};

export function CompanyDialog({ company, trigger }: { company?: CompanyRow; trigger: ReactNode }) {
  const [open, setOpen] = useState(false);
  const initial = company
    ? Object.fromEntries(Object.keys(EMPTY).map((k) => [k, String((company as Record<string, unknown>)[k] ?? "")]))
    : EMPTY;
  const [form, setForm] = useState<Record<string, string>>(initial);
  const { run, pending } = useAction();
  const field = (key: string, label: string, props: React.ComponentProps<typeof Input> = {}) => (
    <div className="grid gap-1.5">
      <Label htmlFor={`c-${key}`}>{label}</Label>
      <Input
        id={`c-${key}`}
        value={form[key]}
        onChange={(e) => setForm({ ...form, [key]: e.target.value })}
        {...props}
      />
    </div>
  );
  return (
    <Dialog open={open} onOpenChange={(o) => (setOpen(o), o && setForm(initial))}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{company ? `Edit ${company.name}` : "Add company"}</DialogTitle>
          <DialogDescription>Company details are visible to business partners on orders.</DialogDescription>
        </DialogHeader>
        <div className="grid max-h-[60vh] gap-3 overflow-y-auto pr-1 sm:grid-cols-2">
          <div className="sm:col-span-2">{field("name", "Company name *", { maxLength: 200 })}</div>
          <div className="grid gap-1.5">
            <Label htmlFor="company-di-type">Type *</Label>
            <select
              id="company-di-type"
              className="h-9 rounded-md border border-input bg-white px-2 text-sm disabled:opacity-60"
              value={form.company_type}
              disabled={Boolean(company)}
              onChange={(e) => setForm({ ...form, company_type: e.target.value })}
            >
              {Object.entries(COMPANY_TYPE_LABEL).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </div>
          {!company && (
            <div className="grid gap-1.5">
              <Label htmlFor="company-di-status">Status</Label>
              <select
                id="company-di-status"
                className="h-9 rounded-md border border-input bg-white px-2 text-sm"
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
              >
                <option value="ACTIVE">Active</option>
                <option value="PENDING">Pending approval</option>
              </select>
            </div>
          )}
          {field("contact_person", "Contact person")}
          {field("phone", "Phone", { inputMode: "tel", maxLength: 20 })}
          {field("email", "E-mail", { type: "email" })}
          {field("gst_number", "GST number", { maxLength: 20 })}
          <div className="sm:col-span-2">{field("address_line", "Address")}</div>
          {field("city", "City")}
          {field("state", "State")}
          {field("pincode", "PIN code", { maxLength: 12 })}
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor="company-di-internal-notes">Internal notes</Label>
            <Textarea
              id="company-di-internal-notes"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              rows={2}
              maxLength={1000}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button
            disabled={pending || form.name.trim().length < 2}
            onClick={() =>
              run(() => upsertCompanyAction({ ...form, id: company?.id }), { onSuccess: () => setOpen(false) })
            }
          >
            {pending && <Loader2 className="animate-spin" />} Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
