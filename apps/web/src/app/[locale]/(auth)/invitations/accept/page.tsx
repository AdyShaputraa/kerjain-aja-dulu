import { getTranslations } from "next-intl/server";
import type { Metadata } from "next";

import { AcceptInvitation } from "@/components/org-settings/accept-invitation";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Invitation");

  return { title: t("title") };
}

export default async function AcceptInvitationPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const params = await searchParams;
  const token = Array.isArray(params.token) ? params.token[0] : params.token;

  return <AcceptInvitation token={token ?? null} />;
}
