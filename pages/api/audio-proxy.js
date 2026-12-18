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

// S3 bucket hosts, virtual-hosted (bucket.s3.amazonaws.com,
// bucket.s3.us-east-1.amazonaws.com, bucket.s3-us-east-1.amazonaws.com) or
// path-style (s3.amazonaws.com, s3.us-east-1.amazonaws.com).
const S3_HOST = /^([a-z0-9][a-z0-9.-]*\.)?s3([.-][a-z0-9-]+)?\.amazonaws\.com$/;

// Extra exact hostnames, comma-separated, e.g. a CloudFront media domain.
const EXTRA_HOSTS = (process.env.AUDIO_PROXY_EXTRA_HOSTS || '')
  .split(',')
  .map((h) => h.trim().toLowerCase())
  .filter(Boolean);

export function isAllowedAudioUrl(parsed) {
  const host = parsed.hostname.toLowerCase();
  if (parsed.username || parsed.password) return false;
  if (process.env.NODE_ENV !== 'production' && host === 'localhost') {
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  }
  if (parsed.protocol !== 'https:') return false;
  if (parsed.port && parsed.port !== '443') return false;
  return (
    S3_HOST.test(host) ||
    host === 'musiccpr.org' ||
    host.endsWith('.musiccpr.org') ||
    EXTRA_HOSTS.includes(host)
  );
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).end();
  }

  const { url } = req.query;
  if (!url) return res.status(400).json({ error: 'Missing url parameter' });

  // Only fetch media from S3 or our own hosts: not any *.amazonaws.com host
  // (that includes anyone's EC2 instance or bucket), and never follow a
  // redirect somewhere else.
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return res.status(400).json({ error: 'Invalid URL' });
  }
  if (!isAllowedAudioUrl(parsed)) {
    return res.status(403).json({ error: 'Domain not allowed' });
  }

  try {
    const upstream = await fetch(parsed.toString(), { redirect: 'manual' });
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
