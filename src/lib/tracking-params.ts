// Default list of query/hash parameters stripped from links.
// Grouped by source so new entries are easy to slot in. Matching is exact and case-insensitive.
//
// Visitors keep their own copy of the list in localStorage. Adding a name here reaches
// returning visitors through mergeNewDefaults() below, so edit freely.
export const DEFAULT_TRACKING_PARAMS: string[] = Array.from(new Set([
  // UTM (incl. GA4 additions)
  'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'utm_id',
  'utm_source_platform', 'utm_creative_format', 'utm_marketing_tactic',
  // Google Analytics / Ads
  '_ga', '_gl', 'ga_source', 'ga_medium', 'ga_term', 'ga_content', 'ga_campaign', 'ga_place',
  'gclid', 'gclsrc', 'dclid', 'gbraid', 'wbraid', 'gad_source', 'gad_campaignid', 'srsltid',
  // Matomo / Piwik
  'mtm_source', 'mtm_medium', 'mtm_campaign', 'mtm_keyword', 'mtm_content', 'mtm_cid',
  'pk_campaign', 'pk_kwd', 'pk_source', 'pk_medium', 'pk_content',
  // Social platforms
  'fbclid', 'fb_source', 'mibextid', 'igshid', 'igsh', 'ttclid', 'twclid', 'li_fat_id',
  'sccid', 'epik', 'rdt_cid', 'si',
  // Other ad networks
  'msclkid', 'yclid', '_openstat', 's_kwcid', 'ef_id', 'tblci', 'dicbo', 'ocid',
  // Affiliate networks
  'zanpid', 'cjevent', 'cjdata', 'irclickid', 'awc', 'ranmid', 'raneaid', 'ransiteid',
  'aff', 'affiliate', 'affiliate_id',
  // Email / marketing automation
  'mc_cid', 'mc_eid', '_hsenc', '_hsmi', '__hstc', '__hssc', '__hsfp', 'hsctatracking',
  'hsa_acc', 'hsa_cam', 'hsa_grp', 'hsa_ad', 'hsa_src', 'hsa_tgt', 'hsa_kw', 'hsa_mt', 'hsa_net', 'hsa_ver',
  'mkt_tok', 'vero_conv', 'vero_id', '_kx', 'ck_subscriber_id', '_bhlid',
  'oly_anon_id', 'oly_enc_id', 'wickedid', '_branch_match_id',
  // Shopping sites
  'spm', 'ref_', 'pd_rd_r', 'pd_rd_w', 'pd_rd_wg', 'pd_rd_i', 'pf_rd_p', 'pf_rd_r',
  // Generic / misc
  'ref', 'referral', 'source', 'cid', 'trk', 'trkid', 'trkcampaign',
  'trk_contact', 'trk_msg', 'trk_module', 'trk_sid', 'echobox', 'xtor',
].map(p => p.toLowerCase())));

// Sites whose links never need a query string, so every parameter is removed, whatever its name.
// For sites that disguise tracking under a new random name on each share, where a name list
// can't keep up. Subdomains count too (www.instagram.com).
//   instagram.com: share links carry a share ID under a random 4-letter name (evlk=, bqrl=, ...).
//     Posts and reels open from the path alone. Trade-off: img_index (which carousel slide to
//     open on) is dropped too, so carousels open on the first slide.
export const STRIP_ALL_PARAMS_HOSTS: readonly string[] = ['instagram.com'];

export function stripsAllParams(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return STRIP_ALL_PARAMS_HOSTS.some(h => host === h || host.endsWith(`.${h}`));
}

// Frozen snapshot of the defaults as they were before the app started recording which
// defaults a visitor had seen (commit 613fa94). Every visitor from that era has exactly
// these defaults saved, minus whatever they removed. Never edit this list.
export const LEGACY_DEFAULT_PARAMS: readonly string[] = [
  'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content',
  '_ga', 'ga_source', 'ga_medium', 'ga_term', 'ga_content', 'ga_campaign', 'ga_place',
  'fbclid', 'gclid', 'msclkid', 'dclid', 'zanpid', 'cjevent', 'cjdata',
  'aff', 'affiliate', 'affiliate_id', 'ref', 'referral', 'source', 'trk', 'trkid',
  'trkcampaign', 'mc_cid', 'mc_eid', 'igshid', 'si', 'yclid', '_hsenc', '_hsmi',
  'hsctatracking', 'mkt_tok', 'vero_conv', 'vero_id', 'trk_contact', 'trk_msg', 'trk_module',
  'trk_sid', 'echobox', 'cid', 'gad_campaignid', 'gbraid', 'gad_source', 'gclsrc',
];

/**
 * Decide a returning visitor's block list when the page loads.
 *
 * @param stored          The visitor's saved list: the defaults they had, plus anything
 *                        they added, minus anything they removed.
 * @param knownDefaults   The defaults that existed the last time their list was saved,
 *                        or null if they saved before the app recorded this.
 * @param currentDefaults Today's DEFAULT_TRACKING_PARAMS.
 * @returns The list to use from now on.
 */
export function mergeNewDefaults(
  stored: string[],
  knownDefaults: readonly string[] | null,
  currentDefaults: readonly string[],
): string[] {
  // A default they've seen but don't have was removed on purpose: leave it out.
  // Visitors from before this record existed all started from the legacy list.
  const seen = new Set(knownDefaults ?? LEGACY_DEFAULT_PARAMS);
  const have = new Set(stored);
  const unseen = currentDefaults.filter(p => !seen.has(p) && !have.has(p));
  // Sorted to match how the add-parameter handlers keep the list.
  return unseen.length ? [...stored, ...unseen].sort() : stored;
}
