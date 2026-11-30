import type { CloakId } from '../assets/palettes/cosmetics';
import type { TimeMode } from '../assets/palettes/timePalettes';

export interface GameEvents {
    'audio:init': void;
    'state:changed': void;
    'time:changed': TimeMode;
    'tide:changed': boolean;
    'cosmetics:changed': { cloakColor: CloakId; wearHat: boolean };
    'moment:unlocked': { id: string; title: string };
    'player:moved': void;
    'interact:trigger': void;
    'ripple:spawn': { x: number; z: number; strength?: number };
}

type Handler<T> = (payload: T) => void;

export class EventBus {
    private listeners = new Map<keyof GameEvents, Set<Handler<any>>>();

    on<K extends keyof GameEvents>(event: K, handler: Handler<GameEvents[K]>): () => void {
        if (!this.listeners.has(event)) {
            this.listeners.set(event, new Set());
        }
        this.listeners.get(event)!.add(handler);
        return () => this.listeners.get(event)?.delete(handler);
    }

    emit<K extends keyof GameEvents>(event: K, ...args: GameEvents[K] extends void ? [] : [GameEvents[K]]): void {
        const set = this.listeners.get(event);
        if (!set) return;
        for (const fn of set) {
            fn(args[0]);
        }
    }
}