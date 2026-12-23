# Family Backup Frontend Helpers

This folder contains frontend JavaScript helpers for the Supabase family backup
database functions.

## Files

- `FamilyBackupService.js` — save, restore, inspect the current backup, and
  retrieve backup history.

## Requirements

Your Supabase project must already have the SQL backup system installed,
including these RPC functions:

- `save_family_backup(p_payload JSONB, p_expected_version BIGINT)`
- `restore_family_backup(p_backup_version BIGINT, p_expected_current_version BIGINT)`

Your app must also have an initialized Supabase JavaScript client and an
authenticated user session.

Do not include a Supabase `service_role` key in an iPhone app. Use the
publishable/anon key with Supabase Auth; the SQL Row Level Security policies
and RPC permissions enforce user access.

## Example usage

```javascript
import {
  saveFamilyBackup,
  restoreFamilyBackup,
  getCurrentFamilyBackup,
  getFamilyBackupHistory,
} from "./Services/FamilyBackupService";

// `supabase` is your already-initialized Supabase client.
// `familyData` is the complete JSON object your app wants to back up.

// First backup:
const firstVersion = await saveFamilyBackup(
  supabase,
  familyData,
  null
);

// Later backup: use the current version returned by Supabase.
const current = await getCurrentFamilyBackup(supabase);
const nextVersion = await saveFamilyBackup(
  supabase,
  familyData,
  current?.backup_version ?? null
);

// Show history:
const history = await getFamilyBackupHistory(supabase);

// Restore version 2, using the current version as a concurrency check:
const latest = await getCurrentFamilyBackup(supabase);
const restoredAsVersion = await restoreFamilyBackup(
  supabase,
  2,
  latest.backup_version
);

// After successful restore, fetch the current backup again and replace
// the app's local family data with the returned payload.
const restored = await getCurrentFamilyBackup(supabase);
const restoredFamilyData = restored.payload;
```

## Important implementation notes

1. Store the returned backup version in app state after a successful save.
2. If a save or restore fails with a version conflict, fetch the current
   backup again. Do not silently overwrite newer cloud data.
3. After a successful restore, fetch the current backup and update the app's
   local data from `payload`.
4. Ask the user to confirm before restoring an older version because restoring
   replaces the current backup contents (while preserving the old version).
5. These helpers do not implement automatic scheduling, background uploads,
   UI screens, local persistence, or conflict-merging. Those belong in the
   app's architecture.
6. The JavaScript examples assume a modern ES module setup. Adapt the import
   path and module format to your project (React Native, Expo, or another
   frontend framework).
