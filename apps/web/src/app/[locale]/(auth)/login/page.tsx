import { getTranslations } from "next-intl/server";
import type { Metadata } from "next";

import { LoginForm } from "@/components/auth/login-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Auth");

  return { title: t("meta.login") };
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[]; error?: string | string[] }>;
}) {
  const params = await searchParams;
  const nextPath = Array.isArray(params.next) ? params.next[0] : params.next;
  const errorCode = Array.isArray(params.error) ? params.error[0] : params.error;

  return <LoginForm nextPath={nextPath ?? null} errorCode={errorCode ?? null} />;
}
