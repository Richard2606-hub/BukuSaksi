// BUG 5: phone photos are 3-5 MB; base64 inflates them ~1.33x and Vercel
// rejects request bodies over 4.5 MB. Downscale with a canvas to max 1600 px
// on the long edge and re-encode as JPEG ~0.8 before sending.

const MAX_EDGE = 1600;
const JPEG_QUALITY = 0.8;

export async function downscaleImage(file: File): Promise<string> {
  // File -> ImageBitmap (fast, off main decode path where available)
  let source: HTMLImageElement | ImageBitmap;
  let width: number;
  let height: number;
  try {
    const bitmap = await createImageBitmap(file);
    source = bitmap;
    width = bitmap.width;
    height = bitmap.height;
  } catch {
    // Fallback for browsers without createImageBitmap
    const url = URL.createObjectURL(file);
    try {
      const img = await loadImage(url);
      source = img;
      width = img.naturalWidth;
      height = img.naturalHeight;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  const scale = Math.min(1, MAX_EDGE / Math.max(width, height));
  const targetW = Math.max(1, Math.round(width * scale));
  const targetH = Math.max(1, Math.round(height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas tidak disokong oleh pelayar ini.");
  ctx.drawImage(source as CanvasImageSource, 0, 0, targetW, targetH);

  return canvas.toDataURL("image/jpeg", JPEG_QUALITY);
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Gagal membaca imej."));
    img.src = url;
  });
}

// One place to POST photos so both pages handle 413/oversize uniformly.
export async function postJson(url: string, body: unknown): Promise<Response> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return res;
}
