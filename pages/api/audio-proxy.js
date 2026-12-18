/**
 * Server-side audio proxy for S3-hosted media files.
 *
 * In production the Django backend stores media on S3 and returns pre-signed
 * S3 URLs.  Browser-side fetches (especially from Web Workers) fail because
 * the S3 bucket has no CORS policy for the frontend origin.  This route
 * fetches on the server (Cloudflare Worker / Node dev server) where CORS
 * does not apply and streams the result back same-origin.
 */
const MAX_BYTES = 100 * 1024 * 1024;

// The media buckets the backend stores audio in. Each is reachable at a few
// S3 hostnames; set AUDIO_PROXY_BUCKETS (comma-separated) to add more, e.g.
// the dev bucket, and AUDIO_PROXY_EXTRA_HOSTS for other exact hostnames such
// as a CloudFront media domain.
const S3_REGIONS = ['', 'us-east-1', 'us-east-2', 'us-west-1', 'us-west-2'];
const list = (value) =>
  (value || '')
    .split(',')
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);
const BUCKETS = list(
  process.env.AUDIO_PROXY_BUCKETS ||
    'api-musiccpr-prod,musiccpr-dev-470473177829-app-storage',
);
const ALLOWED_HOSTS = [
  'musiccpr.org',
  'api.musiccpr.org',
  'dev-api.musiccpr.org',
  ...BUCKETS.flatMap((bucket) =>
    S3_REGIONS.map((region) =>
      region
        ? `${bucket}.s3.${region}.amazonaws.com`
        : `${bucket}.s3.amazonaws.com`,
    ),
  ),
  ...list(process.env.AUDIO_PROXY_EXTRA_HOSTS),
];

// The URL to fetch for a requested one, or null if it isn't allowed. The
// host comes from ALLOWED_HOSTS, never from the request, so a request can
// only choose the path within one of our media hosts.
export function allowedAudioUrl(parsed) {
  if (parsed.username || parsed.password) return null;
  const requested = parsed.hostname.toLowerCase();
  if (process.env.NODE_ENV !== 'production' && requested === 'localhost') {
    const port = parsed.port === '' ? '' : `:${Number(parsed.port)}`;
    return new URL(`${parsed.pathname}${parsed.search}`, `http://localhost${port}`);
  }
  if (parsed.protocol !== 'https:') return null;
  if (parsed.port && parsed.port !== '443') return null;
  const host = ALLOWED_HOSTS.find((h) => h === requested);
  if (!host) return null;
  return new URL(`${parsed.pathname}${parsed.search}`, `https://${host}`);
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).end();
  }

  const { url } = req.query;
  if (!url) return res.status(400).json({ error: 'Missing url parameter' });

  // Only fetch from our own media hosts (it used to be any *.amazonaws.com
  // host), and never follow a redirect somewhere else.
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return res.status(400).json({ error: 'Invalid URL' });
  }
  const target = allowedAudioUrl(parsed);
  if (!target) {
    return res.status(403).json({ error: 'Domain not allowed' });
  }

  try {
    const upstream = await fetch(target, { redirect: 'manual' });
    if (upstream.status >= 300 && upstream.status < 400) {
      return res.status(502).json({ error: 'Upstream redirected' });
    }
    if (!upstream.ok) return res.status(upstream.status).end();

    const contentType = upstream.headers.get('content-type') || '';
    if (
      contentType &&
      !/^(audio\/|video\/webm|application\/octet-stream|binary\/octet-stream)/i.test(
        contentType,
      )
    ) {
      return res.status(415).json({ error: 'Not an audio file' });
    }
    const declaredLength = Number(upstream.headers.get('content-length') || 0);
    if (declaredLength > MAX_BYTES) {
      return res.status(413).json({ error: 'File too large' });
    }

    const arrayBuffer = await upstream.arrayBuffer();
    if (arrayBuffer.byteLength > MAX_BYTES) {
      return res.status(413).json({ error: 'File too large' });
    }

    res.setHeader(
      'Content-Type',
      upstream.headers.get('content-type') || 'audio/mpeg',
    );
    res.setHeader('Content-Length', arrayBuffer.byteLength);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(Buffer.from(arrayBuffer));
  } catch (err) {
    console.error('audio-proxy: upstream fetch failed', err);
    res.status(502).json({ error: 'Upstream fetch failed' });
  }
}
