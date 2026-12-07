import * as THREE from 'three';

export class FloatingBubble {
    public readonly sprite: THREE.Sprite;
    private readonly canvas: HTMLCanvasElement;
    private readonly tex: THREE.CanvasTexture;
    private readonly mat: THREE.SpriteMaterial;
    private remaining = 0;
    private persistent = false;
    private baseY: number;

    constructor(parent: THREE.Object3D, baseY = 2.26) {
        this.baseY = baseY;
        this.canvas = document.createElement('canvas');
        this.canvas.width = 512;
        this.canvas.height = 112;
        this.tex = new THREE.CanvasTexture(this.canvas);
        this.tex.colorSpace = THREE.SRGBColorSpace;
        this.mat = new THREE.SpriteMaterial({
            map: this.tex,
            transparent: true,
            depthWrite: false,
            depthTest: false,
            opacity: 0,
        });
        this.sprite = new THREE.Sprite(this.mat);
        this.sprite.position.set(0, baseY, 0);
        this.sprite.scale.set(2.3, 0.5, 1);
        this.sprite.renderOrder = 9;
        this.sprite.visible = false;
        parent.add(this.sprite);
    }

    public showMessage(text: string, duration = 4.6): void {
        const clean = text.trim().slice(0, 64);
        if (!clean) return;
        this.draw(clean, false);
        this.persistent = false;
        this.remaining = duration;
        this.sprite.visible = true;
        this.mat.opacity = 1;
    }

    public clear(): void {
        this.persistent = false;
        this.remaining = 0;
        this.sprite.visible = false;
        this.mat.opacity = 0;
    }

    public setOfferBadge(label: string | null): void {
        if (!label) {
            if (this.persistent) {
                this.persistent = false;
                this.remaining = 0;
                this.sprite.visible = false;
                this.mat.opacity = 0;
            }
            return;
        }
        this.draw(label, true);
        this.persistent = true;
        this.remaining = 1;
        this.sprite.visible = true;
        this.mat.opacity = 1;
    }

    public update(dt: number, elapsedTime: number): void {
        if (!this.sprite.visible) return;
        if (this.persistent) {
            this.sprite.position.y = this.baseY + Math.sin(elapsedTime * 3.2) * 0.04;
            this.mat.opacity = 0.96;
            return;
        }
        this.remaining -= dt;
        if (this.remaining <= 0) {
            this.sprite.visible = false;
            this.mat.opacity = 0;
            return;
        }
        this.sprite.position.y = this.baseY;
        this.mat.opacity = this.remaining < 0.5 ? Math.max(0, this.remaining / 0.5) : 1;
    }

    private draw(text: string, isOffer: boolean): void {
        const ctx = this.canvas.getContext('2d');
        if (!ctx) return;
        const { width, height } = this.canvas;
        ctx.clearRect(0, 0, width, height);

        const display = text.length > 42 ? `${text.slice(0, 39)}...` : text;
        ctx.font = '500 24px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
        const textW = Math.min(width - 64, ctx.measureText(display).width);
        const pillW = Math.max(112, textW + 44);
        const pillH = 54;
        const x = (width - pillW) / 2;
        const y = (height - pillH) / 2 - 4;

        ctx.fillStyle = isOffer ? 'rgba(66, 54, 30, 0.88)' : 'rgba(20, 29, 32, 0.84)';
        ctx.strokeStyle = isOffer ? 'rgba(233, 201, 131, 0.72)' : 'rgba(255, 255, 255, 0.28)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(x, y, pillW, pillH, pillH / 2);
        ctx.fill();
        ctx.stroke();

        // Small speech pointer dot beneath bubble
        ctx.beginPath();
        ctx.arc(width / 2, y + pillH + 10, 5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = isOffer ? '#ffefc4' : '#fcfaf5';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(display, width / 2, y + pillH / 2 + 1, width - 64);

        this.tex.needsUpdate = true;
    }

    public dispose(): void {
        this.sprite.parent?.remove(this.sprite);
        this.tex.dispose();
        this.mat.dispose();
    }
}

interface ActiveBurst {
    readonly group: THREE.Group;
    readonly ring: THREE.Mesh;
    readonly ringMat: THREE.MeshBasicMaterial;
    readonly motes: Array<{
        mesh: THREE.Mesh;
        vx: number;
        vy: number;
        vz: number;
    }>;
    readonly moteMat: THREE.MeshBasicMaterial;
    elapsed: number;
    readonly duration: number;
}

export class SparkBurstManager {
    private readonly scene: THREE.Scene;
    private readonly bursts: ActiveBurst[] = [];
    private readonly ringGeo = new THREE.RingGeometry(0.12, 0.19, 24);
    private readonly moteGeo = new THREE.SphereGeometry(0.036, 8, 8);

    constructor(scene: THREE.Scene) {
        this.scene = scene;
    }

    public spawn(x: number, y: number, z: number, colorHex = 0xffe498): void {
        const group = new THREE.Group();
        group.position.set(x, y, z);

        const ringMat = new THREE.MeshBasicMaterial({
            color: colorHex,
            transparent: true,
            opacity: 0.95,
            side: THREE.DoubleSide,
            forceSinglePass: true,
            depthWrite: false,
        });
        const ring = new THREE.Mesh(this.ringGeo, ringMat);
        ring.rotation.x = -Math.PI / 2;
        group.add(ring);

        const moteMat = new THREE.MeshBasicMaterial({
            color: 0xfff5d4,
            transparent: true,
            opacity: 0.95,
            depthWrite: false,
        });
        const motes: ActiveBurst['motes'] = [];
        const count = 8;
        for (let i = 0; i < count; i++) {
            const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
            const speed = 0.75 + Math.random() * 0.55;
            const mesh = new THREE.Mesh(this.moteGeo, moteMat);
            group.add(mesh);
            motes.push({
                mesh,
                vx: Math.cos(angle) * speed,
                vy: 0.55 + Math.random() * 0.65,
                vz: Math.sin(angle) * speed,
            });
        }

        this.scene.add(group);
        this.bursts.push({
            group,
            ring,
            ringMat,
            motes,
            moteMat,
            elapsed: 0,
            duration: 0.72,
        });
    }

    public update(dt: number): void {
        for (let i = this.bursts.length - 1; i >= 0; i--) {
            const b = this.bursts[i]!;
            b.elapsed += dt;
            const t = Math.min(1, b.elapsed / b.duration);
            const scale = 1 + t * 3.8;
            b.ring.scale.setScalar(scale);
            b.ringMat.opacity = Math.max(0, (1 - t) * 0.9);
            b.moteMat.opacity = Math.max(0, 1 - t * t);

            for (const m of b.motes) {
                m.mesh.position.x = m.vx * b.elapsed;
                m.mesh.position.y = m.vy * b.elapsed - 0.6 * b.elapsed * b.elapsed;
                m.mesh.position.z = m.vz * b.elapsed;
                m.mesh.scale.setScalar(Math.max(0.15, 1 - t * 0.85));
            }

            if (b.elapsed >= b.duration) {
                this.scene.remove(b.group);
                b.ringMat.dispose();
                b.moteMat.dispose();
                this.bursts.splice(i, 1);
            }
        }
    }

    public dispose(): void {
        for (const b of this.bursts) {
            this.scene.remove(b.group);
            b.ringMat.dispose();
            b.moteMat.dispose();
        }
        this.bursts.length = 0;
        this.ringGeo.dispose();
        this.moteGeo.dispose();
    }
}
