"use client";

import { useTranslations } from "next-intl";

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

import { Sidebar } from "./sidebar";

interface MobileNavProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function MobileNav({ open, onOpenChange }: MobileNavProps) {
  const t = useTranslations("AppShell");

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        id="mobile-navigation"
        aria-describedby="mobile-navigation-description"
        closeLabel={t("closeNav")}
      >
        <SheetHeader>
          <SheetTitle>{t("mobileNavTitle")}</SheetTitle>
          <SheetDescription id="mobile-navigation-description">
            {t("mobileNavDescription")}
          </SheetDescription>
        </SheetHeader>
        <Sidebar mobile onNavigate={() => onOpenChange(false)} />
      </SheetContent>
    </Sheet>
  );
}

export { MobileNav };
