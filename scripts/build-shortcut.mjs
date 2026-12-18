// Builds the Apple Shortcut ("Unlink") from the app's own tracking-param list,
// so the Shortcut and the website always strip the same parameters.
//
//   node scripts/build-shortcut.mjs
//
// Needs Node 23.6+ (imports the .ts list directly). Writes to shortcut/:
//   site-pattern.txt          regex for the 1st "Replace Text" action (whole query, some sites)
//   strip-pattern.txt         regex for the 2nd "Replace Text" action (listed params, any site)
//   Unlink.unsigned.shortcut  ready to sign on a Mac (see shortcut/README.md)
//
// The patterns are ICU regex (what Shortcuts runs). They're written to mean the same thing
// in JavaScript, which is how the self-test below checks them.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { DEFAULT_TRACKING_PARAMS, STRIP_ALL_PARAMS_HOSTS } from '../src/lib/tracking-params.ts';
import { SHORTCUT_INSTALL_URL } from '../src/lib/site.ts';

const OUT_DIR = new URL('../shortcut/', import.meta.url);

// Special characters are escaped inside [...] because ICU gives some of them meaning there
// (`&&` is set intersection).
// Names are matched literally, so a param like `wt.mc_id` can't turn `.` into a wildcard.
// Backslash-escaping these characters means the same in ICU and JavaScript.
const escapeRegex = s => s.replace(/[.*+?^${}()|[\]\\&#-]/g, '\\$&');
const names = DEFAULT_TRACKING_PARAMS.map(escapeRegex).join('|');
// Where a link ends: a fragment, whitespace, a bracket or quote, or trailing punctuation
// (like the full stop after a link in a sentence) followed by one of those or the end.
const END = `(?=[#\\s<>"'\\(\\)]|[.,;:!?]+(?:[\\s<>"'\\(\\)]|$)|$)`;
// One blocked param. The lazy value stops before any trailing punctuation. The name has to
// be the whole key, because every use below must be followed by & or END.
const P = `(?:${names})(?:=[^\\&#\\s<>"'\\(\\)]*?)?`;
// Each blocked param is removed together with the right separator, so there's nothing to
// tidy afterwards (a tidy pass can't tell a link's dangling ? from a question mark in text).
const STRIP = [
  `\\?(?:${P}\\&)*${P}${END}`, // every param blocked: drop the whole query, ? included
  `(?<=\\?)(?:${P}\\&)+`,      // blocked params at the start: drop each with its trailing &
  `(?:\\&${P})+(?=\\&|${END})`, // blocked params after a kept one: drop each with its leading &
].join('|');

// Sites whose whole query goes, whatever the names (STRIP_ALL_PARAMS_HOSTS). Group 1 is the link
// up to the ?, so the action replaces each match with "$1". The host must be followed by a port,
// / or ?, so look-alikes such as instagram.com.example.org don't match.
const hosts = STRIP_ALL_PARAMS_HOSTS.map(escapeRegex).join('|');
const HOST_STRIP =
  `(https?://(?:[a-z0-9-]+\\.)*(?:${hosts})(?::\\d+)?(?:/[^?#\\s<>"'\\(\\)]*)?)` +
  `\\?[^#\\s<>"'\\(\\)]*?${END}`;

// ---- self-test: refuse to write a pattern that mangles links ----
// Same order as the Shortcut's actions: site rule first, then the name list.
const clean = s => s.replace(new RegExp(HOST_STRIP, 'gi'), '$1').replace(new RegExp(STRIP, 'gi'), '');
const CASES = [
  ['https://a.com/p?utm_source=x&utm_medium=y', 'https://a.com/p'],
  ['https://a.com/p?id=5&utm_source=x', 'https://a.com/p?id=5'],
  ['https://a.com/p?utm_source=x&id=5&fbclid=z', 'https://a.com/p?id=5'],
  ['https://a.com/p?UTM_Source=x&id=5', 'https://a.com/p?id=5'],
  ['https://a.com/p?referrer=keep&ref=drop', 'https://a.com/p?referrer=keep'],
  ['https://a.com/p?ref_=x&ref=y&refx=keep', 'https://a.com/p?refx=keep'],
  ['https://a.com/p?id=1&gclid=x#section', 'https://a.com/p?id=1#section'],
  ['https://a.com/p?gclid=x#section', 'https://a.com/p#section'],
  ['https://youtu.be/abc?si=xyz&t=42', 'https://youtu.be/abc?t=42'],
  // Instagram: the share ID's param name changes on every share, so the whole query goes.
  ['https://www.instagram.com/reel/DhAqXm2PHnF/?evlk=MTl1OHA4OGZjNXBqcg==', 'https://www.instagram.com/reel/DhAqXm2PHnF/'],
  ['https://www.instagram.com/reel/DhAqXm2PHnF/?bqrl=MTl1OHA4OGZjNXBqcg==', 'https://www.instagram.com/reel/DhAqXm2PHnF/'],
  ['https://instagram.com/p/ABC/?img_index=2&utm_source=ig_web', 'https://instagram.com/p/ABC/'],
  ['https://www.instagram.com/reel/X/?zzzz=a#c', 'https://www.instagram.com/reel/X/#c'],
  ['Watch https://www.instagram.com/reel/X/?qwer=abc. So good', 'Watch https://www.instagram.com/reel/X/. So good'],
  ['(https://www.instagram.com/reel/X?a=1&b=2)', '(https://www.instagram.com/reel/X)'],
  ['https://www.instagram.com/reel/X/?abcd=1 and https://a.com/p?id=1&utm_source=x',
    'https://www.instagram.com/reel/X/ and https://a.com/p?id=1'],
  // Other sites keep their unlisted params, including look-alike hosts.
  ['https://notinstagram.com/x?keep=1', 'https://notinstagram.com/x?keep=1'],
  ['https://instagram.com.example.org/x?keep=1', 'https://instagram.com.example.org/x?keep=1'],
  ['https://a.com/#ref', 'https://a.com/#ref'],
  ['https://a.com/p?fbclid', 'https://a.com/p'],
  ['Look: https://a.com/p?id=1&utm_source=x cool', 'Look: https://a.com/p?id=1 cool'],
  ['https://a.com/p?q=a&b', 'https://a.com/p?q=a&b'],
  ['https://a.com/p?utm_source=1&a=2&fbclid=3&b=4&gclid=5', 'https://a.com/p?a=2&b=4'],
  ['https://a.com/p?a=1&utm_source=x&b=2', 'https://a.com/p?a=1&b=2'],
  ['https://a.com/p?utm_source=x&ref=y&b=1', 'https://a.com/p?b=1'],
  ['https://a.com/p?u=https://b.com/x?y&utm_source=x', 'https://a.com/p?u=https://b.com/x?y'],
  ['https://a.com/p?utm_content=a.b,c&id=1', 'https://a.com/p?id=1'],
  // Links inside shared text: leave the surrounding punctuation alone.
  ['(see https://a.com/p?utm_source=x)', '(see https://a.com/p)'],
  ['Read https://a.com/p?id=1&ref=x.', 'Read https://a.com/p?id=1.'],
  ['https://a.com/p?id=1&ref=x, then', 'https://a.com/p?id=1, then'],
  ['Have you seen https://a.com/p?utm_source=x?', 'Have you seen https://a.com/p?'],
  ['"https://a.com/p?fbclid=x"', '"https://a.com/p"'],
  ['<https://a.com/p?a=1&fbclid=x>', '<https://a.com/p?a=1>'],
  ['Is this right? Yes & no.', 'Is this right? Yes & no.'],
  ['Have you seen https://a.com/p?', 'Have you seen https://a.com/p?'],
];
// Escaping check with names that aren't in the list (yet): each must match itself and not a lookalike.
for (const [name, lookalike] of [['wt.mc_id', 'wtxmc_id'], ['content-id', 'contentid'], ['a+b', 'aab']]) {
  const re = new RegExp(`^${escapeRegex(name)}$`, 'i');
  if (!re.test(name) || re.test(lookalike)) {
    console.error(`FAIL escaping: ${name} -> ${escapeRegex(name)}`);
    process.exit(1);
  }
}
const failures = CASES.filter(([input, want]) => clean(input) !== want);
if (failures.length) {
  for (const [input, want] of failures) console.error(`FAIL ${input}\n  got  ${clean(input)}\n  want ${want}`);
  process.exit(1);
}

// ---- Shortcut (XML property list) ----
const OBJ = '￼'; // placeholder char Shortcuts uses for a variable inside text
const inputVar = { Type: 'ExtensionInput' };
const outputOf = (uuid, name) => ({ Type: 'ActionOutput', OutputUUID: uuid, OutputName: name });
const textWith = variable => ({
  WFSerializationType: 'WFTextTokenString',
  Value: { string: OBJ, attachmentsByRange: { '{0, 1}': variable } },
});
const attachment = variable => ({ WFSerializationType: 'WFTextTokenAttachment', Value: variable });

// Fixed, so regenerating with an unchanged list gives an identical file.
const hostStripId = '2A9E5C1D-8B3F-4D7A-A6E2-5F0C9B1D3E74';
const stripId = '6F1C2B7E-3D4A-4E8B-9C51-0A7D2E4B8F13';
const cleaned = attachment(outputOf(stripId, 'Updated Text'));

const shortcut = {
  WFWorkflowClientVersion: '2302.0.4',
  WFWorkflowMinimumClientVersion: 900,
  WFWorkflowMinimumClientVersionString: '900',
  WFWorkflowIcon: { WFWorkflowIconStartColor: 4282601983, WFWorkflowIconGlyphNumber: 59511 },
  WFWorkflowImportQuestions: [],
  WFWorkflowTypes: ['ActionExtension'], // show in the share sheet
  WFWorkflowInputContentItemClasses: ['WFURLContentItem', 'WFStringContentItem'],
  WFWorkflowOutputContentItemClasses: [],
  WFWorkflowHasShortcutInputVariables: true,
  // Run from the Shortcuts app or a widget with nothing shared: clean the clipboard instead.
  WFWorkflowNoInputBehavior: { Name: 'WFWorkflowNoInputBehaviorGetClipboard', Parameters: {} },
  // Action names and keys match a Shortcut built on an iPhone and exported (December 2026).
  // An empty "Replace with" is stored by leaving WFReplaceTextReplace out.
  WFWorkflowActions: [
    {
      WFWorkflowActionIdentifier: 'is.workflow.actions.text.replace',
      WFWorkflowActionParameters: {
        UUID: hostStripId,
        WFInput: textWith(inputVar),
        WFReplaceTextFind: HOST_STRIP,
        WFReplaceTextReplace: '$1',
        WFReplaceTextRegularExpression: true,
        WFReplaceTextCaseSensitive: false,
      },
    },
    {
      WFWorkflowActionIdentifier: 'is.workflow.actions.text.replace',
      WFWorkflowActionParameters: {
        UUID: stripId,
        WFInput: textWith(outputOf(hostStripId, 'Updated Text')),
        WFReplaceTextFind: STRIP,
        WFReplaceTextRegularExpression: true,
        WFReplaceTextCaseSensitive: false,
      },
    },
    {
      WFWorkflowActionIdentifier: 'is.workflow.actions.setclipboard',
      WFWorkflowActionParameters: { WFInput: cleaned },
    },
    {
      WFWorkflowActionIdentifier: 'is.workflow.actions.notification',
      WFWorkflowActionParameters: {
        WFNotificationActionTitle: 'Clean link copied',
        WFNotificationActionBody: textWith(outputOf(stripId, 'Updated Text')),
        WFNotificationActionSound: false,
      },
    },
  ],
};

const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function toPlist(value, indent = '') {
  const inner = indent + '\t';
  if (typeof value === 'string') return `${indent}<string>${esc(value)}</string>`;
  if (typeof value === 'boolean') return `${indent}<${value}/>`;
  if (Number.isInteger(value)) return `${indent}<integer>${value}</integer>`;
  if (Array.isArray(value)) {
    if (!value.length) return `${indent}<array/>`;
    return `${indent}<array>\n${value.map(v => toPlist(v, inner)).join('\n')}\n${indent}</array>`;
  }
  const entries = Object.entries(value);
  if (!entries.length) return `${indent}<dict/>`;
  const body = entries.map(([k, v]) => `${inner}<key>${esc(k)}</key>\n${toPlist(v, inner)}`).join('\n');
  return `${indent}<dict>\n${body}\n${indent}</dict>`;
}

const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
${toPlist(shortcut)}
</plist>
`;

const patterns = { 'site-pattern.txt': HOST_STRIP, 'strip-pattern.txt': STRIP };
const changed = Object.entries(patterns)
  .filter(([file, pattern]) => {
    const url = new URL(file, OUT_DIR);
    return !existsSync(url) || readFileSync(url, 'utf8') !== pattern;
  })
  .map(([file]) => file);

mkdirSync(OUT_DIR, { recursive: true });
for (const [file, pattern] of Object.entries(patterns)) writeFileSync(new URL(file, OUT_DIR), pattern);
writeFileSync(new URL('Unlink.unsigned.shortcut', OUT_DIR), plist);
console.log(
  `Self-test ${CASES.length}/${CASES.length} passed. ` +
  `${DEFAULT_TRACKING_PARAMS.length} params, ${STRIP_ALL_PARAMS_HOSTS.length} strip-all site(s) -> shortcut/`,
);

// The shared iCloud link is a frozen copy of the Shortcut, so it doesn't pick this up by itself.
if (changed.length && SHORTCUT_INSTALL_URL) {
  console.warn(`
${changed.join(' and ')} changed, but the site's install link still gives people the old Shortcut:
  ${SHORTCUT_INSTALL_URL}
Paste the changed pattern(s) from shortcut/ into Unlink on your iPhone, share it again
(long-press > Share > Copy iCloud Link) and put the new link in SHORTCUT_INSTALL_URL
in src/lib/site.ts.`);
}
