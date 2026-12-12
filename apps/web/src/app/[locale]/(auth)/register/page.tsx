import { getTranslations } from "next-intl/server";
import type { Metadata } from "next";

import { RegisterForm } from "@/components/auth/register-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Auth");

  return { title: t("meta.register") };
}

export default function RegisterPage() {
  return <RegisterForm />;
}
