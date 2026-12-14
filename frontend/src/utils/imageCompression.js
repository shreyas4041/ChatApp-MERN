// Shrinks large photos in the browser before they are uploaded.
export const MAX_DIMENSION = 1920;
const MIN_BYTES = 300 * 1024; // smaller files are not worth re-encoding
const QUALITY = 0.82;

// GIFs are left alone (they would lose their animation).
export const isCompressible = (file) =>
  Boolean(file && /^image\/(jpeg|png|webp)$/.test(file.type) && file.size > MIN_BYTES);

export const fitWithin = (width, height, max = MAX_DIMENSION) => {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
};

// Returns a smaller copy, or the original file if that cannot be done or would
// not save anything.
export const compressImage = async (file) => {
  if (!isCompressible(file) || typeof window.createImageBitmap !== "function") return file;
  try {
    const bitmap = await window.createImageBitmap(file, { imageOrientation: "from-image" });
    const { width, height } = fitWithin(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    canvas.getContext("2d").drawImage(bitmap, 0, 0, width, height);
    bitmap.close?.();
    // WebP keeps the transparency a PNG or WebP may have; JPEG would not.
    const wanted = file.type === "image/jpeg" ? "image/jpeg" : "image/webp";
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, wanted, QUALITY));
    if (!blob || blob.type !== wanted || blob.size >= file.size) return file;
    const extension = wanted === "image/jpeg" ? "jpg" : "webp";
    const name = `${file.name.replace(/\.[^.]+$/, "")}.${extension}`;
    return new File([blob], name, { type: wanted, lastModified: file.lastModified });
  } catch {
    return file;
  }
};
