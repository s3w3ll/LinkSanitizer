# Unlink: Apple Shortcut

Share any link to **Unlink** from the share sheet. It removes the same tracking parameters as the
website, copies the clean link, and shows it in a notification. Everything runs on the phone:
the link is never sent anywhere.

If you run it from the Shortcuts app or a widget without sharing anything, it cleans whatever is
on your clipboard instead.

The two patterns in this folder are generated from `src/lib/tracking-params.ts`. After changing
that list, run:

```sh
node scripts/build-shortcut.mjs
```

The script tests the patterns against sample links first and stops if any come out wrong.

## Option A: build it on your iPhone (about 5 minutes)

Have this folder open on the phone (for example on GitHub) so you can copy the two patterns.

1. Open **Shortcuts**, tap **+**, and name the shortcut **Unlink**.
2. Tap the **ⓘ** (details) button and turn on **Show in Share Sheet**. A *Receive … from Share
   Sheet* action appears at the top.
   - Tap the input types and leave only **URLs** and **Text** selected.
   - Set *If there's no input* to **Continue**, then choose **Clipboard**.
3. Add a **Replace Text** action and tap the arrow to show more options:
   - **Regular Expression**: on
   - **Case Sensitive**: off
   - **Find**: paste the whole of [`strip-pattern.txt`](strip-pattern.txt)
   - **Replace with**: leave empty
   - **in**: *Shortcut Input*
4. Add a second **Replace Text** with the same options:
   - **Find**: paste [`tidy-pattern.txt`](tidy-pattern.txt)
   - **in**: *Updated Text* (from step 3)
5. Add **Copy to Clipboard** and set it to *Updated Text* (from step 4).
6. Optional: add **Show Notification** with the title *Clean link copied* and *Updated Text* as
   the body.

## Option B: sign the generated file on a Mac

iOS and macOS only import shortcut files that Apple has signed, so
`Unlink.unsigned.shortcut` won't open as it is. On a Mac signed in to iCloud:

```sh
shortcuts sign --mode anyone --input shortcut/Unlink.unsigned.shortcut --output Unlink.shortcut
```

Then open `Unlink.shortcut`, or AirDrop it to your phone. With `--mode anyone`, anyone you send
the file to can import it.

## Differences from the website

- It only uses the default list. Parameters you've added or removed on the website (stored in
  that browser) aren't included.
- A blocked parameter at the very start of a `#fragment` (as in `#utm_source=x`) is kept. One that
  comes after `&` in the fragment is removed.
- YouTube `t=` timestamps are kept, the same as on the site.
