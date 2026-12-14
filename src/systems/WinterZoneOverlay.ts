import * as THREE from 'three';
import { SeasonalZoneOverlay } from './SeasonalZoneOverlay';

/**
 * Winter/Christmas facade over the reusable `SeasonalZoneOverlay` system,
 * pre-configured to the `'winterSnow'` theme preset.
 */
export class WinterZoneOverlay extends SeasonalZoneOverlay {
    constructor(scene: THREE.Scene) {
        super(scene, 'winterSnow');
    }
}
