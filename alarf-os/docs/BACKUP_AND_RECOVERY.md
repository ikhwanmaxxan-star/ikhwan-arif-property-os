# Backup and recovery

## What exists
| Copy | Holds | Can rebuild the system |
|---|---|---|
| Settings > **Full backup** | Every record and every stored file in one ZIP, with a checksum for each file | Yes, with `scripts/restore.mjs` |
| Settings > Excel copy | Every record, readable | No |
| Project > Back up files, Finance > Receipts | The files of one project or year | No |
| Database provider | The free plan has **no** automatic daily backup | No |

The full backup does not hold the sign-in password, registered phones, or message keys. Phones are registered again after a recovery.

## Routine
1. Each week, and before every change to the database, open Settings and press **Download full backup**. Keep the page open until it finishes.
2. A name that ends in `INCOMPLETE` means a file could not be collected. Make it again.
3. Keep at least the last four in a private place away from the device, such as an encrypted drive. They hold bank, staff and owner details. **Never put one in this repository, which is public.** `.gitignore` refuses the usual names.
4. The Reminders page asks for a new backup after seven days.

Very large projects: the browser holds the whole ZIP in memory. On a phone, use a computer if it fails, or **Leave out videos** and save the videos from each project.

## Check a backup
```
node --experimental-strip-types scripts/restore.mjs BACKUP.zip --check
```
It compares the number of records and the checksum of every file, and changes nothing.

## Recover after a loss
1. Create a new, empty Supabase project and run every file in `supabase/migrations`, in order.
2. Start the app against it and create the owner's account.
3. Set these in the terminal only, never in a file here: `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_KEY` (publishable), `OWNER_EMAIL`, `OWNER_PASSWORD`.
4. Run `node --experimental-strip-types scripts/restore.mjs BACKUP.zip`.
5. The script puts back files, then all records in one transaction, then compares every count and checksum. It refuses a database that already has records, so it cannot overwrite live data.
6. Point the app's environment at the new project, set the address of the nightly message again (`private.push`), and register the phone.

If only files were lost, or one record was damaged, restore into a separate project and copy the item back by hand.

## Database only, for a technical person
`pg_dump "$DATABASE_URL" --schema=public --schema=private -Fc -f al-arf.dump`, restored with `pg_restore`. The tool must be the same major version as the database (17). It leaves out stored files. The file is private, and `*.dump` is ignored by git.

## Tested
`tests/restore.mjs` works on the local database only. It makes a backup in the browser, wipes the database, creates a new account, restores, and compares the content of every table, the project totals and every file. It also checks that a damaged backup and a database with records are refused. It has not been run against the hosted service, because that needs a second project.
