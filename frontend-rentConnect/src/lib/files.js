import { fetchBlob } from '../api/client';

function filenameFrom(headers, fallback) {
  const cd = headers?.['content-disposition'] || '';
  const m = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(cd);
  return m ? decodeURIComponent(m[1]) : fallback;
}

/** Authenticated download (invoice PDFs, receipts, report exports, private attachments). */
export async function downloadFile(url, fallbackName = 'download') {
  const { blob, headers } = await fetchBlob(url);
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = filenameFrom(headers, fallbackName);
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 10000);
}

export async function openFile(url) {
  const { blob } = await fetchBlob(url);
  const href = URL.createObjectURL(blob);
  window.open(href, '_blank', 'noopener');
  setTimeout(() => URL.revokeObjectURL(href), 60000);
}

export const MAX_FILE = 5 * 1024 * 1024;
export function validateFiles(files, { allowPdf = false, max = 5, existing = 0 } = {}) {
  const ok = ['image/jpeg', 'image/png', 'image/webp', ...(allowPdf ? ['application/pdf'] : [])];
  const accepted = [];
  const errors = [];
  for (const f of files) {
    if (!ok.includes(f.type))
      errors.push(`${f.name}: unsupported type (${allowPdf ? 'JPG, PNG, WebP or PDF' : 'JPG, PNG or WebP'} only)`);
    else if (f.size > MAX_FILE) errors.push(`${f.name}: larger than 5 MB`);
    else if (existing + accepted.length >= max) errors.push(`You can attach at most ${max} files`);
    else accepted.push(f);
  }
  return { accepted, errors };
}
