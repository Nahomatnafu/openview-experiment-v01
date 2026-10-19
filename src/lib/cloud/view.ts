import type { ViewScene } from '../model';
import type { CloudScene } from './contracts';

export interface CloudAssetView {
    id: string;
    image: string;
    thumbnail: string;
    width: number;
    height: number;
    belowTargetResolution: boolean;
}
export interface CloudViewScene extends ViewScene {
    assetId: string;
    originalFilename: string;
    width: number;
    height: number;
    belowTargetResolution: boolean;
}

// Asset IDs identify stored bytes; scene IDs identify navigation positions.
// Never spread asset metadata over a scene: its id would break connections.
export function cloudViewScenes(scenes: CloudScene[], assets: Record<string, CloudAssetView>): CloudViewScene[] {
    return scenes.map(scene => {
        const asset = assets[scene.assetId];
        if (!asset || asset.id !== scene.assetId) throw Error('A tour image is unavailable. Reload to retry.');
        return { ...scene, image: asset.image, thumbnail: asset.thumbnail,
            width: asset.width, height: asset.height, belowTargetResolution: asset.belowTargetResolution };
    });
}
