import { getDocument, PDFWorker } from './pdfjs/pdf.min.mjs';

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_PAGES = 50;
const MAX_TEXT_LENGTH = 24_000;
const WORKER_URL = new URL('./pdfjs/pdf.worker.min.mjs', import.meta.url);
const CMAP_URL = new URL('./pdfjs/cmaps/', import.meta.url).href;

async function readPage(page, budget) {
  const reader = page.streamTextContent().getReader();
  const parts = [];
  let length = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) return parts.join('').replace(/[ \t]+$/gm, '').trim();
      for (const { str, hasEOL } of value.items) {
        if (!str && !hasEOL) continue;
        length += str.length + Number(hasEOL);
        if (length > budget) throw new Error('PDF text exceeds the limit');
        parts.push(str);
        if (hasEOL) parts.push('\n');
      }
    }
  } finally {
    reader.releaseLock();
  }
}

export async function readPdf(file, cancellation) {
  if (!file.size || file.size > MAX_FILE_BYTES) throw new Error('PDF size is outside the limit');
  const signal = AbortSignal.any([cancellation, AbortSignal.timeout(15_000)]);
  signal.throwIfAborted();
  const interrupted = Promise.withResolvers();
  const abort = () => interrupted.reject(signal.reason);
  signal.addEventListener('abort', abort, { once: true });
  let port;
  let worker;
  let task;
  try {
    const data = await Promise.race([file.arrayBuffer(), interrupted.promise]);
    signal.throwIfAborted();
    port = new Worker(WORKER_URL, { type: 'module' });
    port.addEventListener('error', () => interrupted.reject(new Error('PDF worker failed')), { once: true });
    worker = new PDFWorker({ port });
    task = getDocument({
      data,
      worker,
      cMapUrl: CMAP_URL,
      cMapPacked: true,
      useWorkerFetch: false,
      disableFontFace: true,
      disableWorkerRendering: true,
      useSystemFonts: false,
      useWasm: false,
      isEvalSupported: false,
      enableXfa: false,
      maxImageSize: 0,
      stopAtErrors: true,
    });
    const pdf = await Promise.race([task.promise, interrupted.promise]);
    const pages = pdf.numPages;
    if (pages < 1 || pages > MAX_PAGES) throw new Error('PDF page count is outside the limit');
    const contents = [];
    let length = 0;
    for (let number = 1; number <= pages; number++) {
      const page = await Promise.race([pdf.getPage(number), interrupted.promise]);
      const text = await Promise.race([readPage(page, MAX_TEXT_LENGTH - length), interrupted.promise]);
      if (!text) continue;
      length += text.length + (contents.length ? 2 : 0);
      if (length > MAX_TEXT_LENGTH) throw new Error('PDF text exceeds the limit');
      contents.push(text);
    }
    if (!contents.length) throw new Error('PDF has no text');
    return { pages, text: contents.join('\n\n') };
  } finally {
    try {
      if (task) await Promise.race([task.destroy(), interrupted.promise]).catch(() => {});
    } finally {
      worker?.destroy();
      port?.terminate();
      signal.removeEventListener('abort', abort);
    }
  }
}
