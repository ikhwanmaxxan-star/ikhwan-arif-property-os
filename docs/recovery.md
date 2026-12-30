# Recovering HartaOS records and photos

## Make a copy

1. Ask each member to switch to Live Mode and pause edits, imports and photo uploads. The browser reads tables in sequence. Changes during the export can produce an inconsistent snapshot.
2. In Settings → Backup, choose **ZIP with photos** on a computer with sufficient memory and disk space. **Download backup** keeps the existing records-only JSON format. The ZIP is assembled in browser memory and may be too large for a phone. If an expected photo is missing, the ZIP export stops. Save the JSON separately while investigating.
3. Keep the files in private, encrypted storage. They contain phone numbers, messages and property details. Keep the last verified backup until its replacement passes a recovery drill.
4. In the project folder, run `python3 scripts/check-backup.py backup.zip` with Python 3.10 or newer. The offline check reads the ZIP, compares the record count and file inventory, and requires both files for each registered photo. It cannot detect a file that was already missing from an unregistered submission before export.
5. Extract the verified archive into an empty private folder. It contains records.json, files.json and any photos under property-images. Photos awaiting manual review are under the user's submissions folder. For accepted submissions, open the remaining files on Agent Submissions and save them before deleting the record.

Each export covers one user's visible data. Keep independent database and object-storage backups for whole-project recovery. The app export omits credentials, invitations, bot setup, link keys, Assistant settings, derived valuations, shared market data and generated notices. Restore service connections separately.

## Rehearse in an isolated project

Apply the same migrations and create the matching owner or member account first. Stop writers and integrations. Confirm the destination project, user ID and role. Use only your own trusted backup. The destination profile preferences will be updated, while the account ID, email, role and timestamps stay with that account.

Use Node 24.2 or newer and psql. The SQL needs a database administrator with permission to set the transaction's replication role. Keep the SQL file private. Set STAGING_DB_URL and TARGET_USER_ID in your local shell before running these commands.

```bash
umask 077
node scripts/restore-backup.mjs records.json "$TARGET_USER_ID" > restore.sql &&
  psql -X "$STAGING_DB_URL" -v ON_ERROR_STOP=1 -f restore.sql
```

The script locks the affected tables during replay. It suppresses normal history triggers, compares stored rows with the backup, then checks foreign keys before commit. Missing accounts, incompatible rows, duplicate unique codes and broken links stop the transaction. Replaying identical rows is safe. If a conflict appears, preserve both copies and reconcile the IDs and related rows in staging. Never ignore an error to continue an import. Database sequence counters can advance independently of a transaction rollback.

## Restore media separately

The SQL restores database references only. In the private Supabase Storage bucket **property-images**, copy the contents of the archived user folder into the destination user's UUID folder. Preserve every relative path, including submissions and .thumb.jpg files. Do not nest another property-images folder inside the bucket. When IDs differ, only the first folder name changes. Avoid overwriting existing objects. Compare names, sizes and counts against files.json and check originals and thumbnails in the app.

Before reconnecting integrations, compare record counts per table with records.json, open several leads with notes, inspect attached photos, and verify scheduled tasks. Repeat the restore on the same staging copy to check for duplicates. For a failure drill, use a disposable copy with a different lead using the same code, then a separate copy with a note pointing to a missing lead. Both operations must fail and leave the original records unchanged. Retain a separate rollback copy and record the recovery time before considering a live restore.
