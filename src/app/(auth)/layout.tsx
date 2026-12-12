import { Brand } from "@/components/layout/brand";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh flex-col bg-gradient-to-b from-slate-50 to-blue-50/60">
      <div className="mx-auto flex w-full max-w-5xl items-center px-5 py-5">
        <Brand dark />
      </div>
      <div className="flex flex-1 items-start justify-center px-4 pt-4 pb-12 sm:pt-10">{children}</div>
    </div>
  );
}
