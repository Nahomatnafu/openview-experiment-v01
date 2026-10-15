import { createId } from "./ids";
import type { Photo, Scene } from "./model";
export function validateImage(
  type: string,
  size: number,
  width: number,
  height: number,
) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(type))
    throw new Error("Choose a JPEG, PNG, or WebP image.");
  if (size > 50 * 1024 * 1024)
    throw new Error("This photo exceeds 50 MB. Choose a smaller copy.");
  if (!width || !height || width * height > 80_000_000)
    throw new Error("Use a panorama up to 80 megapixels.");
  if (Math.abs(width / height - 2) > 0.12)
    throw new Error("Use a 2:1 equirectangular 360° panorama.");
}
export async function preparePhoto(
  file: File,
  order: number,
): Promise<{ scene: Scene; photo: Photo }> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
    throw new Error("Choose a JPEG, PNG, or WebP image.");
  if (file.size > 50 * 1024 * 1024)
    throw new Error("This photo exceeds 50 MB.");
  const url = URL.createObjectURL(file);
  const image = new Image();
  try {
    image.src = url;
    await image.decode().catch(() => {
      throw new Error("This image could not be decoded.");
    });
    validateImage(
      file.type,
      file.size,
      image.naturalWidth,
      image.naturalHeight,
    );
    async function encode(maxWidth: number, quality: number) {
      const canvas = document.createElement("canvas");
      canvas.width = Math.min(image.naturalWidth, maxWidth);
      canvas.height = Math.round(
        (image.naturalHeight * canvas.width) / image.naturalWidth,
      );
      try {
        const context = canvas.getContext("2d");
        if (!context)
          throw new Error("Photo preparation is unavailable in this browser.");
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        return await new Promise<Blob>((resolve, reject) =>
          canvas.toBlob(
            (b) =>
              b ? resolve(b) : reject(new Error("Photo preparation failed.")),
            "image/jpeg",
            quality,
          ),
        );
      } finally {
        canvas.width = 0;
        canvas.height = 0;
      }
    }
    const id = createId();
    return {
      scene: {
        id,
        name:
          file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ") ||
          "Untitled scene",
        order,
      },
      photo: {
        id,
        original: file,
        panorama: await encode(3840, 0.85),
        thumbnail: await encode(512, 0.7),
      },
    };
  } finally {
    image.removeAttribute("src");
    URL.revokeObjectURL(url);
  }
}
