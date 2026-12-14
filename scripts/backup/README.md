# Backup scripts

- `backup.sh` — PostgreSQL custom-format dump, optional AES-256 encryption, manifest,
  checksum, and retention.
- `restore.sh` — checksum verification, restore into an empty database, manifest
  verification.
- `verify.sh` — compares row counts and ID checksums for the key tables.

Quick start:

```bash
export DATABASE_URL='postgresql://user:pass@host:5432/kerjain'
export BACKUP_DIR='/var/backups/kerjain'
export BACKUP_ENCRYPTION_PASSPHRASE_FILE='/run/secrets/kad-backup-passphrase'
sh scripts/backup/backup.sh
```

Use PostgreSQL client binaries with the same major version as the server. Override
`PG_DUMP`, `PG_RESTORE`, and `PSQL` when multiple client versions are installed.

Full documentation, RPO/RTO, drill results, and failure modes:
[docs/operations/backup-restore.md](../../docs/operations/backup-restore.md).
