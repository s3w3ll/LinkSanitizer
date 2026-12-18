// Site-wide constants.
//
// REPO_URL is injected at build time by the GitHub Actions workflow
// (`${{ github.server_url }}/${{ github.repository }}`), so a fork automatically
// links to its own repository. Local builds fall back to the upstream repo.
export const UPSTREAM_REPO_URL = 'https://github.com/s3w3ll/LinkSanitizer';
export const REPO_URL = process.env.NEXT_PUBLIC_REPO_URL || UPSTREAM_REPO_URL;

// Anchor of the self-hosting guide in README.md (GitHub slugifies headings).
export const SELF_HOST_GUIDE_URL = `${REPO_URL}#host-your-own-copy`;

// Build guide for the "Unlink" Apple Shortcut. HEAD resolves to the repo's default branch,
// so this works for forks whatever their branch is called.
export const SHORTCUT_GUIDE_URL = `${REPO_URL}/blob/HEAD/shortcut/README.md`;

// One-tap install link for the Shortcut: on an iPhone with Unlink installed, open Shortcuts,
// long-press Unlink, then Share > Copy iCloud Link, and paste it here.
// While this is null, the site links to the build guide instead.
// The link is a snapshot: after changing the param list, re-share and replace it.
export const SHORTCUT_INSTALL_URL: string | null =
  'https://www.icloud.com/shortcuts/095c8654b89743c9a4dd69fea8bf533d';
