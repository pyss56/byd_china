#!/usr/bin/env bash
# Backup gitignored BYD China site config (run on NAS, e.g. daily via cron).
set -euo pipefail
HA_CONFIG="${HA_CONFIG:-/volume1/docker/service/homeassist/data}"
SRC="$HA_CONFIG/byd_china_site.json"
DST_DIR="$HA_CONFIG/backup/byd_china_site"
[ -f "$SRC" ] || { echo "skip: $SRC not found"; exit 0; }
mkdir -p "$DST_DIR"
TS="$(date +%Y%m%d_%H%M%S)"
cp -p "$SRC" "$DST_DIR/byd_china_site.json.$TS"
chmod 600 "$DST_DIR/byd_china_site.json.$TS"
# Keep last 10 snapshots
ls -1t "$DST_DIR"/byd_china_site.json.* 2>/dev/null | tail -n +11 | while read -r f; do
  rm -f "$f"
done
echo "backed up $SRC -> $DST_DIR/byd_china_site.json.$TS"
