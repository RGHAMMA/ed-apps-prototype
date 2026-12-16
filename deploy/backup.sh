#!/usr/bin/env bash
# Nightly backup of the district database. Run from cron as the edapps user:
#   15 2 * * * /opt/edapps/deploy/backup.sh /var/lib/edapps /var/backups/edapps
# Keeps 14 days. Backups hold student data: keep them on the same encrypted disk or an encrypted target.
set -euo pipefail
DATA_DIR="${1:-/var/lib/edapps}"
OUT_DIR="${2:-/var/backups/edapps}"
mkdir -p "$OUT_DIR"
chmod 700 "$OUT_DIR"
STAMP=$(date +%Y%m%d-%H%M)
sqlite3 "$DATA_DIR/district.db" ".backup '$OUT_DIR/district-$STAMP.db'"
find "$OUT_DIR" -name 'district-*.db' -mtime +14 -delete
