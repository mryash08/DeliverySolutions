import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center justify-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap shrink-0 [&>svg]:size-3",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary text-primary-foreground",
        secondary: "border-transparent bg-secondary text-secondary-foreground",
        outline: "text-foreground",
        gray: "border-slate-200 bg-slate-100 text-slate-700",
        blue: "border-blue-200 bg-blue-50 text-blue-800",
        indigo: "border-indigo-200 bg-indigo-50 text-indigo-800",
        amber: "border-amber-200 bg-amber-50 text-amber-800",
        orange: "border-orange-200 bg-orange-50 text-orange-800",
        green: "border-emerald-200 bg-emerald-50 text-emerald-800",
        red: "border-red-200 bg-red-50 text-red-800",
        purple: "border-violet-200 bg-violet-50 text-violet-800",
        cyan: "border-cyan-200 bg-cyan-50 text-cyan-800",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

export type BadgeVariant = NonNullable<VariantProps<typeof badgeVariants>["variant"]>;

function Badge({ className, variant, ...props }: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
