import { render, type RenderOptions, type RenderResult } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactElement, ReactNode } from "react";

import enMessages from "../messages/en.json";
import idMessages from "../messages/id.json";

export const messages = {
  id: idMessages,
  en: enMessages,
} as const;

export type TestLocale = keyof typeof messages;

interface IntlRenderOptions extends RenderOptions {
  locale?: TestLocale;
}

export function renderWithIntl(
  ui: ReactElement,
  { locale = "id", ...options }: IntlRenderOptions = {},
): RenderResult {
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <NextIntlClientProvider locale={locale} messages={messages[locale]}>
        {children}
      </NextIntlClientProvider>
    );
  }

  return render(ui, { wrapper: Wrapper, ...options });
}
