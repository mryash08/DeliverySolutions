"use client";

import Link from "next/link";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { requestPasswordResetAction } from "@/features/auth/actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  return (
    <Card className="w-full max-w-sm">
      <CardHeader className="flex-col">
        <CardTitle className="text-xl">Reset password</CardTitle>
        <CardDescription>We will e-mail you a link to choose a new password.</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="grid gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setPending(true);
            const result = await requestPasswordResetAction({ email });
            setPending(false);
            setMessage(
              result.ok
                ? { ok: true, text: result.message ?? "Check your e-mail." }
                : { ok: false, text: result.error },
            );
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor="email">E-mail</Label>
            <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          {message && (
            <p
              className={
                message.ok
                  ? "rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800"
                  : "rounded-md bg-red-50 px-3 py-2 text-sm text-red-700"
              }
            >
              {message.text}
            </p>
          )}
          <Button type="submit" disabled={pending}>
            {pending && <Loader2 className="animate-spin" />}
            Send reset link
          </Button>
          <Link href="/login" className="text-center text-sm text-primary hover:underline">
            Back to sign in
          </Link>
        </form>
      </CardContent>
    </Card>
  );
}
