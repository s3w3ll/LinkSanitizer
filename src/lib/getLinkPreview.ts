interface LinkPreviewData {
  title?: string;
  description?: string;
  imageUrl?: string;
  siteName?: string;
  iconUrl?: string;
}

interface LinkPreviewResult {
  data: LinkPreviewData | null;
  error: string | null;
  /** Set when the service's free limit is used up: don't ask again before this time (ms). */
  rateLimitedUntil?: number;
}

export const PREVIEW_LIMIT_MESSAGE =
  "Previews are paused: the free preview service's limit has been reached for now. " +
  'Your cleaned link is not affected.';

// When the service doesn't say when its limit resets, wait this long before trying again.
const DEFAULT_RATE_LIMIT_PAUSE_MS = 15 * 60 * 1000;

// A link worth previewing: http(s) with a real-looking domain, so half-typed input such as
// "https://h/" isn't sent to the service.
export function isPreviewable(url: string): boolean {
  try {
    const { protocol, hostname } = new URL(url);
    return (protocol === 'https:' || protocol === 'http:') && /\.[a-z]{2,}$|\.xn--[a-z0-9-]+$/i.test(hostname);
  } catch {
    return false;
  }
}

// Uses the microlink.io free API — CORS-enabled, no key needed for basic use. The free plan
// allows a small number of requests per day per IP address, so callers should debounce and cache.
export async function getLinkPreview(url: string): Promise<LinkPreviewResult> {
  try {
    const apiUrl = `https://api.microlink.io/?url=${encodeURIComponent(url)}`;
    const response = await fetch(apiUrl, {
      signal: AbortSignal.timeout(8000),
    });

    if (response.status === 429) {
      // x-rate-limit-reset is a Unix time in seconds, when the service sends it.
      const reset = Number(response.headers.get('x-rate-limit-reset')) * 1000;
      const rateLimitedUntil = reset > Date.now() ? reset : Date.now() + DEFAULT_RATE_LIMIT_PAUSE_MS;
      return { data: null, error: PREVIEW_LIMIT_MESSAGE, rateLimitedUntil };
    }

    if (!response.ok) {
      return { data: null, error: `Preview service returned status ${response.status}` };
    }

    const json = await response.json();

    if (json.status !== 'success') {
      return { data: { siteName: new URL(url).hostname }, error: 'Could not load preview.' };
    }

    const d = json.data;
    return {
      data: {
        title: d.title || undefined,
        description: d.description || undefined,
        imageUrl: d.image?.url || undefined,
        siteName: d.publisher || new URL(url).hostname,
        iconUrl: d.logo?.url || undefined,
      },
      error: null,
    };
  } catch (error: any) {
    if (error.name === 'AbortError') {
      return { data: null, error: 'Fetching preview timed out.' };
    }
    return { data: null, error: 'Could not fetch link preview.' };
  }
}
