import { defineRouting } from "next-intl/routing";

export const locales = ["id", "en"] as const;

export type Locale = (typeof locales)[number];

export const APP_TIME_ZONE = "Asia/Jakarta";

export const routing = defineRouting({
  locales,
  defaultLocale: "id",
  localePrefix: "as-needed",
  localeCookie: {
    name: "KAD_LOCALE",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  },
});
