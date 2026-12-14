# Observability dan Alerting

Stack observability terdiri dari tiga bagian:

1. **Sentry** untuk error, release, dan performance alert.
2. **Prometheus** untuk metrik API dan dependency.
3. **Grafana** untuk dashboard operasional.

Dashboard lokal disediakan di `docker-compose.observability.yml`; konfigurasi Sentry
diterapkan dari `docs/observability/sentry-alerts.json` dengan script idempoten.

## Metrik API

Endpoint: `GET /api/v1/metrics` (Prometheus text format).

- Disabled (404 `METRICS_DISABLED`) bila `METRICS_TOKEN` kosong.
- Wajib header `Authorization: Bearer <METRICS_TOKEN>`; token salah menghasilkan 401
  `METRICS_UNAUTHORIZED`.
- Metrik utama:
  - `kad_http_requests_total{method,route,status}`
  - `kad_http_request_duration_seconds_bucket{method,route,status}`
  - `kad_dependency_up{dependency="database"|"redis"}`
  - `kad_queue_depth{queue}`
  - `kad_queue_failures_total{queue}`
  - `kad_node_*` (default Node.js metrics)

Verifikasi:

```bash
export METRICS_TOKEN="$(openssl rand -hex 32)"
# jalankan API dengan token yang sama
curl -fsS -H "Authorization: Bearer $METRICS_TOKEN" http://localhost:4000/api/v1/metrics \
  | grep -E 'kad_http_requests_total|kad_dependency_up'
```

### Menjalankan Prometheus dan Grafana

```bash
cp docker/observability/metrics-token.example docker/observability/metrics-token
printf '%s' "$METRICS_TOKEN" > docker/observability/metrics-token
docker compose -f docker-compose.observability.yml up -d
```

- Prometheus: http://localhost:9090 (target `kad-api` harus `UP`).
- Grafana: http://localhost:3001 (default `admin`/`admin`, ganti
  `GRAFANA_ADMIN_PASSWORD`).
- Dashboard **Kerjain Aja Dulu — API observability** di folder
  **Kerjain Aja Dulu** memuat request rate, error rate 5xx, p95 latency, queue
  depth, queue failures, dependency health, dan top routes.

Untuk API di host lain, ubah target di `docker/observability/prometheus.yml`.
Jangan commit `docker/observability/metrics-token`.

## Sentry

### Alert yang dikonfigurasi

| Alert                          | Ambang                            | Severity | Escalation                     |
| ------------------------------ | --------------------------------- | -------- | ------------------------------ |
| KAD API high error volume      | 100 event warning+ dalam 5 menit  | P1       | On-call engineer → owner       |
| KAD new error issue            | Issue baru pertama kali terlihat  | P3       | Ticket mingguan                |
| KAD background job failures    | 5 kegagalan job dalam 10 menit    | P1       | On-call engineer + queue owner |
| KAD API error rate above 5%    | `failure_rate()` > 5% selama 5m   | P1       | On-call engineer               |
| KAD API p95 latency above 500m | p95 HTTP transaction > 500ms 5m   | P2       | On-call engineer (jam kerja)   |
| KAD release error regression   | 50 error pada `release:latest` 5m | P1       | Release owner → rollback       |

P95 latency Sentry memerlukan tracing:

```bash
SENTRY_TRACES_SAMPLE_RATE=0.1
```

Sentry hanya menerima event bila `SENTRY_DSN` diisi. Alert dikirim ke owner issue
atau tim yang ditentukan di `SENTRY_TEAM`. On-call 24/7 berada di luar cakupan epic;
di luar jam kerja, P1 ditangani owner repo setelah notifikasi.

### Menerapkan alert (idempoten)

```bash
export SENTRY_AUTH_TOKEN='sntrys_...'   # scope project:write, org:write
export SENTRY_ORG='your-org'
export SENTRY_PROJECT='kad-api'
export SENTRY_TEAM='platform'           # slug tim Sentry
pnpm --filter @kad/api obs:sentry-alerts
```

- Script membaca `docs/observability/sentry-alerts.json`.
- Alert dicocokkan berdasarkan `name`: name yang sudah ada di-update, name baru
  dibuat. Jalankan berulang kali dengan aman.
- `DRY_RUN=1` mencetak plan tanpa memanggil Sentry.
- `SENTRY_BASE_URL` dapat diarahkan ke Sentry self-hosted
  (`https://sentry.example.com/api/0`).
- Bila API Sentry menolak payload (misalnya nama tim/owner berbeda di akun Anda),
  script berhenti dengan status non-zero dan menampilkan respons singkat. Perbaiki
  plan atau sesuaikan di UI Sentry; jangan menaruh token di plan.

### Job failure

`createJobQueue` mengirim exception worker ke Sentry dengan tag `queue` dan `jobId`.
Gunakan tag `queue` pada issue alert untuk memisahkan kegagalan email, automation,
privacy, dan reports.

## Ambang dan Escalation

| Sinyal                                  | Aksi                                                      |
| --------------------------------------- | --------------------------------------------------------- |
| Error rate >5% atau error volume P1     | Cek release terakhir, rollback bila mulai setelah deploy. |
| p95 >500ms 5 menit                      | Cek dashboard (DB/Redis/queue), lihat runbook performa.   |
| `kad_dependency_up` = 0                 | Ikuti runbook database/Redis; readiness akan 503.         |
| Queue depth naik >1.000 selama 10 menit | Cek worker, Redis, dan retry; lihat runbook queue.        |
| Queue failures >5/10 menit              | Cek log `job_queue.failed`; hentikan enqueue bila perlu.  |
| Release regression                      | Rollback ke image sebelumnya; catat di postmortem.        |

Grafana tidak menggantikan alert: panel membantu diagnosis, sedangkan Sentry
mengirim notifikasi. Hubungkan Sentry ke email/Slack/PagerDuty sesuai kebijakan
organisasi.

## Failure Mode

| Gejala                      | Penyebab / tindakan                                           |
| --------------------------- | ------------------------------------------------------------- |
| `/api/v1/metrics` 404       | `METRICS_TOKEN` kosong; set env dan restart API.              |
| `/api/v1/metrics` 401       | Bearer token salah; samakan dengan file `metrics-token`.      |
| Prometheus target DOWN      | API tidak berjalan, token salah, atau target host salah.      |
| `kad_dependency_up` 0       | Dependency benar-benar down; readiness juga 503.              |
| Sentry alert tidak terkirim | DSN kosong, tracing 0 untuk p95, atau tim/owner belum diatur. |
| Script Sentry gagal 401/403 | Token tidak punya scope `project:write`/`org:write`.          |
