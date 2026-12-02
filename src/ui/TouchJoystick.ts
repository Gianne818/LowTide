export interface TouchJoystickCallbacks {
    readonly onMoveStart?: () => void;
}

/**
 * Floating virtual thumbstick rendered inside #mobile-stick on touch devices.
 */
export class TouchJoystick {
    public readonly vector = { x: 0, y: 0 };

    private readonly elBase = document.getElementById('mobile-stick');
    private readonly elKnob = document.getElementById('mobile-stick-knob');
    private readonly maxRadius = 34;
    private readonly deadzone = 0.12;
    private activeTouchId: number | null = null;
    private centerX = 0;
    private centerY = 0;

    constructor(callbacks: TouchJoystickCallbacks = {}) {
        const el = this.elBase;
        if (!el) return;

        el.addEventListener(
            'touchstart',
            (e) => {
                if (this.activeTouchId !== null || e.changedTouches.length === 0) return;
                e.preventDefault();
                e.stopPropagation();
                const t = e.changedTouches[0]!;
                this.activeTouchId = t.identifier;
                this.centerX = t.clientX;
                this.centerY = t.clientY;
                callbacks.onMoveStart?.();
                this.updateFromPoint(t.clientX, t.clientY);
            },
            { passive: false },
        );

        el.addEventListener(
            'touchmove',
            (e) => {
                if (this.activeTouchId === null) return;
                const t = this.findTouch(e.touches, this.activeTouchId);
                if (!t) return;
                e.preventDefault();
                e.stopPropagation();
                this.updateFromPoint(t.clientX, t.clientY);
            },
            { passive: false },
        );

        const endHandler = (e: TouchEvent): void => {
            if (this.activeTouchId === null) return;
            const ended = this.findTouch(e.changedTouches, this.activeTouchId);
            if (!ended) return;
            e.preventDefault();
            e.stopPropagation();
            this.reset();
        };

        el.addEventListener('touchend', endHandler, { passive: false });
        el.addEventListener('touchcancel', endHandler, { passive: false });
    }

    public get isActive(): boolean {
        return this.activeTouchId !== null;
    }

    public reset(): void {
        this.activeTouchId = null;
        this.vector.x = 0;
        this.vector.y = 0;
        if (this.elKnob) {
            this.elKnob.style.transform = 'translate3d(0px, 0px, 0)';
        }
    }

    private findTouch(list: TouchList, id: number): Touch | null {
        for (let i = 0; i < list.length; i++) {
            const t = list[i];
            if (t && t.identifier === id) return t;
        }
        return null;
    }

    private updateFromPoint(clientX: number, clientY: number): void {
        const dx = clientX - this.centerX;
        const dy = clientY - this.centerY;
        const dist = Math.hypot(dx, dy);
        const clamped = Math.min(this.maxRadius, dist);
        const nx = dist > 0.001 ? dx / dist : 0;
        const ny = dist > 0.001 ? dy / dist : 0;
        const kx = nx * clamped;
        const ky = ny * clamped;

        if (this.elKnob) {
            this.elKnob.style.transform = `translate3d(${kx.toFixed(1)}px, ${ky.toFixed(1)}px, 0)`;
        }

        const norm = clamped / this.maxRadius;
        if (norm < this.deadzone) {
            this.vector.x = 0;
            this.vector.y = 0;
            return;
        }
        const scaled = (norm - this.deadzone) / (1 - this.deadzone);
        this.vector.x = nx * scaled;
        this.vector.y = ny * scaled;
    }
}
