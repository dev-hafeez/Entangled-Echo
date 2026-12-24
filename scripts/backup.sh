#!/usr/bin/env bash
# Snapshot backup of EntangledEcho's local data (storage/ and trained models).
#
#   scripts/backup.sh                 # back up to $BACKUP_DIR (default ~/EntangledEcho-backups)
#   BACKUP_KEEP=14 scripts/backup.sh  # number of snapshots to keep (default 14)
#   scripts/backup.sh --restore <snapshot-dir>   # copy a snapshot back (stop the app first)
#
# Each snapshot is a full, browsable copy, but files unchanged since the previous
# snapshot are hard links, so a daily backup of the ~5 GB of media costs only what changed.
# Point BACKUP_DIR at an external drive or a cloud-synced folder to survive disk failure.
set -euo pipefail

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKUP_DIR="${BACKUP_DIR:-$HOME/EntangledEcho-backups}"
BACKUP_KEEP="${BACKUP_KEEP:-14}"

if [ "${1:-}" = "--restore" ]; then
    SNAP="${2:?usage: backup.sh --restore <snapshot-dir>}"
    [ -d "$SNAP/storage" ] || { echo "Not a snapshot: $SNAP" >&2; exit 1; }
    echo "Restoring $SNAP into $PROJECT_ROOT (current files are overwritten; extra files kept)"
    rsync -a "$SNAP/storage/" "$PROJECT_ROOT/storage/"
    rsync -a "$SNAP/artifacts/" "$PROJECT_ROOT/services/ml/artifacts/"
    echo "Restore complete."
    exit 0
fi

mkdir -p "$BACKUP_DIR"
STAMP="$(date +%Y-%m-%d_%H%M%S)"
DEST="$BACKUP_DIR/$STAMP"
PREV="$(find "$BACKUP_DIR" -mindepth 1 -maxdepth 1 -type d -name '20*' | sort | tail -n 1)"

LINK_STORAGE=()
LINK_ARTIFACTS=()
if [ -n "$PREV" ]; then
    LINK_STORAGE=(--link-dest="$PREV/storage")
    LINK_ARTIFACTS=(--link-dest="$PREV/artifacts")
fi

mkdir -p "$DEST.partial"
# Lock files and the Supabase export (already a one-off backup) are skipped.
rsync -a --delete "${LINK_STORAGE[@]}" \
    --exclude '*.lock' --exclude 'supabase-export/' \
    "$PROJECT_ROOT/storage/" "$DEST.partial/storage/"
rsync -a --delete "${LINK_ARTIFACTS[@]}" \
    "$PROJECT_ROOT/services/ml/artifacts/" "$DEST.partial/artifacts/"
mv "$DEST.partial" "$DEST"   # only complete snapshots get a final name

# Keep the newest $BACKUP_KEEP snapshots; drop leftovers of interrupted runs.
find "$BACKUP_DIR" -mindepth 1 -maxdepth 1 -type d -name '*.partial' -exec rm -rf {} +
find "$BACKUP_DIR" -mindepth 1 -maxdepth 1 -type d -name '20*' | sort | head -n -"$BACKUP_KEEP" | xargs -r rm -rf

echo "Backup written: $DEST"
