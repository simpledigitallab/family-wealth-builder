
-- ================================================================
-- FAMILY CLOUD BACKUP SYSTEM
-- Supabase / PostgreSQL
--
-- Features:
--   * Versioned backups on explicit save
--   * Historical backup preservation
--   * Secure backup restoration
--   * Optimistic concurrency protection
--   * Atomic backup operations
--   * Reuse of the lowest available version number after history pruning
--   * Save-time ordering remains chronological when version numbers are reused
--   * Row Level Security
--   * Safe migration from original family_backups table
--   * Restricted application permissions
--
-- Run in your OWN Supabase project using SQL Editor.
-- ================================================================


-- ================================================================
-- SECTION 1: CREATE OR MIGRATE CURRENT BACKUP TABLE
-- ================================================================

CREATE TABLE IF NOT EXISTS public.family_backups (
    user_id UUID PRIMARY KEY
        REFERENCES auth.users(id)
        ON DELETE CASCADE,

    payload JSONB NOT NULL
        CHECK (jsonb_typeof(payload) = 'object'),

    backup_version BIGINT NOT NULL DEFAULT 1,

    created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);


-- Add missing columns when upgrading the original table.

ALTER TABLE public.family_backups
    ADD COLUMN IF NOT EXISTS backup_version BIGINT NOT NULL DEFAULT 1;

ALTER TABLE public.family_backups
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now();

ALTER TABLE public.family_backups
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now();


-- Ensure existing and future records have valid backup versions.

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_constraint
        WHERE conrelid = 'public.family_backups'::regclass
          AND conname = 'family_backups_version_positive'
    ) THEN
        ALTER TABLE public.family_backups
        ADD CONSTRAINT family_backups_version_positive
        CHECK (backup_version > 0);
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_constraint
        WHERE conrelid = 'public.family_backups'::regclass
          AND conname = 'family_backups_payload_object'
    ) THEN
        ALTER TABLE public.family_backups
        ADD CONSTRAINT family_backups_payload_object
        CHECK (jsonb_typeof(payload) = 'object');
    END IF;
END;
$$;


-- ================================================================
-- SECTION 2: CREATE OR MIGRATE HISTORICAL BACKUP TABLE
-- ================================================================

CREATE TABLE IF NOT EXISTS public.family_backup_versions (
    user_id UUID NOT NULL
        REFERENCES auth.users(id)
        ON DELETE CASCADE,

    backup_version BIGINT NOT NULL,

    payload JSONB NOT NULL
        CHECK (jsonb_typeof(payload) = 'object'),

    saved_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),

    operation TEXT NOT NULL DEFAULT 'backup',

    restored_from_version BIGINT,

    PRIMARY KEY (user_id, backup_version),

    CONSTRAINT family_backup_versions_positive
        CHECK (backup_version > 0),

    CONSTRAINT family_backup_versions_operation_valid
        CHECK (operation IN ('backup', 'restore')),

    CONSTRAINT family_backup_versions_restore_valid
        CHECK (
            (operation = 'backup' AND restored_from_version IS NULL)
            OR
            (operation = 'restore' AND restored_from_version > 0)
        )
);


-- Upgrade an existing history table from the previous script.

ALTER TABLE public.family_backup_versions
    ADD COLUMN IF NOT EXISTS operation TEXT NOT NULL DEFAULT 'backup';

ALTER TABLE public.family_backup_versions
    ADD COLUMN IF NOT EXISTS restored_from_version BIGINT;

-- Add missing constraints safely.

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_constraint
        WHERE conrelid = 'public.family_backup_versions'::regclass
          AND conname = 'family_backup_versions_positive'
    ) THEN
        ALTER TABLE public.family_backup_versions
        ADD CONSTRAINT family_backup_versions_positive
        CHECK (backup_version > 0);
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_constraint
        WHERE conrelid = 'public.family_backup_versions'::regclass
          AND conname = 'family_backup_versions_payload_object'
    ) THEN
        ALTER TABLE public.family_backup_versions
        ADD CONSTRAINT family_backup_versions_payload_object
        CHECK (jsonb_typeof(payload) = 'object');
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_constraint
        WHERE conrelid = 'public.family_backup_versions'::regclass
          AND conname = 'family_backup_versions_operation_valid'
    ) THEN
        ALTER TABLE public.family_backup_versions
        ADD CONSTRAINT family_backup_versions_operation_valid
        CHECK (operation IN ('backup', 'restore'));
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_constraint
        WHERE conrelid = 'public.family_backup_versions'::regclass
          AND conname = 'family_backup_versions_restore_valid'
    ) THEN
        ALTER TABLE public.family_backup_versions
        ADD CONSTRAINT family_backup_versions_restore_valid
        CHECK (
            (operation = 'backup' AND restored_from_version IS NULL)
            OR
            (operation = 'restore' AND restored_from_version > 0)
        );
    END IF;
END;
$$;


-- Migration: preserve an existing current backup as the first historical entry.
-- Existing history rows are never overwritten by this insert.
INSERT INTO public.family_backup_versions
    (user_id, backup_version, payload, operation)
SELECT user_id, backup_version, payload, 'backup'
FROM public.family_backups
ON CONFLICT (user_id, backup_version) DO NOTHING;

-- ================================================================
-- SECTION 3: REMOVE OLD VERSIONING IMPLEMENTATION
-- ================================================================

DROP TRIGGER IF EXISTS archive_family_backup_version
ON public.family_backups;

DROP TRIGGER IF EXISTS update_family_backup_timestamp
ON public.family_backups;

DROP FUNCTION IF EXISTS public.archive_family_backup_version();

DROP FUNCTION IF EXISTS public.update_family_backup_timestamp();

-- Remove the previous recovery function.
-- The new function requires an expected current version.

DROP FUNCTION IF EXISTS public.restore_family_backup(BIGINT);


-- ================================================================
-- SECTION 4: ENABLE ROW LEVEL SECURITY
-- ================================================================

ALTER TABLE public.family_backups
ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.family_backup_versions
ENABLE ROW LEVEL SECURITY;


-- ================================================================
-- SECTION 5: DATABASE PERMISSIONS
-- ================================================================

-- Remove direct application write permissions.

REVOKE ALL ON TABLE public.family_backups
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON TABLE public.family_backup_versions
FROM PUBLIC, anon, authenticated;

-- Authenticated users can read their backup records.
-- All writes must go through the secure RPC functions.

GRANT SELECT ON TABLE public.family_backups
TO authenticated;

GRANT SELECT ON TABLE public.family_backup_versions
TO authenticated;


-- ================================================================
-- SECTION 6: SECURITY POLICIES
-- ================================================================

DROP POLICY IF EXISTS "Users view only their backups"
ON public.family_backups;

DROP POLICY IF EXISTS "Users insert only their backups"
ON public.family_backups;

DROP POLICY IF EXISTS "Users update only their backups"
ON public.family_backups;

DROP POLICY IF EXISTS "Users delete only their backups"
ON public.family_backups;

DROP POLICY IF EXISTS "Users view only their backup history"
ON public.family_backup_versions;


-- Current backup access.

CREATE POLICY "Users view only their backups"
ON public.family_backups
FOR SELECT
TO authenticated
USING ((SELECT auth.uid()) = user_id);


-- Historical backup access.

CREATE POLICY "Users view only their backup history"
ON public.family_backup_versions
FOR SELECT
TO authenticated
USING ((SELECT auth.uid()) = user_id);


-- No INSERT, UPDATE or DELETE policies are provided.
-- Authenticated application users cannot directly modify
-- either table. Secure RPC functions handle all writes.


-- ================================================================
-- SECTION 7: SECURE BACKUP CREATION AND UPDATE FUNCTION
-- ================================================================

CREATE OR REPLACE FUNCTION public.save_family_backup(
    p_payload JSONB,
    p_expected_version BIGINT
)
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_user_id UUID;
    v_current public.family_backups%ROWTYPE;
    v_new_version BIGINT;
BEGIN

    -- Verify authentication.

    v_user_id := (SELECT auth.uid());

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;


    -- Validate the backup payload.

    IF p_payload IS NULL
       OR pg_catalog.jsonb_typeof(p_payload) <> 'object' THEN
        RAISE EXCEPTION 'Backup must be a valid JSON object';
    END IF;


    -- Serialize operations for this user.
    -- Prevents simultaneous devices from creating conflicting versions.

    PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended(v_user_id::TEXT, 0)
    );


    -- Find and lock the existing backup.

    SELECT *
    INTO v_current
    FROM public.family_backups
    WHERE user_id = v_user_id
    FOR UPDATE;


    -- Allocate the lowest unused positive version number. This lets users
    -- prune history and reuse the resulting gaps instead of retaining a
    -- permanently high counter. Include the current row in case its matching
    -- history entry was removed.

    IF NOT FOUND THEN

        IF p_expected_version IS NOT NULL THEN
            RAISE EXCEPTION
                'Backup does not exist. Refresh before saving.';
        END IF;

        v_new_version := 1;
        WHILE EXISTS (
            SELECT 1
            FROM public.family_backup_versions h
            WHERE h.user_id = v_user_id
              AND h.backup_version = v_new_version
        ) LOOP
            v_new_version := v_new_version + 1;
        END LOOP;

        INSERT INTO public.family_backups (
            user_id,
            payload,
            backup_version
        )
        VALUES (
            v_user_id,
            p_payload,
            v_new_version
        );

        -- Preserve the initial version in history.

        INSERT INTO public.family_backup_versions (
            user_id,
            backup_version,
            payload,
            operation
        )
        VALUES (
            v_user_id,
            v_new_version,
            p_payload,
            'backup'
        );

        RETURN v_new_version;

    END IF;


    -- CHECK FOR OUTDATED DEVICE DATA.

    IF p_expected_version IS NULL
       OR p_expected_version <> v_current.backup_version THEN

        RAISE EXCEPTION
            'Backup conflict: expected version %, current version %. Refresh before saving.',
            p_expected_version,
            v_current.backup_version;

    END IF;


    -- Avoid creating unnecessary versions when nothing changed.

    IF p_payload = v_current.payload THEN
        RETURN v_current.backup_version;
    END IF;


    -- Reuse the lowest version not present in history or the current row.

    v_new_version := 1;
    WHILE EXISTS (
        SELECT 1
        FROM public.family_backup_versions h
        WHERE h.user_id = v_user_id
          AND h.backup_version = v_new_version
        UNION ALL
        SELECT 1
        FROM public.family_backups b
        WHERE b.user_id = v_user_id
          AND b.backup_version = v_new_version
    ) LOOP
        v_new_version := v_new_version + 1;
    END LOOP;


    -- Update current backup.

    UPDATE public.family_backups
    SET
        payload = p_payload,
        backup_version = v_new_version,
        updated_at = pg_catalog.now()
    WHERE user_id = v_user_id;


    -- Record the new version in history.

    INSERT INTO public.family_backup_versions (
        user_id,
        backup_version,
        payload,
        operation
    )
    VALUES (
        v_user_id,
        v_new_version,
        p_payload,
        'backup'
    );


    RETURN v_new_version;

END;
$$;


-- ================================================================
-- SECTION 8: SECURE BACKUP RECOVERY FUNCTION
-- ================================================================

CREATE OR REPLACE FUNCTION public.restore_family_backup(
    p_backup_version BIGINT,
    p_expected_current_version BIGINT
)
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_user_id UUID;
    v_current public.family_backups%ROWTYPE;
    v_restore_payload JSONB;
    v_new_version BIGINT;
BEGIN

    -- Verify authentication.

    v_user_id := (SELECT auth.uid());

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;


    IF p_backup_version IS NULL OR p_backup_version < 1 THEN
        RAISE EXCEPTION 'Invalid backup version';
    END IF;


    IF p_expected_current_version IS NULL
       OR p_expected_current_version < 1 THEN
        RAISE EXCEPTION 'Expected current version is required';
    END IF;


    -- Serialize recovery operations.

    PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended(v_user_id::TEXT, 0)
    );


    -- Lock current backup.

    SELECT *
    INTO v_current
    FROM public.family_backups
    WHERE user_id = v_user_id
    FOR UPDATE;


    IF NOT FOUND THEN
        RAISE EXCEPTION 'No current backup exists';
    END IF;


    -- Protect against stale restoration requests.

    IF v_current.backup_version <> p_expected_current_version THEN
        RAISE EXCEPTION
            'Recovery conflict: expected current version %, actual version %. Refresh before restoring.',
            p_expected_current_version,
            v_current.backup_version;
    END IF;


    -- Retrieve the requested historical version.

    SELECT payload
    INTO v_restore_payload
    FROM public.family_backup_versions
    WHERE user_id = v_user_id
      AND backup_version = p_backup_version;


    IF NOT FOUND THEN
        RAISE EXCEPTION 'Requested historical backup does not exist';
    END IF;


    -- Avoid unnecessary versions if contents are identical.

    IF v_restore_payload = v_current.payload THEN
        RETURN v_current.backup_version;
    END IF;


    -- Restoration creates a new history entry using the lowest available
    -- version number. The saved_at timestamp, not the version number, defines
    -- chronological order when deleted version numbers are reused.

    v_new_version := 1;
    WHILE EXISTS (
        SELECT 1
        FROM public.family_backup_versions h
        WHERE h.user_id = v_user_id
          AND h.backup_version = v_new_version
        UNION ALL
        SELECT 1
        FROM public.family_backups b
        WHERE b.user_id = v_user_id
          AND b.backup_version = v_new_version
    ) LOOP
        v_new_version := v_new_version + 1;
    END LOOP;


    -- Update the current backup.

    UPDATE public.family_backups
    SET
        payload = v_restore_payload,
        backup_version = v_new_version,
        updated_at = pg_catalog.now()
    WHERE user_id = v_user_id;


    -- Preserve the restored contents as a new historical version.

    INSERT INTO public.family_backup_versions (
        user_id,
        backup_version,
        payload,
        operation,
        restored_from_version
    )
    VALUES (
        v_user_id,
        v_new_version,
        v_restore_payload,
        'restore',
        p_backup_version
    );


    RETURN v_new_version;

END;
$$;


-- ================================================================
-- SECTION 9: LOCK DOWN FUNCTION EXECUTION
-- ================================================================

-- Functions are SECURITY DEFINER, so only explicitly authorized
-- users should be allowed to execute the application functions.

REVOKE ALL ON FUNCTION public.save_family_backup(JSONB, BIGINT)
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.restore_family_backup(BIGINT, BIGINT)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.save_family_backup(JSONB, BIGINT)
TO authenticated;

GRANT EXECUTE ON FUNCTION public.restore_family_backup(BIGINT, BIGINT)
TO authenticated;


-- ================================================================
-- SECTION 10: HISTORY INDEX
-- ================================================================

-- Helps retrieve a user's newest historical versions efficiently.

CREATE INDEX IF NOT EXISTS family_backup_versions_history_idx
ON public.family_backup_versions (
    user_id,
    saved_at DESC
);


-- ================================================================
-- SECTION 11: COMMENTS FOR DATABASE DOCUMENTATION
-- ================================================================

COMMENT ON TABLE public.family_backups IS
'Stores the latest family backup for each authenticated user.';

COMMENT ON TABLE public.family_backup_versions IS
'Historical family backup versions, including restoration records. Version numbers may be reused after rows are deleted; saved_at is the chronological ordering.';

COMMENT ON FUNCTION public.save_family_backup(JSONB, BIGINT) IS
'Creates or updates an authenticated user backup with version conflict protection and reuses the lowest available version number.';

COMMENT ON FUNCTION public.restore_family_backup(BIGINT, BIGINT) IS
'Restores an authenticated user historical backup without deleting history and reuses the lowest available version number.';


-- ================================================================
-- INSTALLATION COMPLETE
-- ================================================================
