import sharp from 'sharp';
import { createHash } from 'node:crypto';
import { CloudError, MAX_IMAGE_BYTES, VIEWER_TARGET_WIDTH } from './contracts';
function detectedType(bytes: Buffer) {
    if (bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255)
        return 'image/jpeg';
    if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])))
        return 'image/png';
    if (bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP')
        return 'image/webp';
    throw new CloudError(400, 'invalid_image', 'The uploaded bytes are not an accepted raster image.');
}
export async function prepareCloudImage(original: Buffer, declaredType: string, declaredBytes: number) {
    if (typeof window !== 'undefined')
        throw new Error('Image verification is server-only.');
    if (original.length < 1 || original.length > MAX_IMAGE_BYTES || original.length !== declaredBytes)
        throw new CloudError(400, 'image_size_mismatch', 'The uploaded size does not match the reserved image.');
    if (detectedType(original) !== declaredType)
        throw new CloudError(400, 'image_type_mismatch', 'The uploaded type does not match the reserved image.');
    const image = sharp(original, { limitInputPixels: 80000000, failOn: 'warning' });
    try {
        const meta = await image.metadata();
        const width = meta.width ?? 0, height = meta.height ?? 0;
        if (!width || !height || width !== height * 2 || width * height > 80000000 || (meta.pages ?? 1) > 1 || (meta.orientation ?? 1) !== 1)
            throw new CloudError(400, 'invalid_panorama', 'Use a non-animated, correctly oriented 2:1 panorama up to 80 megapixels.');
        const viewerWidth = Math.min(width, VIEWER_TARGET_WIDTH), thumbnailWidth = Math.min(width, 512);
        const viewer = await sharp(original, { limitInputPixels: 80000000 }).resize({ width: viewerWidth, withoutEnlargement: true }).toColourspace('srgb').jpeg({ quality: 92, chromaSubsampling: '4:4:4' }).toBuffer();
        const thumbnail = await sharp(original, { limitInputPixels: 80000000 }).resize({ width: thumbnailWidth, withoutEnlargement: true }).toColourspace('srgb').jpeg({ quality: 80 }).toBuffer();
        return { width, height, viewerWidth, viewerHeight: viewerWidth / 2, belowTargetResolution: width < VIEWER_TARGET_WIDTH,
            sha256: createHash('sha256').update(original).digest('hex'), contentType: declaredType, bytes: original.length, viewer, thumbnail };
    }
    catch (error) {
        if (error instanceof CloudError)
            throw error;
        throw new CloudError(400, 'decode_failed', 'This panorama could not be safely decoded.');
    }
}
