"use client";

import { useState } from "react";
import { Loader2, Send } from "lucide-react";
import { broadcastAction } from "@/features/admin/actions";
import { useAction } from "@/components/shared/use-action";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { COMPANY_TYPE_LABEL } from "@/lib/permissions/roles";

export function BroadcastForm({ companies }: { companies: { id: string; name: string }[] }) {
  const [f, setF] = useState({ title: "", body: "", companyType: "", companyId: "" });
  const { run, pending } = useAction();
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        void run(() => broadcastAction(f), {
          onSuccess: () => setF({ title: "", body: "", companyType: "", companyId: "" }),
        });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="broadcast--send-to-company-type">Send to company type</Label>
          <select
            id="broadcast--send-to-company-type"
            className="h-9 rounded-md border border-input bg-white px-2 text-sm"
            value={f.companyType}
            onChange={(e) => setF({ ...f, companyType: e.target.value, companyId: "" })}
          >
            <option value="">All active companies</option>
            {Object.entries(COMPANY_TYPE_LABEL).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="broadcast--or-a-single-company">Or a single company</Label>
          <select
            id="broadcast--or-a-single-company"
            className="h-9 rounded-md border border-input bg-white px-2 text-sm"
            value={f.companyId}
            onChange={(e) => setF({ ...f, companyId: e.target.value, companyType: "" })}
          >
            <option value="">—</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="broadcast--title">Title *</Label>
        <Input
          id="broadcast--title"
          value={f.title}
          onChange={(e) => setF({ ...f, title: e.target.value })}
          maxLength={200}
        />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="broadcast--message">Message</Label>
        <Textarea
          id="broadcast--message"
          value={f.body}
          onChange={(e) => setF({ ...f, body: e.target.value })}
          rows={3}
          maxLength={2000}
        />
      </div>
      <div>
        <Button type="submit" disabled={pending || !f.title.trim()}>
          {pending ? <Loader2 className="animate-spin" /> : <Send />} Send notification
        </Button>
      </div>
    </form>
  );
}
