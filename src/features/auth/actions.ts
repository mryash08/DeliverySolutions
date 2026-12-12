"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSiteUrl } from "@/lib/env";
import { fail, fromZod, ok, type ActionResult } from "@/lib/utils/action";
import { forgotPasswordSchema, loginSchema, resetPasswordSchema, signupSchema } from "@/lib/validations/auth";

function safeNext(next: unknown): string {
  return typeof next === "string" && next.startsWith("/") && !next.startsWith("//") ? next : "/";
}

export async function signInAction(input: unknown, next?: string): Promise<ActionResult<{ redirectTo: string }>> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) return fromZod(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    return fail(
      error.code === "email_not_confirmed" ? "Confirm your e-mail address first." : "Invalid e-mail or password.",
    );
  }
  return ok({ redirectTo: safeNext(next) });
}

export async function signUpAction(input: unknown): Promise<ActionResult<{ needsConfirmation: boolean }>> {
  const parsed = signupSchema.safeParse(input);
  if (!parsed.success) return fromZod(parsed.error);
  const v = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: v.email,
    password: v.password,
    options: {
      emailRedirectTo: `${getSiteUrl()}/auth/callback`,
      // Read by the database trigger that creates the PENDING company and owner membership.
      data: {
        full_name: v.fullName,
        phone: v.phone,
        company_name: v.companyName,
        company_type: v.companyType,
        city: v.city,
        address_line: v.addressLine,
      },
    },
  });
  if (error) {
    if (error.code === "user_already_exists") return fail("An account with this e-mail already exists.");
    if (error.code === "weak_password") return fail("Choose a stronger password.");
    return fail(error.message || "Could not create the account.");
  }
  return ok({ needsConfirmation: !data.session });
}

export async function signOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function requestPasswordResetAction(input: unknown): Promise<ActionResult<null>> {
  const parsed = forgotPasswordSchema.safeParse(input);
  if (!parsed.success) return fromZod(parsed.error);
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${getSiteUrl()}/auth/callback?next=/reset-password`,
  });
  // Always succeed so the form cannot be used to discover registered e-mails.
  return ok(null, "If the e-mail is registered, a reset link has been sent.");
}

export async function updatePasswordAction(input: unknown): Promise<ActionResult<null>> {
  const parsed = resetPasswordSchema.safeParse(input);
  if (!parsed.success) return fromZod(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return fail(error.message || "Could not update the password.");
  return ok(null, "Password updated.");
}
