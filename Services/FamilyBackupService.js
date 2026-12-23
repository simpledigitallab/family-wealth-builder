/**
 * FamilyBackupService.js
 *
 * Frontend helper functions for the Supabase family backup system.
 *
 * IMPORTANT:
 * - Pass an initialized Supabase client into each function.
 * - Never put a Supabase service_role key in an iPhone app.
 * - These functions expect the SQL RPC functions:
 *     public.save_family_backup(jsonb, bigint)
 *     public.restore_family_backup(bigint, bigint)
 */

 /**
  * Save the family's current data to Supabase.
  *
  * @param {object} supabase - Initialized Supabase client.
  * @param {object} familyBackup - JSON-serializable family data.
  * @param {number|null} expectedVersion - null for first backup;
  *        otherwise the current version last received from Supabase.
  * @returns {Promise<number>} The saved/current backup version.
  */
export async function saveFamilyBackup(
  supabase,
  familyBackup,
  expectedVersion
) {
  if (!supabase) {
    throw new Error("A Supabase client is required.");
  }

  if (
    familyBackup === null ||
    typeof familyBackup !== "object" ||
    Array.isArray(familyBackup)
  ) {
    throw new Error("Family backup must be a JSON object.");
  }

  if (
    expectedVersion !== null &&
    (!Number.isSafeInteger(expectedVersion) || expectedVersion < 1)
  ) {
    throw new Error("Expected version must be null or a positive integer.");
  }

  const { data, error } = await supabase.rpc("save_family_backup", {
    p_payload: familyBackup,
    p_expected_version: expectedVersion,
  });

  if (error) {
    // A version conflict means another device may have saved newer data.
    // Refresh the current backup/version before asking the user to retry.
    throw new Error(`Backup failed: ${error.message}`);
  }

  if (!Number.isSafeInteger(data) || data < 1) {
    throw new Error("Supabase returned an unexpected backup version.");
  }

  return data;
}


/**
 * Restore a previously saved version.
 *
 * @param {object} supabase - Initialized Supabase client.
 * @param {number} backupVersion - Historical version to restore.
 * @param {number} expectedCurrentVersion - Current version shown by the app.
 * @returns {Promise<number>} New version created by the restoration.
 */
export async function restoreFamilyBackup(
  supabase,
  backupVersion,
  expectedCurrentVersion
) {
  if (!supabase) {
    throw new Error("A Supabase client is required.");
  }

  if (!Number.isSafeInteger(backupVersion) || backupVersion < 1) {
    throw new Error("Backup version must be a positive integer.");
  }

  if (
    !Number.isSafeInteger(expectedCurrentVersion) ||
    expectedCurrentVersion < 1
  ) {
    throw new Error("Expected current version must be a positive integer.");
  }

  const { data, error } = await supabase.rpc("restore_family_backup", {
    p_backup_version: backupVersion,
    p_expected_current_version: expectedCurrentVersion,
  });

  if (error) {
    throw new Error(`Restore failed: ${error.message}`);
  }

  if (!Number.isSafeInteger(data) || data < 1) {
    throw new Error("Supabase returned an unexpected restored version.");
  }

  return data;
}


/**
 * Get the current backup metadata and payload for the signed-in user.
 * RLS limits the result to the authenticated user's own row.
 *
 * @returns {Promise<object|null>} Current backup row, or null if none exists.
 */
export async function getCurrentFamilyBackup(supabase) {
  if (!supabase) {
    throw new Error("A Supabase client is required.");
  }

  const { data, error } = await supabase
    .from("family_backups")
    .select("payload, backup_version, created_at, updated_at")
    .maybeSingle();

  if (error) {
    throw new Error(`Could not retrieve current backup: ${error.message}`);
  }

  return data;
}


/**
 * List historical backup versions for the signed-in user, newest save first.
 * Payloads are omitted by default to keep the history listing lightweight.
 *
 * @returns {Promise<Array>} Historical version metadata.
 */
export async function getFamilyBackupHistory(supabase) {
  if (!supabase) {
    throw new Error("A Supabase client is required.");
  }

  const { data, error } = await supabase
    .from("family_backup_versions")
    .select("backup_version, saved_at, operation, restored_from_version")
    .order("saved_at", { ascending: false });

  if (error) {
    throw new Error(`Could not retrieve backup history: ${error.message}`);
  }

  return data ?? [];
}


/**
 * Retrieve the contents of one historical version.
 * RLS limits access to the signed-in user's own history.
 */
export async function getFamilyBackupVersion(supabase, backupVersion) {
  if (!supabase) {
    throw new Error("A Supabase client is required.");
  }

  if (!Number.isSafeInteger(backupVersion) || backupVersion < 1) {
    throw new Error("Backup version must be a positive integer.");
  }

  const { data, error } = await supabase
    .from("family_backup_versions")
    .select("payload, backup_version, saved_at, operation, restored_from_version")
    .eq("backup_version", backupVersion)
    .maybeSingle();

  if (error) {
    throw new Error(`Could not retrieve backup version: ${error.message}`);
  }

  return data;
}
