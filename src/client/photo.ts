export async function compactPhoto(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  try {
    let edge = 1600;
    let quality = 0.85;
    let blob: Blob = file;
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext("2d");
      if (!context) break;
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const next = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
      if (!next) break;
      blob = next;
      if (blob.size < 900_000) break;
      quality = Math.max(0.45, quality - 0.12);
      edge = Math.round(edge * 0.75);
    }
    return blob;
  } finally {
    bitmap.close();
  }
}
