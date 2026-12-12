import { getTranslations } from "next-intl/server";
import type { Metadata } from "next";

import { VerifyEmail } from "@/components/auth/verify-email";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Auth");

  return { title: t("meta.verify") };
}

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const params = await searchParams;
  const token = Array.isArray(params.token) ? params.token[0] : params.token;

  return <VerifyEmail token={token ?? null} />;
}
