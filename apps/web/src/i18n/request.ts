import { notFound } from "next/navigation";
import * as rootParams from "next/root-params";
import { hasLocale } from "next-intl";
import { getRequestConfig } from "next-intl/server";

import enMessages from "../../messages/en.json";
import idMessages from "../../messages/id.json";

import { routing } from "./routing";

const messages = {
  id: idMessages,
  en: enMessages,
};

export default getRequestConfig(async ({ locale }) => {
  let resolvedLocale = locale;

  if (!resolvedLocale) {
    resolvedLocale = await rootParams.locale();
  }

  if (!hasLocale(routing.locales, resolvedLocale)) {
    notFound();
  }

  return {
    locale: resolvedLocale,
    messages: messages[resolvedLocale],
  };
});
