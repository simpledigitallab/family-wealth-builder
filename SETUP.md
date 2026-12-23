# Family Wealth Builder: Full integrated upgrade (versioned cloud backups)

The included app combines the family investment dashboard with the three attached upgrade files. The updated SQL is **not** the same as the original single-table SQL: it adds historical versions, atomic backup RPC, version-based collision protection, and history restoration.

## BEFORE you upgrade

1. On your existing Family Wealth Builder, **Export JSON backup**. Save it privately in iCloud Drive, OneDrive, or Files and verify you can locate it. Do **not** add it to GitHub.
2. If you already use a Supabase cloud backup, download a JSON copy before running the revised SQL.
3. Keep a copy of the original repository files or use its Git history for rollback. Do not delete local website data during upgrading.

## 1. Configure Supabase

1. Sign into your own project at https://supabase.com/dashboard, or create one. Free-tier availability and limits can change.
2. Open **SQL Editor**. Copy and run the entire included `cloud_schema.sql` file. This creates/migrates `family_backups`, creates `family_backup_versions`, enables RLS, revokes direct record writes, and creates the secure `save_family_backup` and `restore_family_backup` functions.
3. The SQL migration attempts to preserve legacy current records as history before the new functions take over. Run once with project-owner permissions in SQL Editor. If re-running, most schema objects are idempotent but always keep a prior backup.
4. Under **Table Editor**, confirm `family_backups` and `family_backup_versions` have **RLS enabled**. Verify regular authenticated clients only have `SELECT` access, with RPC used for writes. The SQL relies on the current signed-in user's `auth.uid()`.
5. Under **Authentication**, set up **Email** authentication (and confirm emails preferably). Set **Authentication → URL Configuration → Site URL** to your actual deployed Pages URL. Configure any permitted email redirect URLs as needed.
6. Find your project URL (`https://YOUR-PROJECT.supabase.co`) and your **publishable/anon key** in your project's **API settings**.
7. In `config.js`, fill in **only**:

```js
window.FWB_CONFIG = {
  url: 'https://YOUR-PROJECT.supabase.co',
  publishableKey: 'YOUR-PUBLISHABLE-KEY'
};
```

Never use a service-role/secret key, database password, or a family backup in public source files. The publishable key is intended for client-side use with correctly enforced access policies.

## 2. Deploy to your existing GitHub Pages repository

1. Extract the ZIP. Do not upload the ZIP as your website.
2. Open your repository's **Code** tab → **Add file** → **Upload files**.
3. Upload the **contents** of the extracted folder to the repository **root**, including the `Services` folder containing `FamilyBackupService.js`, and use **Commit changes** to `main`.
4. An old `cloud_schema.sql` can be replaced by the new one, and `styles.css` is the only stylesheet used. Remove obsolete old-version files (`app.js`, `cloud.js` from v2 gets replaced, `style.css` without the s) if they exist and are unused to avoid confusion. This package uses `main.js`, `model.js`, `cloud.js`, `supabase-rest.js`, `styles.css` and the supplied service module.
5. In **Settings → Pages** set **Deploy from a branch**, `main`, `/ (root)` and save (or keep existing settings).
6. Visit `https://YOUR-USERNAME.github.io/family-wealth-builder/` in Safari while connected to the internet. The app checks for service-worker updates on launch and reloads once the new worker takes control. Updates require internet access; if Safari is offline during launch, it will check on a later launch.
7. Check that `config.js` displays valid public project information, and check the sign-in section for any configuration error.

## 3. Log in and migrate existing plans

1. If your old children and scenarios appear, you can sign in directly. If not, use **Import JSON** with your original backup.
2. Enter your email and a unique password, choose **Create account**. If the response says to verify email, follow that email and come back to **Sign in**.
3. Signing in does not create or upload a backup. If no cloud backup exists, the app tells you to click **Save changes** when you are ready to create version 1.
4. On another device or your iPhone Home Screen app, sign in with the same account. It retrieves the cloud profile data when the device has only its untouched template. If that device has different plans, the app asks which copy to keep.
5. Changes remain in memory until you click **Save changes**. The button saves the current plans on the device and, when online and signed in, uploads them only when substantive plan data differs. Switching profiles or scenarios does not create a cloud version by itself.
6. If you delete historical rows in Supabase, later saves reuse the lowest available version number (for example, deleting versions 2–41 allows the next save to use version 2). The app lists history newest-first by save time, not by version number.
7. Use **Sync latest** to download and apply the current cloud backup on this device; it also refreshes the history list. If the device has unsaved plan changes, confirm before replacing them.
8. Select a saved version, **Preview version**, then **Restore selected version** to restore. Restoring different content creates a new version, never deletes the older saved versions.
9. If another device saved meanwhile, the server rejects stale-version changes, and the app requires you to sync and resolve. Never overwrite newer cloud data blindly.

## Offline and privacy

- The app shell is cached for offline use after a successful HTTPS load. Cloud sign-in, uploads and restores require connectivity.
- The app stores profile data and its sign-in session in local browser storage and sends backup JSON via HTTPS to your Supabase project, not your GitHub repository.
- Supabase uses owner-only RLS for reads, and authorized RPC for writes. It is **not end-to-end encrypted**: the project administrator/provider may still access the database contents.
- Keep an independent JSON export. Manual cloud backups are a convenience, not a complete disaster recovery plan. The free project may pause when inactive. Also, conflicts result in choosing a complete copy, not merging individual scenarios.
- The service worker does not cache private Supabase responses; they are outside the GitHub Pages origin.

## Calculations and default assumptions

Current age 11; retirement 65; $100 yearly birthday gifts; 8% nominal annual investment return; 3% inflation; starting employment 16; 10% invested wages; $16 starting hourly wage; 3% annual wage increases; 15 part-time hours/week through age 21; 40 full-time hours/week after age 21; 50 worked weeks/year.

At current age, the illustrated account starts with $0. For each following year, old balance first earns the assumed nominal growth and contributions enter **at year-end**. Birthday deposits continue every applicable year whether employed or not. Work begins in the interval starting at employment age. Wages increase annually. Contributions are cumulative deposits; earnings are account less contributions. Purchasing power in today's dollars equals nominal projected balance divided by `(1+inflation)^elapsedYears`. Return rates are illustrative, not guaranteed. Real-world tax, fee, account limit, withdrawals and market fluctuation effects are excluded.

## Source references

- https://supabase.com/docs/reference/javascript/rpc
- https://supabase.com/docs/guides/database/postgres/row-level-security
- https://supabase.com/docs/guides/auth/passwords
- https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site
