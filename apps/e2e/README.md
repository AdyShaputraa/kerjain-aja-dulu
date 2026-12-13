# E2E Tests

Playwright suite untuk alur kritis. Konfigurasi ada di `playwright.config.ts`; data test memakai organisasi terpisah `kerjain-e2e` yang di-seed oleh `global-setup.ts`.

```bash
# Sekali per mesin
pnpm --filter @kad/e2e install:browsers

# Dari root repo
pnpm test:e2e
```

Prasyarat: PostgreSQL dan Redis lokal berjalan (`docker compose up -d --wait postgres redis`) dan `apps/api/.env` berisi secret yang valid. Script root membangun `@kad/shared` dan `@kad/ui` lebih dulu; global setup menjalankan migrasi lalu reset + seed organisasi E2E.

Perintah lain:

```bash
pnpm --filter @kad/e2e test:headed
pnpm --filter @kad/e2e test:ui
pnpm --filter @kad/e2e exec playwright test --grep "critical user journeys"
```

Saat gagal, lihat `playwright-report/` atau jalankan `pnpm --filter @kad/e2e exec playwright show-trace <trace.zip>`. Direktori report, test-results, dan trace di-ignore Git.
