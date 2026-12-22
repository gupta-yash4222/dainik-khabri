export interface PixelArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Adjustments {
  brightness: number;
  contrast: number;
  grayscale: boolean;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not load image."));
    image.src = src;
  });
}

function context2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not supported.");
  return ctx;
}

/** Reads a photo, applies its EXIF orientation and shrinks it to keep uploads small. */
export async function photoToDataUrl(file: File, maxDimension: number): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const image = await loadImage(url);
    const scale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.naturalWidth * scale);
    canvas.height = Math.round(image.naturalHeight * scale);
    context2d(canvas).drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function applyAdjustments(data: ImageData, { brightness, contrast, grayscale }: Adjustments) {
  const px = data.data;
  for (let i = 0; i < px.length; i += 4) {
    let r = px[i] * brightness;
    let g = px[i + 1] * brightness;
    let b = px[i + 2] * brightness;
    if (grayscale) {
      const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
      r = g = b = luminance;
    }
    px[i] = (r - 128) * contrast + 128;
    px[i + 1] = (g - 128) * contrast + 128;
    px[i + 2] = (b - 128) * contrast + 128;
  }
}

function fitFont(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, startSize: number) {
  let size = startSize;
  ctx.font = `600 ${size}px system-ui, sans-serif`;
  while (size > 10 && ctx.measureText(text).width > maxWidth) {
    size -= 1;
    ctx.font = `600 ${size}px system-ui, sans-serif`;
  }
}

/** Crops and straightens the newspaper photo, improves readability and adds a caption strip. */
export async function renderClipping(
  src: string,
  area: PixelArea,
  rotation: number,
  adjustments: Adjustments,
  caption: string,
): Promise<string> {
  const image = await loadImage(src);
  const radians = (rotation * Math.PI) / 180;
  const boundsWidth =
    Math.abs(Math.cos(radians) * image.width) + Math.abs(Math.sin(radians) * image.height);
  const boundsHeight =
    Math.abs(Math.sin(radians) * image.width) + Math.abs(Math.cos(radians) * image.height);

  const rotated = document.createElement("canvas");
  rotated.width = Math.round(boundsWidth);
  rotated.height = Math.round(boundsHeight);
  const rctx = context2d(rotated);
  rctx.fillStyle = "#ffffff";
  rctx.fillRect(0, 0, rotated.width, rotated.height);
  rctx.translate(rotated.width / 2, rotated.height / 2);
  rctx.rotate(radians);
  rctx.drawImage(image, -image.width / 2, -image.height / 2);

  const crop = document.createElement("canvas");
  crop.width = Math.max(1, Math.round(area.width));
  crop.height = Math.max(1, Math.round(area.height));
  const cctx = context2d(crop);
  cctx.drawImage(rotated, area.x, area.y, area.width, area.height, 0, 0, crop.width, crop.height);
  const pixels = cctx.getImageData(0, 0, crop.width, crop.height);
  applyAdjustments(pixels, adjustments);
  cctx.putImageData(pixels, 0, 0);

  return withCaption(crop, caption);
}

/** Scales an image to at most 1600 px and adds a strip with the citation underneath. */
function withCaption(source: HTMLCanvasElement | HTMLImageElement, caption: string): string {
  const sourceWidth = source instanceof HTMLImageElement ? source.naturalWidth : source.width;
  const sourceHeight = source instanceof HTMLImageElement ? source.naturalHeight : source.height;
  const scale = Math.min(1, 1600 / Math.max(sourceWidth, sourceHeight));
  const width = Math.round(sourceWidth * scale);
  const height = Math.round(sourceHeight * scale);
  const padding = Math.max(12, Math.round(width * 0.025));
  const fontSize = Math.max(14, Math.round(width * 0.035));
  const stripHeight = fontSize + padding * 2;

  const output = document.createElement("canvas");
  output.width = width;
  output.height = height + stripHeight;
  const octx = context2d(output);
  octx.fillStyle = "#ffffff";
  octx.fillRect(0, 0, output.width, output.height);
  octx.drawImage(source, 0, 0, width, height);
  octx.fillStyle = "#1c1917";
  octx.fillRect(0, height, width, 2);
  fitFont(octx, caption, width - padding * 2, fontSize);
  octx.textBaseline = "middle";
  octx.fillText(caption, padding, height + stripHeight / 2, width - padding * 2);
  return output.toDataURL("image/jpeg", 0.9);
}

/** Loads an image from this app's origin (or a data URL) and adds the citation strip. */
export async function captionImage(src: string, caption: string): Promise<string> {
  return withCaption(await loadImage(src), caption);
}
