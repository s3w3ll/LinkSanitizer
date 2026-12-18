# LinkSanitizer

**Share links, not your data.** Paste any URL and get back a clean one, with the hidden tracking tags removed. No sign-up, no server; it all runs in your browser.

**Live site:** [unlink.forgesync.co.nz](https://unlink.forgesync.co.nz)

---

## Why clean your links?

Links copied from apps, newsletters and ads often carry extra query parameters. They don't change the page you land on. They exist to report back about you:

```
https://shop.example.com/shoes/trail-runner?size=10&utm_source=newsletter&utm_campaign=spring_sale&fbclid=IwAR2kX9fQ7vB3
                                            └ kept ┘└───────────────── removed ──────────────────────────────────────┘
```

| Type | Examples | What it does |
|---|---|---|
| **Click IDs** | `fbclid`, `gclid`, `msclkid`, `yclid` | A unique ID for a single click. Lets an ad network connect the visit to your account and ad profile. |
| **Share IDs** | `si` (YouTube, Spotify), `igshid` (Instagram) | Ties the link back to the account that shared it, so the platform can map who shares with whom. |
| **Campaign tags** | `utm_*`, `mc_cid`, `_hsenc`, `mkt_tok` | Record which email, post or ad brought you in. Across many sites, this builds a profile of your habits. |
| **Affiliate / referral** | `aff`, `ref`, `cjevent` | Attribute your visit (and purchases) to a third party. |

Removing them gives you a link that opens the same page, is shorter and easier to read, and doesn't carry your identity (or your friend's) along with it.

---

## Features

- Removes UTM tags, click IDs (`fbclid`, `gclid`, `msclkid`, …), share IDs and over a hundred other common trackers, from both the query string and `#hash` parameters
- Removes the whole query on sites that hide tracking under a new name on every share (currently Instagram)
- Keeps what the page needs, including YouTube timestamps (`t=`)
- Live link preview (title, description, image) so you can confirm the cleaned link still points to the right place
- Your own block list: add or remove parameters; saved in your browser's `localStorage`. New default parameters are added to it automatically, and ones you removed stay removed.
- Lists any remaining unknown parameters with a one-click "block this" button
- **Report a problem** links that open a pre-filled GitHub issue when a tracker was missed or a cleaned link broke
- An **iPhone/iPad Shortcut** ("Unlink") that cleans links from the share menu, on the device. See [`shortcut/`](shortcut/README.md).

## Privacy

- Sanitization runs **entirely client-side**. No backend, no analytics, no accounts.
- The only outbound request is the optional preview: the **cleaned** URL (never the original) is sent to [microlink.io](https://microlink.io) to fetch page metadata.
- Your custom block list never leaves your browser.
- Report links send nothing by themselves. They open GitHub with only the site's hostname and parameter names (never values, the path or the full link), and you review the issue before posting.
- The Shortcut makes no network requests: it cleans links on the phone.

---

## Host your own copy

You can run your own instance on **GitHub Pages for free** in about five minutes, with no server and no build tools on your machine. The included workflow detects your Pages URL automatically, so you don't need to edit any code.

### 1. Fork the repository

Click **Fork** at the top of this page and create the fork under your account. You can rename it (e.g. `clean-links`); the site URL will follow the repo name.

### 2. Enable GitHub Actions on your fork

GitHub disables workflows on new forks. Open your fork's **Actions** tab and click **"I understand my workflows, go ahead and enable them"**.

### 3. Turn on GitHub Pages

In your fork, go to **Settings → Pages**, and under **Build and deployment → Source**, choose **GitHub Actions**.

Don't choose **Deploy from a branch**. It makes GitHub publish this README as a page on every push, racing the app's deploy, so your site randomly shows the README instead of the app.

### 4. Turn on Issues (for the report links)

The site's **Report a tracker it missed** and **Report a broken link** links open an issue on *your* repository, and GitHub turns Issues off on new forks. Go to **Settings → General → Features** and tick **Issues**. Without it, those links lead to a 404.

### 5. Deploy

Go to **Actions → Deploy to GitHub Pages → Run workflow** (on the `master` branch). From then on, every push to `master` redeploys automatically.

When the run finishes (≈1–2 minutes), your site is live at:

```
https://<your-username>.github.io/<repo-name>/
```

The URL is also shown in **Settings → Pages** and on the workflow run's summary.

### 6. (Optional) Use a custom domain

1. Add a DNS record with your domain provider:
   - **Subdomain** (e.g. `links.example.com`): a `CNAME` record pointing to `<your-username>.github.io`
   - **Apex domain** (e.g. `example.com`): `A` records to `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
2. In **Settings → Pages → Custom domain**, enter the domain and save. Tick **Enforce HTTPS** once the certificate is issued (can take up to an hour).
3. Re-run the deploy workflow so the site is rebuilt for the root path.

> Recommended: [verify your domain](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/verifying-your-custom-domain-for-github-pages) in your account settings to prevent takeovers.

The `CNAME` file in this repo belongs to the upstream site and isn't used by the Actions deployment. Delete it from your fork to avoid confusion.

### The iPhone Shortcut on your copy

Your site offers the upstream **Unlink** Shortcut through the iCloud link in `SHORTCUT_INSTALL_URL` (`src/lib/site.ts`). That Shortcut strips the upstream default list.

- If you haven't changed the list, leave it as it is.
- If you have, either set `SHORTCUT_INSTALL_URL` to `null` (the site then links to the build guide instead), or build your own Unlink and share its iCloud link. See [Sharing a one-tap install link](shortcut/README.md#sharing-a-one-tap-install-link).

### Keeping your copy up to date

On your fork's main page, click **Sync fork → Update branch**. The push to `master` triggers a fresh deploy.

### Troubleshooting

| Symptom | Fix |
|---|---|
| Workflow fails at **Configure Pages** | Pages isn't enabled yet. Do step 3, then re-run. |
| Site shows this README instead of the app, or switches between them | Pages is set to **Deploy from a branch**. Change the source to **GitHub Actions** (step 3), then re-run the workflow. |
| **Report** links lead to a 404 | Issues are off on the fork. Do step 4. |
| Page loads but is unstyled / assets 404 | The site was built for the wrong path. Re-run the workflow after any change to your custom domain or repo name. |
| **Run workflow** button missing | Actions aren't enabled on the fork (step 2). |
| Custom domain shows a certificate error | Wait for GitHub to issue the certificate, then tick **Enforce HTTPS**. |

---

## Running locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Building

```bash
npm run build
```

Outputs a fully static site to `./out/`. Serve it with any static file server (e.g. `npx serve out`).

### Build-time environment variables

All are optional and set automatically by the deploy workflow.

| Variable | Purpose | Default |
|---|---|---|
| `NEXT_PUBLIC_BASE_PATH` | Sub-path the site is served from (e.g. `/LinkSanitizer`) | `""` |
| `NEXT_PUBLIC_REPO_URL` | Repo linked from the page header and footer | upstream repo |
| `NEXT_PUBLIC_COMMIT_SHA` | Shown (and linked) in the footer | hidden |

---

## Customising the default tracking parameter list

Everything the cleaner removes by default lives in `src/lib/tracking-params.ts`:

- `DEFAULT_TRACKING_PARAMS`: parameter names removed on every site, grouped by source. Matching is exact and case-insensitive.
- `STRIP_ALL_PARAMS_HOSTS`: sites whose whole query is removed, whatever the names. Use this only for sites whose links work without any query string.

**Returning visitors pick up your changes automatically.** The site remembers which defaults each visitor has seen. Names you add reach their saved list on their next visit, and defaults they removed themselves stay removed. Leave `LEGACY_DEFAULT_PARAMS` alone: it's how visitors from before this was tracked are handled.

**The Shortcut needs regenerating.** After changing either list, run (Node 23.6 or later):

```bash
node scripts/build-shortcut.mjs
```

This tests the patterns, rewrites the files in `shortcut/`, and warns you if a shared iCloud install link is now out of date.

---

## Tech stack

| Layer | What |
|---|---|
| Framework | Next.js 15 (static export, no server) |
| Styling | Tailwind CSS + shadcn/ui |
| Link preview | [microlink.io](https://microlink.io) free CORS API |
| Hosting | GitHub Pages via GitHub Actions |
| Fonts | Geist (bundled at build time) |

## Project structure

```
src/
  app/
    page.tsx          — page layout: top bar, hero, footer
    layout.tsx        — root HTML shell, metadata, fonts, toaster
    globals.css       — CSS tokens, gradient background, animations
  components/
    link-sanitizer-card.tsx       — main UI + sanitization logic + report links
    shortcut-promo.tsx            — "Get/Add the Shortcut" line and QR code under the card
    why-clean-links.tsx           — "why it matters", privacy and self-host sections
    ui/link-preview-display.tsx   — preview card component
  lib/
    tracking-params.ts — default block list, strip-all sites, merge for returning visitors
    report-issue.ts    — pre-filled GitHub issue links (names only, never values)
    getLinkPreview.ts  — client-side metadata fetch via microlink.io
    site.ts            — repo URL, guide links, Shortcut install link
    utils.ts           — cn() helper
scripts/build-shortcut.mjs        — generates and self-tests the Shortcut's patterns
shortcut/                         — the "Unlink" iPhone Shortcut: patterns, unsigned file, guide
.github/workflows/deploy.yml      — GitHub Actions → GitHub Pages
```
