"use client";

import { useState } from "react";
import { Loader2, Save } from "lucide-react";
import { updateMyCompanyAction, updateMyProfileAction } from "@/features/companies/actions";
import { useAction } from "@/components/shared/use-action";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type CompanyFields = {
  name: string;
  contact_person: string;
  phone: string;
  email: string;
  address_line: string;
  city: string;
  state: string;
  pincode: string;
  gst_number: string;
};

export function CompanyForm({ initial, canEdit }: { initial: CompanyFields; canEdit: boolean }) {
  const [f, setF] = useState(initial);
  const { run, pending } = useAction();
  const field = (key: keyof CompanyFields, label: string, span = false) => (
    <div className={span ? "grid gap-1.5 sm:col-span-2" : "grid gap-1.5"}>
      <Label htmlFor={`p-${key}`}>{label}</Label>
      <Input
        id={`p-${key}`}
        value={f[key]}
        disabled={!canEdit}
        onChange={(e) => setF({ ...f, [key]: e.target.value })}
      />
    </div>
  );
  return (
    <form
      className="grid gap-3 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        void run(() => updateMyCompanyAction(f));
      }}
    >
      {field("name", "Company name", true)}
      {field("contact_person", "Contact person")}
      {field("phone", "Phone")}
      {field("email", "E-mail")}
      {field("gst_number", "GST number")}
      {field("address_line", "Address (used as default pickup / delivery address)", true)}
      {field("city", "City")}
      {field("state", "State")}
      {field("pincode", "PIN code")}
      {canEdit ? (
        <div className="sm:col-span-2">
          <Button type="submit" disabled={pending || f.name.trim().length < 2}>
            {pending ? <Loader2 className="animate-spin" /> : <Save />} Save company
          </Button>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground sm:col-span-2">
          Only the company owner or a manager can edit these details.
        </p>
      )}
    </form>
  );
}

export function UserForm({ initial }: { initial: { fullName: string; phone: string } }) {
  const [f, setF] = useState(initial);
  const { run, pending } = useAction();
  return (
    <form
      className="grid gap-3 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        void run(() => updateMyProfileAction(f));
      }}
    >
      <div className="grid gap-1.5">
        <Label htmlFor="u-name">Your name</Label>
        <Input
          id="u-name"
          value={f.fullName}
          onChange={(e) => setF({ ...f, fullName: e.target.value })}
          maxLength={120}
        />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="u-phone">Phone</Label>
        <Input id="u-phone" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} maxLength={20} />
      </div>
      <div className="sm:col-span-2">
        <Button type="submit" variant="outline" disabled={pending || f.fullName.trim().length < 2}>
          Save my details
        </Button>
      </div>
    </form>
  );
}
