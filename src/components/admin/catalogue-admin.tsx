"use client";

import { useState } from "react";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  deleteCatalogueEntryAction,
  setMappingAction,
  upsertSectionAction,
  upsertSizeAction,
} from "@/features/admin/actions";
import type { CatalogueAdmin } from "@/features/admin/queries";
import { ConfirmButton } from "@/components/shared/confirm-button";
import { useAction } from "@/components/shared/use-action";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatNumber } from "@/lib/utils/format";
import { useRouter } from "next/navigation";

type Section = CatalogueAdmin["sections"][number];
type Size = CatalogueAdmin["sizes"][number];

export function CatalogueAdminView({ data }: { data: CatalogueAdmin }) {
  const demoCount = data.sections.filter((s) => s.is_demo).length + data.sizes.filter((z) => z.is_demo).length;
  return (
    <div className="grid gap-5">
      {demoCount > 0 && (
        <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {demoCount} catalogue entries are <strong>DEMO</strong> placeholders from the seed data. Replace them with
          your real item names and sizes (edit, or deactivate and add new ones) before going live.
        </p>
      )}
      <div className="grid gap-5 lg:grid-cols-2">
        <SectionsCard sections={data.sections} />
        <SizesCard sizes={data.sizes} />
      </div>
      <MappingMatrix data={data} />
    </div>
  );
}

function SectionsCard({ sections }: { sections: Section[] }) {
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Items (sections)</CardTitle>
          <CardDescription>{sections.length} item(s)</CardDescription>
        </div>
        <SectionDialog
          trigger={
            <Button size="sm">
              <Plus /> Add item
            </Button>
          }
        />
      </CardHeader>
      <CardContent>
        <ul className="divide-y rounded-md border">
          {sections.map((s) => (
            <li key={s.id} className="flex items-center gap-2 px-3 py-2 text-sm">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5 font-medium">
                  {s.name}
                  {s.is_demo && <Badge variant="amber">DEMO</Badge>}
                  {!s.is_active && <Badge variant="gray">inactive</Badge>}
                </div>
                <div className="text-xs text-muted-foreground">
                  {[s.code, s.description].filter(Boolean).join(" · ") || "—"}
                </div>
              </div>
              <SectionDialog
                section={s}
                trigger={
                  <Button size="icon-sm" variant="ghost" title="Edit">
                    <Pencil />
                  </Button>
                }
              />
              <ConfirmButton
                trigger={
                  <Button size="icon-sm" variant="ghost" className="text-destructive" title="Delete">
                    <Trash2 />
                  </Button>
                }
                title={`Delete ${s.name}?`}
                description="Only items never used on an order can be deleted. Otherwise deactivate it."
                confirmLabel="Delete"
                destructive
                onConfirm={() => deleteCatalogueEntryAction({ kind: "section", id: s.id })}
              />
            </li>
          ))}
          {!sections.length && <li className="px-3 py-4 text-sm text-muted-foreground">No items yet.</li>}
        </ul>
      </CardContent>
    </Card>
  );
}

function SectionDialog({ section, trigger }: { section?: Section; trigger: React.ReactElement }) {
  const [open, setOpen] = useState(false);
  const init = () => ({
    name: section?.name ?? "",
    code: section?.code ?? "",
    description: section?.description ?? "",
    sort_order: String(section?.sort_order ?? 0),
    is_active: section?.is_active ?? true,
  });
  const [f, setF] = useState(init);
  const { run, pending } = useAction();
  return (
    <>
      <span onClick={() => (setF(init()), setOpen(true))}>{trigger}</span>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{section ? "Edit item" : "Add item"}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor="catalogue--item-name">Item name *</Label>
              <Input
                id="catalogue--item-name"
                value={f.name}
                onChange={(e) => setF({ ...f, name: e.target.value })}
                maxLength={120}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="catalogue--code">Code</Label>
              <Input
                id="catalogue--code"
                value={f.code}
                onChange={(e) => setF({ ...f, code: e.target.value })}
                maxLength={40}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="catalogue--sort-order">Sort order</Label>
              <Input
                id="catalogue--sort-order"
                inputMode="numeric"
                value={f.sort_order}
                onChange={(e) => setF({ ...f, sort_order: e.target.value.replace(/\D/g, "") })}
              />
            </div>
            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor="catalogue--description">Description</Label>
              <Input
                id="catalogue--description"
                value={f.description}
                onChange={(e) => setF({ ...f, description: e.target.value })}
                maxLength={500}
              />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4 accent-primary"
                checked={f.is_active}
                onChange={(e) => setF({ ...f, is_active: e.target.checked })}
              />
              Active (available for new orders)
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={pending || !f.name.trim()}
              onClick={() =>
                run(() => upsertSectionAction({ ...f, id: section?.id }), { onSuccess: () => setOpen(false) })
              }
            >
              {pending && <Loader2 className="animate-spin" />} Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function SizesCard({ sizes }: { sizes: Size[] }) {
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Sizes (mm)</CardTitle>
          <CardDescription>{sizes.length} size(s)</CardDescription>
        </div>
        <SizeDialog
          trigger={
            <Button size="sm">
              <Plus /> Add size
            </Button>
          }
        />
      </CardHeader>
      <CardContent>
        <ul className="divide-y rounded-md border">
          {sizes.map((z) => (
            <li key={z.id} className="flex items-center gap-2 px-3 py-2 text-sm">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5 font-medium">
                  {formatNumber(z.size_mm)} mm
                  {z.is_demo && <Badge variant="amber">DEMO</Badge>}
                  {!z.is_active && <Badge variant="gray">inactive</Badge>}
                </div>
                {z.label && <div className="text-xs text-muted-foreground">{z.label}</div>}
              </div>
              <SizeDialog
                size={z}
                trigger={
                  <Button size="icon-sm" variant="ghost" title="Edit">
                    <Pencil />
                  </Button>
                }
              />
              <ConfirmButton
                trigger={
                  <Button size="icon-sm" variant="ghost" className="text-destructive" title="Delete">
                    <Trash2 />
                  </Button>
                }
                title={`Delete ${z.size_mm} mm?`}
                description="Only sizes never used on an order can be deleted. Otherwise deactivate it."
                confirmLabel="Delete"
                destructive
                onConfirm={() => deleteCatalogueEntryAction({ kind: "size", id: z.id })}
              />
            </li>
          ))}
          {!sizes.length && <li className="px-3 py-4 text-sm text-muted-foreground">No sizes yet.</li>}
        </ul>
      </CardContent>
    </Card>
  );
}

function SizeDialog({ size, trigger }: { size?: Size; trigger: React.ReactElement }) {
  const [open, setOpen] = useState(false);
  const init = () => ({
    size_mm: size ? String(size.size_mm) : "",
    label: size?.label ?? "",
    sort_order: String(size?.sort_order ?? 0),
    is_active: size?.is_active ?? true,
  });
  const [f, setF] = useState(init);
  const { run, pending } = useAction();
  return (
    <>
      <span onClick={() => (setF(init()), setOpen(true))}>{trigger}</span>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{size ? "Edit size" : "Add size"}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="catalogue--size-mm">Size (mm) *</Label>
              <Input
                id="catalogue--size-mm"
                inputMode="decimal"
                value={f.size_mm}
                onChange={(e) => setF({ ...f, size_mm: e.target.value.replace(/[^0-9.]/g, "") })}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="catalogue--sort-order-2">Sort order</Label>
              <Input
                id="catalogue--sort-order-2"
                inputMode="numeric"
                value={f.sort_order}
                onChange={(e) => setF({ ...f, sort_order: e.target.value.replace(/\D/g, "") })}
              />
            </div>
            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor="catalogue--label">Label</Label>
              <Input
                id="catalogue--label"
                value={f.label}
                onChange={(e) => setF({ ...f, label: e.target.value })}
                maxLength={60}
              />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4 accent-primary"
                checked={f.is_active}
                onChange={(e) => setF({ ...f, is_active: e.target.checked })}
              />
              Active
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={pending || !(Number(f.size_mm) > 0)}
              onClick={() => run(() => upsertSizeAction({ ...f, id: size?.id }), { onSuccess: () => setOpen(false) })}
            >
              {pending && <Loader2 className="animate-spin" />} Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function MappingMatrix({ data }: { data: CatalogueAdmin }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const enabled = new Set(data.mapping.filter((m) => m.is_active).map((m) => `${m.section_id}:${m.size_id}`));
  async function toggle(sectionId: string, sizeId: string, value: boolean) {
    const key = `${sectionId}:${sizeId}`;
    setBusy(key);
    const res = await setMappingAction({ sectionId, sizeId, enabled: value });
    setBusy(null);
    if (!res.ok) toast.error(res.error);
    else router.refresh();
  }
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Item × size availability</CardTitle>
          <CardDescription>
            Only ticked combinations can be entered on orders. Changes save immediately.
          </CardDescription>
        </div>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <table className="text-sm">
          <thead>
            <tr>
              <th className="sticky left-0 bg-card py-2 pr-4 text-left text-xs text-muted-foreground uppercase">
                Item
              </th>
              {data.sizes.map((z) => (
                <th key={z.id} className="px-2 py-2 text-center text-xs font-medium whitespace-nowrap">
                  {formatNumber(z.size_mm)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.sections.map((s) => (
              <tr key={s.id} className="border-t">
                <td className="sticky left-0 bg-card py-1.5 pr-4 whitespace-nowrap">{s.name}</td>
                {data.sizes.map((z) => {
                  const key = `${s.id}:${z.id}`;
                  return (
                    <td key={z.id} className="px-2 py-1.5 text-center">
                      {busy === key ? (
                        <Loader2 className="mx-auto size-4 animate-spin" />
                      ) : (
                        <input
                          type="checkbox"
                          aria-label={`${s.name} ${z.size_mm} mm`}
                          className="size-4 accent-primary"
                          checked={enabled.has(key)}
                          disabled={busy !== null}
                          onChange={(e) => void toggle(s.id, z.id, e.target.checked)}
                        />
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}
