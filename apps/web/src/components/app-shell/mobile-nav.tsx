"use client";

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
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent id="mobile-navigation" aria-describedby="mobile-navigation-description">
        <SheetHeader>
          <SheetTitle>Navigasi</SheetTitle>
          <SheetDescription id="mobile-navigation-description">
            Menu utama aplikasi untuk layar kecil.
          </SheetDescription>
        </SheetHeader>
        <Sidebar mobile onNavigate={() => onOpenChange(false)} />
      </SheetContent>
    </Sheet>
  );
}

export { MobileNav };
