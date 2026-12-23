# Family Wealth Builder · Version 3.2

An installable, offline-first iPhone PWA with family investment projections, 14 adjustable assumptions, profiles, saved scenarios, interactive charts, milestones, local JSON backups, private login, manual versioned cloud backups, history preview and safe restoration.

**Start with [SETUP.md](SETUP.md).** Export your old JSON backup *before* updating your repository or your Supabase schema.

## Files
- `index.html`, `styles.css`, `main.js`, `model.js`: complete static app and calculation engine
- `cloud.js`: explicit saves, conflict detection, login, history and restore UI
- `supabase-rest.js`: self-contained REST/AUTH adapter that supports the exact Supabase-style helper calls, with no CDN dependency
- `Services/FamilyBackupService.js`: your supplied RPC/version/history helpers, integrated without replacing their API
- `Services/README.md`: your supplied helper documentation
- `cloud_schema.sql`: your supplied migration and secure RPC functions, plus a legacy-history preservation statement
- `config.js`: **public** URL + publishable key only; it starts blank
- `sw.js`, `manifest.webmanifest`, icons, `.nojekyll`: install and offline support

## What to expect
- Without Supabase configured, the whole dashboard works locally, including CSV/JSON export/import; account sync is disabled.
- Changes stay in memory until **Save changes** is clicked. Saving stores the current plans on the device and, when signed in and online, saves a cloud version only when substantive plan data differs. Profile/scenario selection alone does not create a cloud version.
- Sign-in loads existing cloud data when the device has only its untouched template. It never uploads or creates a new version by itself. If cloud and device data conflict, the app asks before replacing either copy.
- The **Save changes** action calls `save_family_backup` using the expected cloud version. Restore calls `restore_family_backup` with a historical version and expected current version, then reloads and saves the restored payload on the device.
- **Sync latest** fetches and applies the current cloud backup on demand, then refreshes the history list. If the device has unsaved plan changes, it asks before replacing them.
- On launch, the app checks for service-worker updates. When an updated worker takes over an already-controlled page, the app reloads once to show the new release. This check requires an internet connection.
- History remains intact following a restore. Saving unchanged plan data does not create a new cloud version.
- After history entries are deleted, the SQL RPC reuses the lowest available positive version number. The history list is ordered by save timestamp, since version numbers can then be reused.
- GitHub Pages hosts only application code. Supabase stores the private but **not end-to-end encrypted** data. Keep independent JSON exports.
- App service worker caches only same-origin app resources, not your private Supabase responses.

Note: Live database/account integration must be verified after you configure your own Supabase instance; the package cannot include credentials or perform that account setup on your behalf.
