import { useEffect, useState } from 'react';
import { fetchBlob } from '../api/client';

const cache = new Map(); // url -> Promise<Blob>

/** Private files need the Authorization header, so <img src> can't be used directly. */
export function useAuthedObjectUrl(url) {
  // result is keyed by the url it belongs to, so "loading" is derived (no synchronous setState in the effect)
  const [result, setResult] = useState({ url: null, src: null, error: false });
  useEffect(() => {
    if (!url) return undefined;
    let alive = true;
    let objectUrl = null;
    let p = cache.get(url);
    if (!p) {
      p = fetchBlob(url).then((r) => r.blob);
      cache.set(url, p);
      p.catch(() => cache.delete(url));
    }
    p.then((blob) => {
      if (!alive) return;
      objectUrl = URL.createObjectURL(blob);
      setResult({ url, src: objectUrl, error: false });
    }).catch(() => alive && setResult({ url, src: null, error: true }));
    return () => {
      alive = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [url]);
  if (!url) return { src: null, loading: false, error: false };
  const ready = result.url === url;
  return { src: ready ? result.src : null, loading: !ready, error: ready && result.error };
}
