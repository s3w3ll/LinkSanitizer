
"use client";

import { useState, useEffect, useCallback, useRef } from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Clipboard, Check, Youtube, AlertTriangle, RotateCcw, Sparkles, Settings, Trash2, X, PlusCircle, Flag } from 'lucide-react';
import { useToast } from "@/hooks/use-toast";
import { cn } from '@/lib/utils';
import { getLinkPreview, isPreviewable, PREVIEW_LIMIT_MESSAGE } from '@/lib/getLinkPreview';
import LinkPreviewDisplay from '@/components/ui/link-preview-display';
import { DEFAULT_TRACKING_PARAMS, mergeNewDefaults, stripsAllParams } from '@/lib/tracking-params';
import { buildReportUrl, looksLikeParamName, type ReportKind } from '@/lib/report-issue';

const LOCALSTORAGE_PARAMS_KEY = 'linkSanitizer_customTrackingParams';
// The defaults that existed when the visitor's list was last saved, so new ones can be told apart.
const LOCALSTORAGE_KNOWN_DEFAULTS_KEY = 'linkSanitizer_knownDefaultParams';

// Returns null for a missing, unparseable or wrongly shaped value, so one bad key
// can't take down the others it's read alongside.
function readStringArray(key: string): string[] | null {
  const raw = localStorage.getItem(key);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.every(p => typeof p === 'string') ? parsed : null;
  } catch {
    console.warn(`Ignoring unreadable localStorage value for ${key}`);
    return null;
  }
}

interface SanitizeResult {
  cleaned: string;
  timestamp: string | null;
  error?: string;
  wasSanitized: boolean;
  suggestedParams?: string[];
  removedParams?: string[]; // names only (lowercased), for "this broke my link" reports
}

interface LinkPreviewData {
  title?: string;
  description?: string;
  imageUrl?: string;
  siteName?: string;
  iconUrl?: string;
}

interface RawParam {
  key: string;
  value: string;
  /** The parameter exactly as it appeared in the link, e.g. `amp` or `q=a%20b`. */
  segment: string;
}

/**
 * Splits a query or hash string into its parameters, keeping each one's original text.
 * Rebuilding through URLSearchParams would rewrite kept parameters (`?amp` becomes
 * `?amp=`, `%20` becomes `+`), which can break links that are otherwise left alone.
 */
function splitRawParams(raw: string): RawParam[] {
  return raw.split('&').filter(Boolean).map(segment => {
    // Decode one segment the same way URLSearchParams would.
    const [key = '', value = ''] = new URLSearchParams(segment).entries().next().value ?? [];
    return { key, value, segment };
  });
}

function sanitizeUrl(urlString: string, trackingParamsToRemove: string[]): SanitizeResult {
  if (!urlString.trim()) {
    return { cleaned: '', timestamp: null, wasSanitized: false, suggestedParams: [] };
  }

  let processedUrlString = urlString;
  if (!urlString.match(/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//i)) {
    processedUrlString = `https://${urlString}`;
  }

  try {
    const url = new URL(processedUrlString);
    const keptQuerySegments: string[] = [];
    let youtubeTimestampSeconds: number | null = null;
    let paramRemoved = false;
    const foundNonBlockedQueryKeys = new Set<string>();
    const removedKeys = new Set<string>();

    const lowercasedTrackingParams = trackingParamsToRemove.map(p => p.toLowerCase());
    const isYoutube = url.hostname.includes('youtube.com') || url.hostname.includes('youtu.be');
    const removeAllQueryParams = stripsAllParams(url.hostname);

    for (const { key, value, segment } of splitRawParams(url.search.slice(1))) {
      const lowerKey = key.toLowerCase();
      if (isYoutube && lowerKey === 't') {
        keptQuerySegments.push(segment);
        const parsedTime = parseInt(value, 10);
        if (!isNaN(parsedTime)) {
          youtubeTimestampSeconds = parsedTime;
        }
      } else if (!removeAllQueryParams && !lowercasedTrackingParams.includes(lowerKey)) {
        keptQuerySegments.push(segment);
        foundNonBlockedQueryKeys.add(key);
      } else {
        paramRemoved = true;
        removedKeys.add(lowerKey);
      }
    }
    url.search = keptQuerySegments.join('&');

    const foundNonBlockedHashKeys = new Set<string>();
    if (url.hash && url.hash.length > 1 && url.hash.includes('=')) {
      const keptHashSegments: string[] = [];
      let actualHashChangeMade = false;

      for (const { key, segment } of splitRawParams(url.hash.substring(1))) {
        const lowerKey = key.toLowerCase();
        if (lowercasedTrackingParams.includes(lowerKey)) {
          paramRemoved = true;
          removedKeys.add(lowerKey);
          actualHashChangeMade = true;
        } else {
          keptHashSegments.push(segment);
          foundNonBlockedHashKeys.add(key);
        }
      }

      if (actualHashChangeMade) {
        const newHashString = keptHashSegments.join('&');
        url.hash = newHashString ? `#${newHashString}` : '';
      }
    }
    
    const cleaned = url.toString();

    let timestampDisplay: string | null = null;
    if (youtubeTimestampSeconds !== null) {
      const hours = Math.floor(youtubeTimestampSeconds / 3600);
      const minutes = Math.floor((youtubeTimestampSeconds % 3600) / 60);
      const seconds = youtubeTimestampSeconds % 60;
      timestampDisplay = `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    }

    const suggestedParams = Array.from(new Set([...foundNonBlockedQueryKeys, ...foundNonBlockedHashKeys]));

    return {
      cleaned, timestamp: timestampDisplay, wasSanitized: paramRemoved, error: undefined,
      suggestedParams, removedParams: Array.from(removedKeys),
    };
  } catch (e) {
    try {
      new URL(urlString); 
      return { cleaned: urlString, timestamp: null, error: "Could not process this URL type. Displaying original.", wasSanitized: false, suggestedParams: [] };
    } catch (originalError) {
      return { cleaned: '', timestamp: null, error: "Invalid URL format. Please enter a valid web address.", wasSanitized: false, suggestedParams: [] };
    }
  }
}

export default function LinkSanitizerCard() {
  const [originalUrl, setOriginalUrl] = useState('');
  const [cleanedUrl, setCleanedUrl] = useState('');
  const [youtubeTimestampDisplay, setYoutubeTimestampDisplay] = useState<string | null>(null);
  const [isCopied, setIsCopied] = useState(false);
  const [inputError, setInputError] = useState<string | null>(null);
  const [wasSanitized, setWasSanitized] = useState(false);
  const [suggestedParams, setSuggestedParams] = useState<string[]>([]);
  const [removedParams, setRemovedParams] = useState<string[]>([]);

  const [showPreview, setShowPreview] = useState(false);
  const [previewData, setPreviewData] = useState<LinkPreviewData | null>(null);
  const [isPreviewLoading, setIsPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const [trackingParams, setTrackingParams] = useState<string[]>(DEFAULT_TRACKING_PARAMS);
  const [newParameterInput, setNewParameterInput] = useState('');

  const { toast } = useToast();
  // Don't save until the stored list has been loaded, or the first render's defaults overwrite it.
  // State (not a ref) so it flips in the same render as the loaded list.
  const [hasLoadedParams, setHasLoadedParams] = useState(false);

  useEffect(() => {
    try {
      const storedParams = readStringArray(LOCALSTORAGE_PARAMS_KEY);
      if (storedParams) {
        const knownDefaults = readStringArray(LOCALSTORAGE_KNOWN_DEFAULTS_KEY);
        setTrackingParams(mergeNewDefaults(storedParams, knownDefaults, DEFAULT_TRACKING_PARAMS));
      }
    } catch (error) {
      console.error("Error loading tracking params from localStorage:", error);
      setTrackingParams(DEFAULT_TRACKING_PARAMS);
    }
    setHasLoadedParams(true);
  }, []);

  useEffect(() => {
    if (!hasLoadedParams) return;
    try {
      localStorage.setItem(LOCALSTORAGE_PARAMS_KEY, JSON.stringify(trackingParams));
      localStorage.setItem(LOCALSTORAGE_KNOWN_DEFAULTS_KEY, JSON.stringify(DEFAULT_TRACKING_PARAMS));
    } catch (error) {
      console.error("Error saving tracking params to localStorage:", error);
      toast({
        title: "Error",
        description: "Could not save custom tracking parameters. Your changes might not persist.",
        variant: "destructive",
      });
    }
  }, [trackingParams, hasLoadedParams, toast]);

  // The free preview service allows only a few requests a day per IP address, so:
  // wait until typing stops, skip half-typed URLs, reuse earlier previews, and pause after a 429.
  const previewCache = useRef(new Map<string, { data: LinkPreviewData | null; error: string | null }>());
  const previewPausedUntil = useRef(0);

  useEffect(() => {
    if (!cleanedUrl || inputError || !isPreviewable(cleanedUrl)) {
      setShowPreview(false);
      setPreviewData(null);
      setPreviewError(null);
      setIsPreviewLoading(false);
      return;
    }

    setShowPreview(true);
    const cached = previewCache.current.get(cleanedUrl);
    if (cached) {
      setPreviewData(cached.data);
      setPreviewError(cached.error);
      setIsPreviewLoading(false);
      return;
    }
    if (Date.now() < previewPausedUntil.current) {
      setPreviewData(null);
      setPreviewError(PREVIEW_LIMIT_MESSAGE);
      setIsPreviewLoading(false);
      return;
    }

    setPreviewData(null);
    setPreviewError(null);
    setIsPreviewLoading(true);
    let stale = false; // set when the URL changes again, so an old response can't overwrite a newer one
    const timer = setTimeout(async () => {
      const result = await getLinkPreview(cleanedUrl);
      if (result.rateLimitedUntil) {
        previewPausedUntil.current = result.rateLimitedUntil;
      } else {
        previewCache.current.set(cleanedUrl, { data: result.data, error: result.error });
      }
      if (stale) return;
      setPreviewData(result.data);
      setPreviewError(result.error);
      setIsPreviewLoading(false);
    }, 700);

    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [cleanedUrl, inputError]);


  useEffect(() => {
    if (originalUrl.trim() === '') {
      setCleanedUrl('');
      setYoutubeTimestampDisplay(null);
      setInputError(null);
      setWasSanitized(false);
      setSuggestedParams([]);
      setRemovedParams([]);
      return;
    }

    const result = sanitizeUrl(originalUrl, trackingParams);
    setCleanedUrl(result.cleaned);
    setYoutubeTimestampDisplay(result.timestamp);
    setInputError(result.error || null);
    setWasSanitized(result.wasSanitized && !result.error);
    setSuggestedParams(result.suggestedParams || []);
    setRemovedParams(result.removedParams || []);
    // The preview follows cleanedUrl in its own effect above.
  }, [originalUrl, trackingParams]);


  const handleCopy = useCallback(async () => {
    if (!cleanedUrl || inputError) return;
    try {
      await navigator.clipboard.writeText(cleanedUrl);
      setIsCopied(true);
      toast({
        description: (
          <div className="flex items-center gap-2">
            <Check className="h-5 w-5 text-green-500" />
            <span>Copied to clipboard!</span>
          </div>
        ),
      });
      setTimeout(() => setIsCopied(false), 2000);
    } catch (err) {
      console.error("Failed to copy:", err);
      toast({
        title: "Error",
        description: "Could not copy link to clipboard.",
        variant: "destructive",
      });
    }
  }, [cleanedUrl, inputError, toast]);

  const handleResetOriginalUrl = () => {
    setOriginalUrl('');
  };

  const handleAddParameter = () => {
    const paramToAdd = newParameterInput.trim().toLowerCase();
    if (paramToAdd && !trackingParams.includes(paramToAdd)) {
      setTrackingParams(prevParams => [...prevParams, paramToAdd].sort());
      setNewParameterInput('');
      toast({ description: `Parameter "${paramToAdd}" added to block list.` });
    } else if (trackingParams.includes(paramToAdd)) {
      toast({ description: `Parameter "${paramToAdd}" is already in the block list.`, variant: "default" });
    } else if (!paramToAdd) {
       toast({ description: "Parameter cannot be empty.", variant: "destructive" });
    }
  };
  
  const handleQuickAddParameter = (paramToAdd: string) => {
    const lowerParamToAdd = paramToAdd.toLowerCase();
    if (lowerParamToAdd && !trackingParams.includes(lowerParamToAdd)) {
      setTrackingParams(prevParams => [...prevParams, lowerParamToAdd].sort());
      toast({ description: `Parameter "${lowerParamToAdd}" added to block list.` });
      // Suggested params will update automatically on re-sanitize
    }
  };

  const handleRemoveParameter = (paramToRemove: string) => {
    setTrackingParams(prevParams => prevParams.filter(p => p !== paramToRemove));
    toast({ description: `Parameter "${paramToRemove}" removed from block list.` });
  };

  const handleResetToDefaults = () => {
    setTrackingParams(DEFAULT_TRACKING_PARAMS);
    toast({ description: "Tracking parameters reset to defaults." });
  };

  // Report links carry only the host and parameter names (see lib/report-issue.ts).
  const reportUrl = (kind: ReportKind, params: string[]) => {
    let host = '';
    try { host = new URL(cleanedUrl).hostname; } catch { /* link only shows for a valid cleaned URL */ }
    const customisedList =
      trackingParams.length !== DEFAULT_TRACKING_PARAMS.length ||
      trackingParams.some(p => !DEFAULT_TRACKING_PARAMS.includes(p));
    return buildReportUrl(kind, { host, params, customisedList });
  };


  return (
    <Card className="w-full bg-white/75 dark:bg-white/5 backdrop-blur-xl border border-white/60 dark:border-white/10 shadow-2xl shadow-violet-200/30 dark:shadow-black/40">
      <CardHeader>
        <CardTitle className="text-2xl">Clean a link</CardTitle>
        <CardDescription>
          Paste a URL below. Tracking parameters are removed instantly as you type.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="space-y-2">
          <Label htmlFor="originalUrl" className="font-medium">Original URL</Label>
          <div className="flex gap-2 items-center">
            <Input
              id="originalUrl"
              type="text"
              placeholder="https://example.com/page?utm_source=news..."
              value={originalUrl}
              onChange={(e) => setOriginalUrl(e.target.value)}
              className={cn("text-base", inputError && "border-destructive focus-visible:ring-destructive")}
              aria-describedby="url-error"
              aria-invalid={!!inputError}
            />
            {originalUrl && (
              <Button variant="ghost" size="icon" onClick={handleResetOriginalUrl} aria-label="Clear input" className="shrink-0">
                <RotateCcw className="h-4 w-4" />
              </Button>
            )}
          </div>
          {inputError && (
            <p id="url-error" className="text-sm text-destructive flex items-center gap-1 pt-1">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              {inputError}
            </p>
          )}
        </div>

        {(cleanedUrl || (originalUrl.trim() !== '' && !inputError)) && (
          <div className="space-y-2 pt-2">
            <Label htmlFor="cleanedUrlOutput" className="font-medium">Cleaned URL</Label>
            {cleanedUrl && !inputError ? (
              <div className="flex items-center gap-2">
                <div
                  id="cleanedUrlOutput"
                  className="flex-grow p-2.5 bg-muted/50 rounded-md text-sm break-all min-h-[40px] border border-input leading-normal"
                  role="textbox"
                  aria-readonly="true"
                  tabIndex={0}
                >
                  {cleanedUrl}
                </div>
                <Button
                  onClick={handleCopy}
                  disabled={!cleanedUrl || isCopied}
                  className={cn(
                    "rounded-full bg-gradient-to-r from-primary to-violet-500 text-white hover:opacity-90 transition-all duration-200 shadow-md shadow-primary/25 shrink-0",
                    isCopied && "from-emerald-500 to-teal-500 shadow-emerald-300/30 scale-105"
                  )}
                  aria-label={isCopied ? "Copied" : "Copy cleaned URL"}
                >
                  {isCopied ? <Check className="h-4 w-4" /> : <Clipboard className="h-4 w-4" />}
                  <span className="ml-2 hidden sm:inline">{isCopied ? "Copied!" : "Copy"}</span>
                </Button>
              </div>
            ) : !inputError && originalUrl.trim() !== '' && (
              <div className="p-2.5 bg-muted/50 rounded-md text-sm text-muted-foreground min-h-[40px] border border-input">
                Processing... or enter a valid URL.
              </div>
            )}
            {wasSanitized && cleanedUrl && !inputError && (
              <p className="text-xs flex flex-wrap items-center gap-x-1 gap-y-0.5 pt-1">
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-green-700" />
                <span className="text-green-700">Tracking parameters removed successfully.</span>
                {/* Right where people notice a broken link: report what was removed (names only). */}
                <span className="text-muted-foreground">Cleaned link not working?</span>
                <a
                  href={reportUrl('broken', removedParams)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-primary hover:underline underline-offset-2"
                  title="Opens a GitHub issue with just the site and the removed parameter names"
                >
                  Report it
                </a>
              </p>
            )}
            {!wasSanitized && cleanedUrl && !inputError && originalUrl === cleanedUrl && (
              <p className="text-xs text-muted-foreground pt-1">No tracking parameters found to remove.</p>
            )}
          </div>
        )}

        {suggestedParams.length > 0 && !inputError && cleanedUrl && (
          <div className="pt-4 space-y-2">
            <Label className="font-medium text-sm">Other parameters in this link</Label>
            <p className="text-xs text-muted-foreground">These aren&apos;t on your block list. Most are needed by the page, but if one looks like a tracker you can block it.</p>
            <div className="flex flex-wrap gap-2">
              {suggestedParams.map((param) => (
                <Badge key={param} variant="outline" className="py-1 px-2.5 text-xs items-center font-mono border-accent/40 bg-accent/10 text-foreground hover:bg-accent/20 transition-colors">
                  <span className="mr-1.5">{param}</span>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => handleQuickAddParameter(param)}
                    className="h-5 w-5 hover:bg-primary/10 p-0.5 rounded-full"
                    aria-label={`Add ${param} to block list`}
                  >
                    <PlusCircle className="h-4 w-4 text-primary hover:text-primary/80" />
                  </Button>
                  {/* Suggest it for the default list: a GitHub issue with just the site and this name.
                      No flag when the "name" looks like data, which a report would have to hide anyway. */}
                  {looksLikeParamName(param) && <a
                    href={reportUrl('missed', [param])}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ml-0.5 grid h-5 w-5 place-items-center rounded-full hover:bg-primary/10"
                    aria-label={`Suggest blocking ${param} for everyone (opens a GitHub issue)`}
                    title="Suggest blocking this for everyone"
                  >
                    <Flag className="h-3.5 w-3.5 text-muted-foreground hover:text-primary" />
                  </a>}
                </Badge>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              <PlusCircle className="inline h-3 w-3 align-middle" /> blocks one for you.{' '}
              <Flag className="inline h-3 w-3 align-middle" /> suggests blocking it for everyone: it opens a GitHub
              issue with just the site and the parameter name, which you can check before posting.
            </p>
          </div>
        )}

        {showPreview && cleanedUrl && !inputError && (
          <LinkPreviewDisplay
            isLoading={isPreviewLoading}
            error={previewError}
            data={previewData}
            url={cleanedUrl}
          />
        )}

        {youtubeTimestampDisplay && !inputError && cleanedUrl && (
          <div className="space-y-1 pt-4">
            <div className="flex items-center gap-2 text-sm font-medium">
              <Youtube className="h-5 w-5 text-red-600 shrink-0" />
              <span>YouTube Timestamp Detected</span>
            </div>
            <p className="p-2 bg-muted/50 rounded-md text-sm">
              Original Timestamp: {youtubeTimestampDisplay} (hh:mm:ss)
            </p>
            <p className="text-xs text-muted-foreground">
              This timestamp has been preserved in the cleaned URL.
            </p>
          </div>
        )}

        <Accordion type="single" collapsible className="w-full pt-4">
          <AccordionItem value="item-1">
            <AccordionTrigger className="text-base hover:no-underline">
                <div className="flex items-center gap-2">
                    <Settings className="h-5 w-5" />
                    Manage Blocked Parameters
                </div>
            </AccordionTrigger>
            <AccordionContent className="pt-4 space-y-4">
              <div>
                <Label htmlFor="newParameter" className="font-medium">Add New Parameter to Block</Label>
                <div className="flex gap-2 mt-1">
                  <Input
                    id="newParameter"
                    type="text"
                    placeholder="e.g., my_tracker"
                    value={newParameterInput}
                    onChange={(e) => setNewParameterInput(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') handleAddParameter(); }}
                    className="text-sm"
                  />
                  <Button onClick={handleAddParameter} className="shrink-0 rounded-full bg-gradient-to-r from-primary to-violet-500 text-white hover:opacity-90 shadow-sm shadow-primary/20">Add</Button>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between items-center">
                    <Label className="font-medium">Currently Blocked Parameters ({trackingParams.length})</Label>
                    <Button variant="outline" size="sm" onClick={handleResetToDefaults} className="text-xs">
                        <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                        Reset to Defaults
                    </Button>
                </div>
                {trackingParams.length > 0 ? (
                  <div className="flex flex-wrap gap-2 p-3 border rounded-md bg-muted/30 max-h-60 overflow-y-auto">
                    {trackingParams.map((param) => (
                      <Badge key={param} variant="secondary" className="text-sm font-normal py-1 px-2.5 items-center hover:bg-primary/15 transition-colors">
                        <span className="mr-1.5">{param}</span>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleRemoveParameter(param)}
                          className="h-5 w-5 p-0.5 rounded-full hover:bg-destructive/20"
                          aria-label={`Remove ${param}`}
                        >
                          <X className="h-3.5 w-3.5 text-destructive/80 hover:text-destructive" />
                        </Button>
                      </Badge>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground p-3 border rounded-md bg-muted/30">No tracking parameters are currently being blocked.</p>
                )}
              </div>
            </AccordionContent>
          </AccordionItem>
        </Accordion>

      </CardContent>
      {cleanedUrl && !inputError && <CardFooter className="text-xs text-muted-foreground pt-4">
        Share your links without the extra baggage!
      </CardFooter>}
    </Card>
  );
}
