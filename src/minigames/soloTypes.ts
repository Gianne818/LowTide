export type SoloGameState = 'ready' | 'playing' | 'gameover';

export interface SoloHudSnapshot {
    readonly state: SoloGameState;
    readonly score: number;
    readonly primaryStatLabel?: string;
    readonly primaryStatValue?: string;
    readonly secondaryStatLabel?: string;
    readonly secondaryStatValue?: string;
    readonly actionLabel?: string | null;
    readonly actionDisabled?: boolean;
    readonly overMetricALabel: string;
    readonly overMetricAValue: string;
    readonly overMetricBLabel: string;
    readonly overMetricBValue: string;
}

export interface SoloGameOverResult {
    readonly score: number;
    readonly metricA: number;
    readonly metricB: number;
    readonly overMetricALabel: string;
    readonly overMetricAValue: string;
    readonly overMetricBLabel: string;
    readonly overMetricBValue: string;
}

export interface SoloGameCallbacks {
    readonly onSnapshot: (snap: SoloHudSnapshot) => void;
    readonly onGameOver: (result: SoloGameOverResult) => void;
}

export interface SoloCanvasGame {
    getState(): SoloGameState;
    setActive(next: boolean): void;
    resize(): void;
    startRun(): void;
    handleKeyDown?(code: string): boolean;
    handleKeyUp?(code: string): void;
    handlePrimaryAction?(): void;
    dispose(): void;
}
