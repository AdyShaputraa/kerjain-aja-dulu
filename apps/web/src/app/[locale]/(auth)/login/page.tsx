import { getTranslations } from "next-intl/server";
import type { Metadata } from "next";

import { LoginForm } from "@/components/auth/login-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Auth");

  return { title: t("meta.login") };
}

export default function LoginPage() {
  return <LoginForm />;
}
