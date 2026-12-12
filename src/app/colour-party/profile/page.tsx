import type { Metadata } from "next";
import { ProfilePage } from "@/components/profile/profile-page";
import { requireRole } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Company profile" };

export default async function Page() {
  const session = await requireRole("COLOUR_PARTY");
  return <ProfilePage session={session} />;
}
