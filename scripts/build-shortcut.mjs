// Builds the Apple Shortcut ("Unlink") from the app's own tracking-param list,
// so the Shortcut and the website always strip the same parameters.
//
//   node scripts/build-shortcut.mjs
//
// Needs Node 23.6+ (imports the .ts list directly). Writes to shortcut/:
//   strip-pattern.txt         regex for the 1st "Replace Text" action
//   tidy-pattern.txt          regex for the 2nd "Replace Text" action
//   Unlink.unsigned.shortcut  ready to sign on a Mac (see shortcut/README.md)
//
// Patterns are ICU regex (what Shortcuts runs). They're written to mean the same thing
// in JavaScript, which is how the self-test below checks them.

import { mkdirSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { DEFAULT_TRACKING_PARAMS } from '../src/lib/tracking-params.ts';

const OUT_DIR = new URL('../shortcut/', import.meta.url);

// `&` is escaped inside [...] because ICU treats `&&` in a set as intersection.
const names = DEFAULT_TRACKING_PARAMS.join('|');
// Drop a blocked param: its name must be the whole key (followed by = & # space or the end).
// Takes the trailing & with it so neighbours stay well-formed.
const STRIP = `(?<=[?\\&])(?:${names})(?=[=\\&#\\s]|$)(?:=[^\\&#\\s]*)?\\&?`;
// Remove a ? or & left dangling before a fragment, whitespace or the end.
const TIDY = `[?\\&]+(?=[#\\s]|$)`;

// ---- self-test: refuse to write a pattern that mangles links ----
const clean = s => s.replace(new RegExp(STRIP, 'gi'), '').replace(new RegExp(TIDY, 'gi'), '');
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
  ['https://a.com/#ref', 'https://a.com/#ref'],
  ['https://a.com/p?fbclid', 'https://a.com/p'],
  ['Look: https://a.com/p?id=1&utm_source=x cool', 'Look: https://a.com/p?id=1 cool'],
  ['https://a.com/p?q=a&b', 'https://a.com/p?q=a&b'],
];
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

const stripId = randomUUID().toUpperCase();
const tidyId = randomUUID().toUpperCase();
const replaceText = (uuid, input, pattern) => ({
  WFWorkflowActionIdentifier: 'is.workflow.actions.replacetext',
  WFWorkflowActionParameters: {
    UUID: uuid,
    WFInput: textWith(input),
    WFReplaceTextFind: pattern,
    WFReplaceTextReplace: '',
    WFReplaceTextRegularExpression: true,
    WFReplaceTextCaseSensitive: false,
  },
});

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
  WFWorkflowActions: [
    replaceText(stripId, inputVar, STRIP),
    replaceText(tidyId, outputOf(stripId, 'Updated Text'), TIDY),
    {
      WFWorkflowActionIdentifier: 'is.workflow.actions.setclipboard',
      WFWorkflowActionParameters: { WFInput: attachment(outputOf(tidyId, 'Updated Text')) },
    },
    {
      WFWorkflowActionIdentifier: 'is.workflow.actions.notification',
      WFWorkflowActionParameters: {
        WFNotificationActionTitle: 'Clean link copied',
        WFNotificationActionBody: textWith(outputOf(tidyId, 'Updated Text')),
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

mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(new URL('strip-pattern.txt', OUT_DIR), STRIP);
writeFileSync(new URL('tidy-pattern.txt', OUT_DIR), TIDY);
writeFileSync(new URL('Unlink.unsigned.shortcut', OUT_DIR), plist);
console.log(`Self-test ${CASES.length}/${CASES.length} passed. ${DEFAULT_TRACKING_PARAMS.length} params -> shortcut/`);
