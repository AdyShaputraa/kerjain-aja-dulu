import { getTranslations } from "next-intl/server";
import type { Metadata } from "next";

import { AuthCallback } from "@/components/auth/auth-callback";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Auth");

  return { title: t("meta.callback") };
}

export default function AuthCallbackPage() {
  return <AuthCallback />;
}
