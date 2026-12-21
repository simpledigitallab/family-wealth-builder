# Family Wealth Builder

An offline-first, home-screen-ready **Progressive Web App** for teaching kids about long-term investing. No account, subscription, database, paid hosting, or App Store submission required.

## Included files

- `index.html` — app interface
- `styles.css` — responsive styling
- `app.js` — projections, profiles, scenarios, charts, JSON/CSV export and import
- `manifest.webmanifest` — install settings
- `sw.js` — service worker for offline use
- `icon.svg`, `icon-192.png`, `icon-512.png` — app icons
- `.nojekyll` — static hosting marker
- `README.md` — this documentation

## Free HTTPS deployment with GitHub Pages

1. Sign in to GitHub or create a free account: https://github.com/.
2. Create a **public** repository called `family-wealth-builder`. Do not include personal family data or exported backups in the repository.
3. Upload **all the files inside** this package's `family-wealth-builder` folder to the **root** of the repository, not the enclosing folder. You can use GitHub's **Add file → Upload files** and commit.
4. Open **Settings → Pages** in the repository.
5. Under **Build and deployment**, select **Deploy from a branch** and choose `main` and `/ (root)`, then **Save**.
6. Visit `https://YOUR-GITHUB-USERNAME.github.io/family-wealth-builder/` and confirm the dashboard opens. GitHub Pages serves `github.io` sites over HTTPS.
7. For future updates, upload replacement files to the same location. If you edit app code, change the cache version in `sw.js` so installed users can receive fresh files after reconnecting.

GitHub Pages documentation:
- https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site
- https://docs.github.com/en/pages/getting-started-with-github-pages/securing-your-github-pages-site-with-https

## Install on iPhone

1. On an iPhone, **open Safari** and visit your deployed HTTPS site above.
2. Open the **Share** menu (the square-with-arrow button; in some Safari layouts it is inside the menu next to the address bar).
3. Choose **Add to Home Screen**. If missing, choose **Edit Actions** and add this action.
4. Keep **Open as Web App** enabled when that choice is shown.
5. Tap **Add**. Launch **Family Wealth** using its new icon.
6. While online, open it once and let the page load successfully so the service worker can cache the shell. After that, try **Airplane Mode** and reopen the icon to check offline operation.

Apple instructions: https://support.apple.com/en-euro/guide/iphone/iphea86e5236/ios

> Opening `index.html` directly from Files using a `file://` URL is **not** an installable, offline PWA: the service worker needs HTTPS (or localhost for testing).

## How to use

1. Tap **Add child** to make as many independent profiles as you want, including six or more.
2. Select one child and adjust **every** number under *Adjust the plan*. The active scenario updates and saves as you edit.
3. Tap **Save as new** for a separate plan. Edits to one scenario do not change the others.
4. Use **Compare this plan against** to see two outcomes side by side.
5. Switch the chart tabs and tap or drag on a chart to inspect an age.
6. Use **CSV** for the milestone table.
7. Use **Export JSON backup** to copy all children and scenarios; keep this file private. **Import backup** replaces all current local data after requesting confirmation.

**Data privacy:** Profiles and scenarios live in this browser's `localStorage`. They are not transmitted to a server. Changes do not automatically sync between Safari, your Home Screen app, other browsers, or devices. iOS may manage website storage; clearing browser data or removing an app may erase locally stored plans. Keep JSON backups. App files are public on GitHub Pages, but your local family data is not in those uploaded files.

## Model specification (important)

All amounts below are in USD. There is **no opening balance**: at the selected current age the illustrated investment balance starts at $0. No historical deposits are inferred.

- The timeline includes one step from **age A to A+1**, up to retirement age. The age shown in a row is the age immediately after that year's birthday and year-end deposits.
- The opening balance receives one full year of deterministic **nominal** investment return before any new deposits: `ending balance = opening balance × (1 + annualReturn / 100) + annualDeposits`.
- In every year whose **ending age** is at least `birthdayStartAge`, the indicated birthday gift is added, even if the child never works, stops working, or is retired. Because deposits occur at year-end, the first deposit does not earn returns until the following year. A birthday at the current age is not added retroactively.
- Paychecks invest `hourly wage × hours per week × weeks worked per year × invested gross wage fraction`. Work in the age interval from `N` to `N+1` starts being counted when **N ≥ employmentAge**.
- The hourly wage for work beginning at age `N` is `startingHourlyWage × (1 + annualWageGrowth/100)^(N−employmentAge)`.
- Part-time hours apply through **work-start age** `partTimeThroughAge` (inclusive). Starting the next work age, full-time hours apply. The model assumes continuous employment from employment start through retirement, without unemployment breaks, salary caps, or gradual retirement.
- **Total contributions** are cumulative deposits. **Investment earnings** equal account balance minus cumulative contributions. Earnings may be negative if returns are negative.
- **Future / nominal balance** includes no purchasing-power discount. **Today's dollars / real purchase power** = `nominal balance / (1 + inflation/100)^(years since selected current age)`. Nominal return and inflation are separate assumptions; the mathematical *real growth rate* on a preexisting dollar would be `(1+r)/(1+i)−1`, not simply `r−i`.
- **Start early** shows all deposits made as planned compared with deposits postponed 5 or 10 years. It does **not** delay wage growth schedules, only investment deposits.
- **Returns** charts illustrate annual nominal return `r−2`, `r`, and `r+2` percentage points, clipped to the app's permitted rate range, while holding deposits constant.
- Milestone ages 18, 21, 25, 30, 40, 50, 60 and retirement age are shown. If an age is before the current age or after retirement, the row is marked `—`; it is **not** estimated by back-fitting.
- UI input ranges are deliberately bounded to avoid extreme/invalid simulations; age 0–100, retirement 1–110, nominal annual return −99% to 50%, inflation −10% to 30%, annual wage growth −50% to 50%, and other inputs have field-level limits.

**Not modeled:** actual variable market returns, losses differing by year, investment fees, taxes, withdrawals, changing contribution levels over time except wage growth, account-specific rules, income tax, IRA account eligibility, or legal limits. This is a teaching tool, **not a guarantee or investment advice**.

**Roth IRAs:** A gift alone is not earned compensation. Roth IRA contributions require qualifying earned compensation and are subject to annual contribution and income limits; the app does not enforce or model those limits. See IRS: https://www.irs.gov/retirement-plans/plan-participant-employee/retirement-topics-ira-contribution-limits

## Local testing (optional)

From inside the extracted app folder, run `python3 -m http.server 8000`, then visit `http://localhost:8000/` in a desktop browser. The localhost exception allows service workers for local development. Use real HTTPS for iPhone installation.

## Updating the app

GitHub Pages deploys changed files you commit. The service worker uses a cache-first strategy for its offline shell. After code changes, increment the `CACHE` value in `sw.js` from `family-wealth-v1` to `family-wealth-v2` (and so on). Reopen the online web app to receive the updated code. Export a data backup before major updates.
