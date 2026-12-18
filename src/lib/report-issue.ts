// Pre-filled GitHub issue links for reporting cleaning mistakes from the website.
//
// Privacy: the issue is public, and a full link carries exactly the IDs this site exists to
// remove. So a report holds only the site's hostname and parameter NAMES (filtered, see
// looksLikeParamName): never parameter values, the path or the full link. The visitor sees and
// edits it on GitHub before posting.

import { REPO_URL } from '@/lib/site';
import { DEFAULT_TRACKING_PARAMS, stripsAllParams } from '@/lib/tracking-params';

export type ReportKind =
  | 'missed'  // a tracker was left in the cleaned link
  | 'broken'; // something removed was needed, and the cleaned link doesn't work

interface ReportDetails {
  host: string;
  /** For 'missed': names left in the link. For 'broken': names that were removed. */
  params: string[];
  /** True if the visitor's block list differs from the defaults. */
  customisedList: boolean;
}

// A "name" can itself be data: `?a8f3k29xq7` has no `=`, so the token is the key, and a
// fragment like `#/account?token=x` parses to the key `/account?token`. Only short, plain
// names that look like parameter names go in the issue: they must start with a letter or _,
// have at most two digits (tokens and IDs are digit-heavy) and stay under 30 characters.
// Anything else is counted, not shown.
export const looksLikeParamName = (name: string) =>
  /^[A-Za-z_][A-Za-z0-9_.\-]{0,29}$/.test(name) && (name.match(/\d/g) ?? []).length <= 2;

function code(names: string[]): string {
  const shown = names.filter(looksLikeParamName);
  const hidden = names.length - shown.length;
  const parts = shown.map(n => `\`${n}\``);
  if (hidden) parts.push(`plus ${hidden} hidden because ${hidden === 1 ? 'it looks' : 'they look'} like data, not a name`);
  return parts.length ? parts.join(', ') : '_none_';
}

export function buildReportUrl(kind: ReportKind, { host, params, customisedList }: ReportDetails): string {
  const version = process.env.NEXT_PUBLIC_COMMIT_SHA?.slice(0, 7) ?? 'local build';
  const siteRule = stripsAllParams(host);

  let title: string;
  let sections: string[];
  if (kind === 'missed') {
    // A one-parameter suggestion names it in the title, which makes duplicates easy to spot.
    // Same name filter as the body, so a data-like name never reaches the title either.
    const single = params.length === 1 && looksLikeParamName(params[0]) ? `: ${params[0]}` : '';
    title = `Missed tracker on ${host}${single}`;
    sections = [
      '### Parameters left in the cleaned link', code(params),
      '### Which of these look like tracking, and why? (optional)', '',
    ];
  } else {
    // Removals the defaults didn't cause are the visitor's own additions: not a list bug.
    const ownAdditions = params.filter(p => !DEFAULT_TRACKING_PARAMS.includes(p));
    title = `Cleaning broke a link on ${host}`;
    sections = [
      '### Parameters that were removed', code(params),
      ...(ownAdditions.length ? [`(Added to the block list by the reporter: ${code(ownAdditions)})`] : []),
      ...(siteRule ? ['(This site has a rule that removes the whole query.)'] : []),
      '### What went wrong? (optional)',
      'For example: the page shows an error, opens the wrong item, or loses your place.', '',
    ];
  }

  const body = [
    '### Site', host,
    ...sections,
    '---',
    `Customised block list: ${customisedList ? 'yes' : 'no'} · Site version: ${version}`,
    '',
    '<sub>Sent from the report link on the website. Parameter values and the rest of the link are ' +
      'left out because they can identify you. Add an example only if you are happy for it to be ' +
      'public.</sub>',
  ].join('\n');

  return `${REPO_URL}/issues/new?${new URLSearchParams({ title, body })}`;
}
