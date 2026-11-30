import * as THREE from 'three';
import { EventBus } from './EventBus';
import { GameStore } from './GameStore';

export type TapCallback = (ndc: THREE.Vector2) => void;

export class InputManager {
    readonly keys: Record<string, boolean> = {};
    private isOrbitDragging = false;
    private dragStartX = 0;
    private dragStartYaw = 0;
    private touchStartPos: { x: number; y: number } | null = null;
    private readonly ndc = new THREE.Vector2();

    constructor(
        private domElement: HTMLCanvasElement,
        private store: GameStore,
        private bus: EventBus,
        private onGroundTap: TapCallback,
        private onKeyMoveStart: () => void
    ) {
        this.bind();
    }

    private bind(): void {
        window.addEventListener('keydown', (e) => {
            const k = e.key.toLowerCase();
            if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
                this.bus.emit('audio:init');
                this.keys[k] = true;
                this.onKeyMoveStart();
                this.store.markMoved();
            } else if (e.code === 'Space' || k === 'e') {
                e.preventDefault();
                this.bus.emit('audio:init');
                this.bus.emit('interact:trigger');
            }
        });

        window.addEventListener('keyup', (e) => {
            this.keys[e.key.toLowerCase()] = false;
        });

        this.domElement.addEventListener('contextmenu', (e) => e.preventDefault());

        this.domElement.addEventListener('mousedown', (e) => {
            this.bus.emit('audio:init');
            if (e.button === 2) {
                this.isOrbitDragging = true;
                this.dragStartX = e.clientX;
                this.dragStartYaw = this.store.targetOrbitYaw;
            }
        });

        window.addEventListener('mousemove', (e) => {
            if (!this.isOrbitDragging) return;
            const dx = e.clientX - this.dragStartX;
            this.store.targetOrbitYaw = Math.max(-0.55, Math.min(0.55, this.dragStartYaw - dx * 0.004));
        });

        window.addEventListener('mouseup', () => {
            this.isOrbitDragging = false;
        });

        this.domElement.addEventListener(
            'wheel',
            (e) => {
                e.preventDefault();
                this.store.setZoom(this.store.targetZoom + (e.deltaY > 0 ? -0.1 : 0.1));
            },
            { passive: false }
        );

        this.domElement.addEventListener('click', (e) => {
            if (e.button !== 0) return;
            this.dispatchTap(e.clientX, e.clientY);
        });

        this.domElement.addEventListener(
            'touchstart',
            (e) => {
                this.bus.emit('audio:init');
                if (e.touches.length === 1) {
                    this.touchStartPos = { x: e.touches[0].clientX, y: e.touches[0].clientY };
                }
            },
            { passive: true }
        );

        this.domElement.addEventListener(
            'touchend',
            (e) => {
                if (this.touchStartPos && e.changedTouches.length === 1) {
                    const dx = e.changedTouches[0].clientX - this.touchStartPos.x;
                    const dy = e.changedTouches[0].clientY - this.touchStartPos.y;
                    if (Math.hypot(dx, dy) < 18) {
                        this.dispatchTap(e.changedTouches[0].clientX, e.changedTouches[0].clientY);
                    }
                }
                this.touchStartPos = null;
            },
            { passive: true }
        );
    }

    private dispatchTap(clientX: number, clientY: number): void {
        this.bus.emit('audio:init');
        const rect = this.domElement.getBoundingClientRect();
        this.ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
        this.ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
        this.onGroundTap(this.ndc);
    }
}