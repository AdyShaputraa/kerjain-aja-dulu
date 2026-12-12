"use client";

import { useEffect } from "react";

import { useRouter } from "@/i18n/navigation";
import { getSession } from "@/lib/auth/session";

export function useRedirectIfAuthenticated(): void {
  const router = useRouter();

  useEffect(() => {
    let active = true;

    getSession()
      .then((session) => {
        if (active && session) {
          router.replace("/dashboard");
        }
      })
      .catch(() => {
        // The form remains usable when the session probe fails.
      });

    return () => {
      active = false;
    };
  }, [router]);
}
