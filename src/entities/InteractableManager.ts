export interface Interactable {
    readonly id: string;
    readonly x: number;
    readonly z: number;
    readonly radius: number;
    readonly requirePier?: boolean;
    /** Minimum seconds before this interactable can be triggered again. */
    readonly cooldown?: number;
    isAvailable?: () => boolean;
    getLabel(): string;
    action(): void;
}

export class InteractableManager {
    private items: Interactable[] = [];
    private active: Interactable | null = null;
    private readonly cooldownUntil = new Map<string, number>();

    public setInteractables(items: Interactable[]): void {
        this.items = [...items];
        this.active = null;
        this.cooldownUntil.clear();
    }

    public add(item: Interactable): void {
        this.remove(item.id);
        this.items.push(item);
    }

    public remove(id: string): void {
        this.items = this.items.filter((it) => it.id !== id);
        if (this.active?.id === id) this.active = null;
        this.cooldownUntil.delete(id);
    }

    public clear(): void {
        this.items = [];
        this.active = null;
        this.cooldownUntil.clear();
    }

    public getActive(): Interactable | null {
        return this.active;
    }

    private isOnCooldown(item: Interactable, nowMs: number): boolean {
        const until = this.cooldownUntil.get(item.id);
        if (until === undefined) return false;
        if (nowMs >= until) {
            this.cooldownUntil.delete(item.id);
            return false;
        }
        return true;
    }

    public update(playerX: number, playerZ: number, onPier: boolean): Interactable | null {
        const now = performance.now();
        let best: Interactable | null = null;
        let bestDist = Infinity;

        for (let i = 0; i < this.items.length; i++) {
            const it = this.items[i]!;
            if (it.requirePier && !onPier) continue;
            if (this.isOnCooldown(it, now)) continue;
            const d = Math.hypot(playerX - it.x, playerZ - it.z);
            if (d > it.radius || d >= bestDist) continue;
            if (it.isAvailable && !it.isAvailable()) continue;
            bestDist = d;
            best = it;
        }

        this.active = best;
        return best;
    }

    public triggerActive(): boolean {
        if (!this.active) return false;
        const now = performance.now();
        const item = this.active;
        if (this.isOnCooldown(item, now)) return false;
        if (item.isAvailable && !item.isAvailable()) return false;
        if (item.cooldown && item.cooldown > 0) {
            this.cooldownUntil.set(item.id, now + item.cooldown * 1000);
            this.active = null;
        }
        item.action();
        return true;
    }
}