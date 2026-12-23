# Family Wealth Builder · Integrated release

An installable, offline-first iPhone PWA with family investment projections, 14 adjustable assumptions, profiles, saved scenarios, interactive charts, milestones, local JSON backups, private login, automatic versioned cloud backup, history preview and safe restoration.

**Start with [SETUP.md](SETUP.md).** Export your old JSON backup *before* updating your repository or your Supabase schema.

## Files
- `index.html`, `styles.css`, `main.js`, `model.js`: complete static app and calculation engine
- `cloud.js`: automatic synchronization, conflict detection, login, history and restore UI
- `supabase-rest.js`: self-contained REST/AUTH adapter that supports the exact Supabase-style helper calls, with no CDN dependency
- `Services/FamilyBackupService.js`: your supplied RPC/version/history helpers, integrated without replacing their API
- `Services/README.md`: your supplied helper documentation
- `cloud_schema.sql`: your supplied migration and secure RPC functions, plus a legacy-history preservation statement
- `config.js`: **public** URL + publishable key only; it starts blank
- `sw.js`, `manifest.webmanifest`, icons, `.nojekyll`: install and offline support

## What to expect
- Without Supabase configured, the whole dashboard works locally, including CSV/JSON export/import; account sync is disabled.
- With configured Supabase schema and email sign-in, profile data is locally saved immediately and automatically uploaded as versioned cloud JSON while online.
- Each login retrieves the current cloud backup if the device has only its untouched template. If the cloud and edited device conflict, the app asks you to choose. No automatic merge occurs.
- The app's *Save* operations call `save_family_backup` using an expected version as specified in your SQL. Restore calls `restore_family_backup` with a historical version and expected current version, then reloads the current payload.
- History remains intact following a restore. Identical snapshots may not produce new versions.
- GitHub Pages hosts only application code. Supabase stores the private but **not end-to-end encrypted** data. Keep independent JSON exports.
- App service worker caches only same-origin app resources, not your private Supabase responses.

Note: Live database/account integration must be verified after you configure your own Supabase instance; the package cannot include credentials or perform that account setup on your behalf.
