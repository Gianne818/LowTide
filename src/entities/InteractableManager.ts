export interface Interactable {
    readonly id: string;
    readonly x: number;
    readonly z: number;
    readonly radius: number;
    readonly requirePier?: boolean;
    isAvailable?: () => boolean;
    getLabel(): string;
    action(): void;
}

export class InteractableManager {
    private items: Interactable[] = [];
    private active: Interactable | null = null;

    public setInteractables(items: Interactable[]): void {
        this.items = [...items];
        this.active = null;
    }

    public add(item: Interactable): void {
        this.items.push(item);
    }

    public clear(): void {
        this.items = [];
        this.active = null;
    }

    public getActive(): Interactable | null {
        return this.active;
    }

    public update(playerX: number, playerZ: number, onPier: boolean): Interactable | null {
        let best: Interactable | null = null;
        let bestDist = Infinity;

        for (let i = 0; i < this.items.length; i++) {
            const it = this.items[i]!;
            if (it.isAvailable && !it.isAvailable()) continue;
            if (it.requirePier && !onPier) continue;
            const d = Math.hypot(playerX - it.x, playerZ - it.z);
            if (d <= it.radius && d < bestDist) {
                bestDist = d;
                best = it;
            }
        }

        this.active = best;
        return best;
    }

    public triggerActive(): boolean {
        if (!this.active) return false;
        this.active.action();
        return true;
    }
}