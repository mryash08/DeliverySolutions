import Link from "next/link";
import { SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-4 text-center">
      <div className="mb-3 rounded-full bg-muted p-3">
        <SearchX className="size-6 text-muted-foreground" />
      </div>
      <h1 className="text-lg font-semibold">Not found</h1>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">
        This page does not exist, or you do not have access to it.
      </p>
      <Button asChild className="mt-4">
        <Link href="/">Back to dashboard</Link>
      </Button>
    </div>
  );
}
