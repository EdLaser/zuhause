/**
 * Turns a chosen file (photo, scan or PDF) into the image stored as a plan's underlay:
 * one page, upright, at most MAX_SCAN_PX on its long side.
 */

/** Long side of the stored image: a 15 m flat at 5 mm per pixel, enough to see wall faces. */
export const MAX_SCAN_PX = 3000;
/** Long side of the image recognition runs on; keeps it well under a second on a phone. */
export const ANALYSIS_PX = 2000;

export type ScanFileError = "unreadable" | "empty-pdf";

/** A chosen file, ready to render any of its pages. */
export interface ScanSource {
  name: string;
  pages: number;
  /** PDFs are drawings: stored lossless. Photos and scans are stored compressed. */
  lineDrawing: boolean;
  /** Renders a page (1-based) at most `maxPx` on its long side. */
  render(page: number, maxPx: number): Promise<HTMLCanvasElement>;
  close(): void;
}

const isPdf = (file: File) => file.type === "application/pdf" || /\.pdf$/i.test(file.name);

function canvasOf(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return canvas;
}

async function imageSource(file: File): Promise<ScanSource> {
  let bitmap: ImageBitmap;
  try {
    // Photos come upright: the browser applies the camera's orientation tag.
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("unreadable" satisfies ScanFileError);
  }
  return {
    name: file.name,
    pages: 1,
    lineDrawing: false,
    async render(_page, maxPx) {
      const k = Math.min(1, maxPx / Math.max(bitmap.width, bitmap.height));
      const canvas = canvasOf(bitmap.width * k, bitmap.height * k);
      const ctx = canvas.getContext("2d")!;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      return canvas;
    },
    close: () => bitmap.close(),
  };
}

async function pdfSource(file: File): Promise<ScanSource> {
  // pdf.js is large: load it only when someone actually picks a PDF.
  const pdfjs = await import("pdfjs-dist");
  const { default: workerSrc } = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
  pdfjs.GlobalWorkerOptions.workerSrc = workerSrc;
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  let doc: Awaited<typeof task.promise>;
  try {
    doc = await task.promise;
  } catch {
    throw new Error("unreadable" satisfies ScanFileError);
  }
  if (doc.numPages < 1) throw new Error("empty-pdf" satisfies ScanFileError);
  return {
    name: file.name,
    pages: doc.numPages,
    lineDrawing: true,
    async render(page, maxPx) {
      const p = await doc.getPage(page);
      const base = p.getViewport({ scale: 1 });
      // Plans are line drawings: render sharp, up to the size limit (and at most 6× the page).
      const scale = Math.min(6, maxPx / Math.max(base.width, base.height));
      const viewport = p.getViewport({ scale });
      const canvas = canvasOf(viewport.width, viewport.height);
      const ctx = canvas.getContext("2d")!;
      // Transparent PDF pages render on paper, not black.
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await p.render({ canvas, canvasContext: ctx, viewport }).promise;
      return canvas;
    },
    close: () => void task.destroy(),
  };
}

/** Opens a photo, scan or PDF. Rejects with a ScanFileError message. */
export const openScanFile = (file: File): Promise<ScanSource> =>
  isPdf(file) ? pdfSource(file) : imageSource(file);

/** Rotates a rendered page clockwise by a multiple of 90°. */
export function rotateCanvas(source: HTMLCanvasElement, quarterTurns: number): HTMLCanvasElement {
  const turns = ((quarterTurns % 4) + 4) % 4;
  if (turns === 0) return source;
  const sideways = turns % 2 === 1;
  const canvas = canvasOf(
    sideways ? source.height : source.width,
    sideways ? source.width : source.height,
  );
  const ctx = canvas.getContext("2d")!;
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((turns * Math.PI) / 2);
  ctx.drawImage(source, -source.width / 2, -source.height / 2);
  return canvas;
}

const toBlob = (canvas: HTMLCanvasElement, type: string, quality?: number) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode"))), type, quality),
  );

/**
 * Encodes the page for upload. Line drawings (PDFs) stay lossless PNG; photos become WebP,
 * or JPEG where the browser cannot write WebP.
 */
export async function encodeScan(canvas: HTMLCanvasElement, lineDrawing: boolean): Promise<Blob> {
  if (lineDrawing) {
    const png = await toBlob(canvas, "image/png");
    if (png.size < 8 * 1024 * 1024) return png;
  }
  const webp = await toBlob(canvas, "image/webp", 0.9);
  return webp.type === "image/webp" ? webp : toBlob(canvas, "image/jpeg", 0.9);
}

/** Grey values of an image, scaled to at most ANALYSIS_PX, for recognition. */
export async function scanPixels(blob: Blob) {
  const bitmap = await createImageBitmap(blob);
  const k = Math.min(1, ANALYSIS_PX / Math.max(bitmap.width, bitmap.height));
  const canvas = canvasOf(bitmap.width * k, bitmap.height * k);
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  /** Analysis pixels per stored image pixel. */
  const factor = canvas.width / bitmap.width;
  bitmap.close();
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return { rgba: data, width: canvas.width, height: canvas.height, factor };
}
