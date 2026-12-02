export interface TouchJoystickCallbacks {
    readonly onMoveStart?: () => void;
}

/**
 * Floating virtual thumbstick rendered inside #mobile-stick on touch devices.
 * Expanding touchstart anywhere inside the lower-left zone anchors the ring there
 * and rotates a directional arrow while swiping.
 */
export class TouchJoystick {
    public readonly vector = { x: 0, y: 0 };

    private readonly elBase = document.getElementById('mobile-stick');
    private readonly elRing = document.getElementById('mobile-stick-ring');
    private readonly elArrow = document.getElementById('mobile-stick-arrow');
    private readonly elKnob = document.getElementById('mobile-stick-knob');
    private readonly maxRadius = 44;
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
                this.anchorRingAt(t.clientX, t.clientY);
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
        if (this.elRing) {
            this.elRing.style.left = '';
            this.elRing.style.top = '';
            this.elRing.style.bottom = '';
            this.elRing.classList.remove('is-swiping');
        }
        if (this.elArrow) {
            this.elArrow.style.opacity = '0';
        }
        if (this.elKnob) {
            this.elKnob.style.transform = 'translate3d(0px, 0px, 0)';
        }
    }

    private anchorRingAt(clientX: number, clientY: number): void {
        if (!this.elBase || !this.elRing) return;
        const rect = this.elBase.getBoundingClientRect();
        const half = this.elRing.offsetWidth * 0.5 || 56;
        const localX = Math.max(8, Math.min(rect.width - half * 2 - 8, clientX - rect.left - half));
        const localY = Math.max(8, Math.min(rect.height - half * 2 - 8, clientY - rect.top - half));
        this.elRing.style.left = `${localX.toFixed(1)}px`;
        this.elRing.style.top = `${localY.toFixed(1)}px`;
        this.elRing.style.bottom = 'auto';
        this.centerX = rect.left + localX + half;
        this.centerY = rect.top + localY + half;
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
        if (this.elArrow && this.elRing) {
            if (norm >= this.deadzone) {
                const deg = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
                this.elArrow.style.transform = `rotate(${deg.toFixed(1)}deg)`;
                this.elArrow.style.opacity = String(Math.min(1, norm * 1.25));
                this.elRing.classList.add('is-swiping');
            } else {
                this.elArrow.style.opacity = '0';
                this.elRing.classList.remove('is-swiping');
            }
        }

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
