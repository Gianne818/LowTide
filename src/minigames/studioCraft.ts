/**
 * Crisp Tactile Vector (Apple Arcade / Monument Valley minimalist) toolkit
 * for LowTide Pocket Console minigames.
 *
 * Zero AI images, zero noisy grain textures, zero neon shadowBlur glows.
 * Pure sunlit matte surfaces, smooth geometric sculpting, and clean ambient shadows.
 */

export const TACTILE_PALETTE = {
    bgAlabaster: '#F6F4EE',
    bgAlabasterDeep: '#ECE9E0',
    bgSkyMist: '#EFF5F7',
    bgSkyMistDeep: '#E2EDF1',
    bgWarmSand: '#F5F1E8',
    bgWarmSandDeep: '#EAE4D7',
    bgSeafoam: '#EDF6F4',
    bgSeafoamDeep: '#DCEEEB',
    trayStone: '#E5DFD2',
    trayBorder: '#D2C9B8',
    socketRecess: '#D8D1C2',
    birchTop: '#E8DFCE',
    birchLip: '#D1C3AA',
    birchShadow: 'rgba(42, 54, 62, 0.10)',
    waterTop: '#CBECE9',
    waterBottom: '#AAD9D6',
    waterGrid: 'rgba(42, 92, 98, 0.14)',
    inkPrimary: '#2A363E',
    inkSecondary: '#5F717A',
    inkMuted: '#8998A0',
    accentGold: '#E8B339',
    accentCoral: '#E66B5B',
    accentTeal: '#3FB4A6',
    accentSky: '#4E8FE0',
} as const;

export type MinimalBackdropTheme = 'alabaster' | 'sky' | 'sand' | 'seafoam';

export interface TactileTrayOptions {
    fill?: string;
    lipColor?: string;
    borderColor?: string;
    lipDepth?: number;
    shadowOffsetY?: number;
}

export function studioRoundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
): void {
    const rad = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
}

/**
 * Clean sunlit daylight backdrop with soft top-left studio light.
 * Zero speckles, zero paper grain, zero dark corners.
 */
export function drawMinimalBackdrop(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    theme: MinimalBackdropTheme = 'alabaster',
): void {
    const stops: [string, string] =
        theme === 'sky'
            ? [TACTILE_PALETTE.bgSkyMist, TACTILE_PALETTE.bgSkyMistDeep]
            : theme === 'sand'
              ? [TACTILE_PALETTE.bgWarmSand, TACTILE_PALETTE.bgWarmSandDeep]
              : theme === 'seafoam'
                ? [TACTILE_PALETTE.bgSeafoam, TACTILE_PALETTE.bgSeafoamDeep]
                : [TACTILE_PALETTE.bgAlabaster, TACTILE_PALETTE.bgAlabasterDeep];

    ctx.save();
    const bg = ctx.createLinearGradient(0, 0, w * 0.35, h);
    bg.addColorStop(0, stops[0]);
    bg.addColorStop(1, stops[1]);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Soft top-left sunlit studio glow
    const glow = ctx.createRadialGradient(
        w * 0.16,
        h * 0.08,
        10,
        w * 0.22,
        h * 0.16,
        Math.max(w, h) * 0.72,
    );
    glow.addColorStop(0, 'rgba(255, 255, 255, 0.65)');
    glow.addColorStop(0.55, 'rgba(255, 255, 255, 0.18)');
    glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
}

/**
 * Matte sculpted board housing with layered ambient shadow (zero shadowBlur),
 * physical bottom depth lip, smooth fill, and crisp 1px top-edge highlight.
 */
export function drawTactileTray(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    radius: number,
    opts?: TactileTrayOptions,
): void {
    const fill = opts?.fill ?? TACTILE_PALETTE.trayStone;
    const lipColor = opts?.lipColor ?? TACTILE_PALETTE.trayBorder;
    const borderColor = opts?.borderColor ?? 'rgba(42, 54, 62, 0.08)';
    const lipDepth = opts?.lipDepth ?? 3;
    const shadowY = opts?.shadowOffsetY ?? 7;

    ctx.save();

    // Soft layered ambient contact shadows (zero shadowBlur)
    ctx.fillStyle = 'rgba(42, 54, 62, 0.05)';
    studioRoundRect(ctx, x - 3, y + shadowY + 2, w + 6, h + lipDepth, radius + 3);
    ctx.fill();

    ctx.fillStyle = 'rgba(42, 54, 62, 0.085)';
    studioRoundRect(ctx, x, y + shadowY - 1, w, h + lipDepth, radius + 1);
    ctx.fill();

    // Physical bottom depth lip
    ctx.fillStyle = lipColor;
    studioRoundRect(ctx, x, y + lipDepth, w, h, radius);
    ctx.fill();

    // Main sculpted matte surface
    ctx.fillStyle = fill;
    studioRoundRect(ctx, x, y, w, h, radius);
    ctx.fill();

    // Crisp hairline border
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1;
    studioRoundRect(ctx, x + 0.5, y + 0.5, w - 1, h - 1, radius);
    ctx.stroke();

    // Clean 1px top-edge white specular highlight
    ctx.save();
    studioRoundRect(ctx, x, y, w, h, radius);
    ctx.clip();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x + radius * 0.65, y + 1);
    ctx.lineTo(x + w - radius * 0.65, y + 1);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
}

/**
 * Crisp rounded pill badge for clean in-canvas labels.
 */
export function drawTactilePill(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    bg = 'rgba(255, 255, 255, 0.86)',
    border = 'rgba(42, 54, 62, 0.06)',
): void {
    const r = h * 0.5;
    ctx.save();
    // Whisper-light grounded contact shadow
    ctx.fillStyle = 'rgba(42, 54, 62, 0.04)';
    studioRoundRect(ctx, x, y + 1.5, w, h, r);
    ctx.fill();

    ctx.fillStyle = bg;
    studioRoundRect(ctx, x, y, w, h, r);
    ctx.fill();

    if (border && border !== 'transparent') {
        ctx.strokeStyle = border;
        ctx.lineWidth = 1;
        studioRoundRect(ctx, x + 0.5, y + 0.5, w - 1, h - 1, r);
        ctx.stroke();
    }
    ctx.restore();
}
