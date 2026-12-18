import QRCode from 'qrcode';
import { Smartphone, ArrowUpRight } from 'lucide-react';
import { SHORTCUT_GUIDE_URL, SHORTCUT_INSTALL_URL } from '@/lib/site';

const primaryLink =
  'inline-flex items-center gap-0.5 whitespace-nowrap font-medium text-primary hover:underline underline-offset-4';
const secondaryLink = 'whitespace-nowrap underline underline-offset-2 hover:text-foreground';

// Points iPhone/iPad users at the "Unlink" Apple Shortcut. Server component: the QR code is
// rendered when the site is built, so the page ships plain SVG and no QR library.
export default async function ShortcutPromo() {
  // Inline text (not flex) keeps the icon beside the words when the line wraps on phones.
  const icon = <Smartphone className="inline-block h-4 w-4 mr-1.5 align-[-3px]" />;

  if (!SHORTCUT_INSTALL_URL) {
    return (
      <p className="text-sm text-muted-foreground text-center text-balance">
        {icon}
        On iPhone or iPad? Clean links straight from the share menu.{' '}
        <a href={SHORTCUT_GUIDE_URL} target="_blank" rel="noopener noreferrer" className={primaryLink}>
          Get the Shortcut
          <ArrowUpRight className="h-4 w-4" />
        </a>
      </p>
    );
  }

  const qrSvg = await QRCode.toString(SHORTCUT_INSTALL_URL, { type: 'svg', margin: 0, errorCorrectionLevel: 'M' });

  return (
    <div className="flex items-center justify-center gap-4">
      {/* Most visitors are on a computer but want the Shortcut on their phone: scan to install. */}
      <div
        role="img"
        aria-label="QR code that opens the Unlink Shortcut on your phone"
        className="hidden sm:block h-20 w-20 shrink-0 rounded-lg bg-white p-1.5 shadow-sm [&>svg]:h-full [&>svg]:w-full"
        dangerouslySetInnerHTML={{ __html: qrSvg }}
      />
      <p className="text-sm text-muted-foreground text-center sm:text-left text-balance">
        {icon}
        On iPhone or iPad? Clean links straight from the share menu.{' '}
        <a href={SHORTCUT_INSTALL_URL} target="_blank" rel="noopener noreferrer" className={primaryLink}>
          Add the Shortcut
          <ArrowUpRight className="h-4 w-4" />
        </a>
        <span className="hidden sm:inline"> or scan the code with your phone.</span>{' '}
        <a href={SHORTCUT_GUIDE_URL} target="_blank" rel="noopener noreferrer" className={secondaryLink}>
          See how it works
        </a>
      </p>
    </div>
  );
}
