import * as THREE from 'three';
import type { PlacedMinnowStreamSpec } from '../zones/ZoneTypes';

export type GridLayer =
    | 'delta'
    | 'surfacePaint'
    | 'saltPaint'
    | 'valleyPaint'
    | 'paddyPaint'
    | 'grassMask'
    | 'fogMask'
    | 'transition'
    | 'blocked'
    | 'resource';

export interface TrackedPropEntry {
    readonly kind: string;
    readonly variant?: string;
    readonly object: THREE.Object3D;
    readonly saveable: boolean;
    dirty: boolean;
    yOffset: number;
    readonly dispose?: () => void;
}

export interface TransformSnapshot {
    readonly pos: THREE.Vector3;
    readonly rot: THREE.Euler;
    readonly scale: THREE.Vector3;
    readonly yOffset: number;
    readonly spawnKey?: string;
    readonly momentId?: string;
}

export interface GridCellChange {
    readonly idx: number;
    readonly before: number;
    readonly after: number;
}

export type EditorAction =
    | {
          readonly type: 'transform';
          readonly object: THREE.Object3D;
          readonly before: TransformSnapshot;
          readonly after: TransformSnapshot;
      }
    | {
          readonly type: 'spawn' | 'delete';
          readonly entry: TrackedPropEntry;
          readonly parent: THREE.Object3D;
      }
    | {
          readonly type: 'grid';
          readonly layer: GridLayer;
          readonly buffer: Float32Array | Uint8Array;
          readonly changes: readonly GridCellChange[];
          readonly extraBuffers?: readonly {
              readonly buffer: Float32Array | Uint8Array;
              readonly changes: readonly GridCellChange[];
          }[];
      }
    | {
          readonly type: 'minnowStreams';
          readonly before: readonly PlacedMinnowStreamSpec[];
          readonly after: readonly PlacedMinnowStreamSpec[];
      };

const MAX_HISTORY = 50;

export class EditorHistory {
    private undoStack: EditorAction[] = [];
    private redoStack: EditorAction[] = [];

    public get canUndo(): boolean {
        return this.undoStack.length > 0;
    }

    public get canRedo(): boolean {
        return this.redoStack.length > 0;
    }

    public push(action: EditorAction): void {
        this.disposeDetached(this.redoStack);
        this.redoStack = [];
        this.undoStack.push(action);
        if (this.undoStack.length > MAX_HISTORY) {
            const dropped = this.undoStack.shift();
            if (dropped) this.disposeDetached([dropped]);
        }
    }

    public popUndo(): EditorAction | undefined {
        const action = this.undoStack.pop();
        if (action) this.redoStack.push(action);
        return action;
    }

    public popRedo(): EditorAction | undefined {
        const action = this.redoStack.pop();
        if (action) this.undoStack.push(action);
        return action;
    }

    public clear(): void {
        this.disposeDetached(this.undoStack);
        this.disposeDetached(this.redoStack);
        this.undoStack = [];
        this.redoStack = [];
    }

    private disposeDetached(actions: readonly EditorAction[]): void {
        for (const a of actions) {
            if ((a.type === 'spawn' || a.type === 'delete') && a.entry.saveable && !a.entry.object.parent) {
                a.entry.dispose?.();
            }
        }
    }
}
