# Unlink: Apple Shortcut

Share any link to **Unlink** from the share sheet. It removes the same tracking parameters as the
website, copies the clean link, and shows it in a notification. Everything runs on the phone:
the link is never sent anywhere.

If you run it from the Shortcuts app or a widget without sharing anything, it cleans whatever is
on your clipboard instead.

The pattern in this folder is generated from `src/lib/tracking-params.ts`. After changing
that list, run:

```sh
node scripts/build-shortcut.mjs
```

The script tests the pattern against sample links and text first, and stops if any come out wrong.

## Option A: build it on your iPhone (about 5 minutes)

Have this folder open on the phone (for example on GitHub) so you can copy the pattern.

1. Open **Shortcuts**, tap **+**, and name the shortcut **Unlink**.
2. Tap the **ⓘ** (details) button and turn on **Show in Share Sheet**. A *Receive … from Share
   Sheet* action appears at the top.
   - Tap the input types and leave only **URLs** and **Text** selected.
   - Tap the option after *If there's no input* and choose **Get Clipboard**.
3. Add a **Replace Text** action and tap the arrow to show more options:
   - **Regular Expression**: on
   - **Case Sensitive**: off
   - **Find**: paste the whole of [`strip-pattern.txt`](strip-pattern.txt)
   - **Replace with**: leave empty
   - **in**: *Shortcut Input*
4. Add **Copy to Clipboard** and set it to *Updated Text*.
5. Optional: add **Show Notification** with the title *Clean link copied* and *Updated Text* as
   the body.

## Option B: sign the generated file on a Mac

iOS and macOS only import shortcut files that Apple has signed, so
`Unlink.unsigned.shortcut` won't open as it is. On a Mac signed in to iCloud:

```sh
shortcuts sign --mode anyone --input shortcut/Unlink.unsigned.shortcut --output Unlink.shortcut
```

Then open `Unlink.shortcut`, or AirDrop it to your phone. With `--mode anyone`, anyone you send
the file to can import it.

## Sharing a one-tap install link

The website can offer an **Add the Shortcut** link (and a QR code on computers) instead of these
build steps. To set it up:

1. Build Unlink on an iPhone using Option A.
2. In Shortcuts, long-press Unlink and choose **Share**, then **Copy iCloud Link**.
3. Set `SHORTCUT_INSTALL_URL` in `src/lib/site.ts` to that link.

The link is a frozen copy: people who install it don't get later changes to the list. After
changing the list, `node scripts/build-shortcut.mjs` prints a reminder. Paste the new pattern into
Unlink, share it again, and replace the link. Anyone who installed the old version can reinstall
from the site.

## Differences from the website

- It only uses the default list. Parameters you've added or removed on the website (stored in
  that browser) aren't included.
- A blocked parameter at the very start of a `#fragment` (as in `#utm_source=x`) is kept. One that
  comes after `&` in the fragment is removed.
- YouTube `t=` timestamps are kept, the same as on the site.
