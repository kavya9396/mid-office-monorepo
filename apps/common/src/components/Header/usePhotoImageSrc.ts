import { useEffect, useState } from "react";

const PDF_DATA_URL_PREFIX = "data:application/pdf";
const TARGET_WIDTH_PX = 600;

function isPdfDataUrl(src: string | undefined): src is string {
  return typeof src === "string" && src.toLowerCase().startsWith(PDF_DATA_URL_PREFIX);
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** Renders page 1 of a `data:application/pdf` URL to a JPEG data URL. Returns `null` on failure. */
async function renderPdfFirstPage(pdfDataUrl: string): Promise<string | null> {
  const pdfjs = await import("pdfjs-dist");
  const { default: workerSrc } = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
  pdfjs.GlobalWorkerOptions.workerSrc = workerSrc;

  const pdf = await pdfjs.getDocument({ data: dataUrlToBytes(pdfDataUrl) }).promise;
  try {
    const page = await pdf.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: TARGET_WIDTH_PX / base.width });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const context = canvas.getContext("2d");
    if (!context) return null;
    await page.render({ canvasContext: context, viewport }).promise;
    return canvas.toDataURL("image/jpeg", 0.85);
  } finally {
    await pdf.destroy();
  }
}

/**
 * Returns a URL that `<img>` can display. Image URLs pass through unchanged; a PDF data URL
 * (the DRS `photo.dataBase64` is sometimes a one-page PDF) is rendered to an image first.
 * While a PDF is converting, or if conversion fails, `undefined` is returned.
 */
export function usePhotoImageSrc(src: string | undefined): string | undefined {
  const [converted, setConverted] = useState<{ source: string; image: string | null } | null>(null);

  useEffect(() => {
    if (!isPdfDataUrl(src)) return undefined;
    let cancelled = false;
    renderPdfFirstPage(src)
      .then((image) => {
        if (!cancelled) setConverted({ source: src, image });
      })
      .catch(() => {
        if (!cancelled) setConverted({ source: src, image: null });
      });
    return () => {
      cancelled = true;
    };
  }, [src]);

  if (!isPdfDataUrl(src)) return src;
  return converted?.source === src ? (converted.image ?? undefined) : undefined;
}
