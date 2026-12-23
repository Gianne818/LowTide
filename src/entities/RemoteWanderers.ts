import * as THREE from 'three';
import {
    DEFAULT_HAIR_ID,
    DEFAULT_OUTFIT_ID,
    isCloakId,
    isInstrumentId,
    isOutfitId,
    type CloakId,
    type HairId,
    type HeadAccessoryId,
    type InstrumentId,
    type OutfitId,
} from '../assets/palettes/cosmetics';
import { applyFogClearingToObject } from '../assets/prefabs/MistField';
import { isHeadAccessoryId } from './wanderer/accessories/HeadAccessory';
import { isHairId } from './wanderer/hair/HairStyle';
import { FloatingBubble } from './wanderer/SocialVisuals';
import { WandererRig } from './wanderer/WandererRig';
import type { RoomPlayerState } from '../net/roomClient';

export interface RemoteWandererEntry {
    readonly userId: string;
    displayName: string;
    readonly rig: WandererRig;
    readonly nameSprite: THREE.Sprite;
    readonly nameTex: THREE.CanvasTexture;
    readonly nameMat: THREE.SpriteMaterial;
    readonly bubble: FloatingBubble;
    zoneId: string;
    readonly currentPos: THREE.Vector3;
    readonly targetPos: THREE.Vector3;
    currentFacing: number;
    targetFacing: number;
    moving: boolean;
    sprinting: boolean;
    sitting: boolean;
    praying: boolean;
    playingInstrument: InstrumentId | null;
    playingConsole: boolean;
    instrumentStrum: number;
    offeringInteraction: string | null;
    activeCoopEmote: {
        readonly interactionId: string;
        elapsed: number;
        readonly duration: number;
        readonly faceX: number;
        readonly faceZ: number;
    } | null;
    walkPhase: number;
    cloakColor: CloakId;
    outfit: OutfitId;
    hairStyle: HairId;
    headAccessory: HeadAccessoryId;
    wearHat: boolean;
    hasInitialPos: boolean;
}

function drawNameplate(
    canvas: HTMLCanvasElement,
    displayName: string,
): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const label = displayName.trim().slice(0, 24) || 'Wanderer';
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.font = '500 22px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
    const textW = Math.min(200, ctx.measureText(label).width);
    const pillW = Math.max(76, textW + 28);
    const pillH = 38;
    const x = (canvas.width - pillW) / 2;
    const y = (canvas.height - pillH) / 2;

    ctx.fillStyle = 'rgba(24, 33, 36, 0.72)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x, y, pillW, pillH, pillH / 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fcfaf5';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, canvas.width / 2, canvas.height / 2 + 1, 200);
}

export class RemoteWandererManager {
    private readonly scene: THREE.Scene;
    private readonly entries = new Map<string, RemoteWandererEntry>();
    private activeZoneId = 'terraceMeadow';

    constructor(scene: THREE.Scene) {
        this.scene = scene;
    }

    public setActiveZone(zoneId: string): void {
        this.activeZoneId = zoneId;
        for (const entry of this.entries.values()) {
            entry.rig.root.visible = entry.zoneId === this.activeZoneId;
        }
    }

    public syncRoster(players: readonly RoomPlayerState[]): void {
        const keep = new Set(players.map((p) => p.userId));
        for (const userId of this.entries.keys()) {
            if (!keep.has(userId)) this.removePlayer(userId);
        }
        for (const p of players) {
            this.upsertPlayer(p);
        }
    }

    public upsertPlayer(player: RoomPlayerState): void {
        const existing = this.entries.get(player.userId);
        if (existing) {
            this.applyStatePatch(player);
            this.applyOutfitPatch(player);
            return;
        }

        const cloak: CloakId = isCloakId(player.cloakColor) ? player.cloakColor : 'terracotta';
        const outfit: OutfitId = isOutfitId(player.outfit) ? player.outfit : DEFAULT_OUTFIT_ID;
        const hair: HairId = isHairId(player.hairStyle) ? player.hairStyle : DEFAULT_HAIR_ID;
        const headAccessory: HeadAccessoryId = isHeadAccessoryId(player.headAccessory)
            ? player.headAccessory
            : null;
        const rig = new WandererRig(cloak, Boolean(player.wearHat), hair, headAccessory, outfit);
        rig.root.userData.remoteUserId = player.userId;
        rig.root.traverse((obj) => {
            obj.userData.remoteUserId = player.userId;
        });
        applyFogClearingToObject(rig.root, 0.42);

        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 56;
        drawNameplate(canvas, player.displayName);
        const nameTex = new THREE.CanvasTexture(canvas);
        nameTex.colorSpace = THREE.SRGBColorSpace;
        const nameMat = new THREE.SpriteMaterial({
            map: nameTex,
            transparent: true,
            depthWrite: false,
            depthTest: false,
        });
        const nameSprite = new THREE.Sprite(nameMat);
        nameSprite.position.set(0, 1.88, 0);
        nameSprite.scale.set(1.45, 0.32, 1);
        nameSprite.renderOrder = 8;
        rig.root.add(nameSprite);

        const bubble = new FloatingBubble(rig.root, 2.26);
        const playingConsole = Boolean(player.playingConsole);
        bubble.setConsoleBadge(playingConsole);

        const inst = isInstrumentId(player.playingInstrument) ? player.playingInstrument : null;
        rig.setHeldInstrument(inst);

        const pos = new THREE.Vector3(player.x, player.y, player.z);
        rig.root.position.copy(pos);
        rig.root.rotation.y = player.facing;
        rig.root.visible = player.zoneId === this.activeZoneId;

        this.scene.add(rig.root);
        this.entries.set(player.userId, {
            userId: player.userId,
            displayName: player.displayName || 'Wanderer',
            rig,
            nameSprite,
            nameTex,
            nameMat,
            bubble,
            zoneId: player.zoneId,
            currentPos: pos.clone(),
            targetPos: pos,
            currentFacing: player.facing,
            targetFacing: player.facing,
            moving: Boolean(player.moving),
            sprinting: Boolean(player.sprinting),
            sitting: Boolean(player.sitting),
            praying: Boolean(player.praying),
            playingInstrument: inst,
            playingConsole,
            instrumentStrum: 0,
            offeringInteraction: null,
            activeCoopEmote: null,
            walkPhase: 0,
            cloakColor: cloak,
            outfit,
            hairStyle: hair,
            headAccessory,
            wearHat: Boolean(player.wearHat),
            hasInitialPos: true,
        });
    }

    public applyStatePatch(patch: Partial<RoomPlayerState> & { readonly userId: string }): void {
        const entry = this.entries.get(patch.userId);
        if (!entry) return;

        const prevZone = entry.zoneId;
        if (typeof patch.zoneId === 'string') {
            entry.zoneId = patch.zoneId;
            entry.rig.root.visible = entry.zoneId === this.activeZoneId;
        }
        if (
            typeof patch.x === 'number' &&
            typeof patch.y === 'number' &&
            typeof patch.z === 'number'
        ) {
            entry.targetPos.set(patch.x, patch.y, patch.z);
            if (!entry.hasInitialPos || prevZone !== entry.zoneId || entry.currentPos.distanceToSquared(entry.targetPos) > 36) {
                entry.currentPos.copy(entry.targetPos);
                entry.hasInitialPos = true;
            }
        }
        if (typeof patch.facing === 'number') entry.targetFacing = patch.facing;
        if (typeof patch.moving === 'boolean') entry.moving = patch.moving;
        if (typeof patch.sprinting === 'boolean') entry.sprinting = patch.sprinting;
        if (typeof patch.sitting === 'boolean') entry.sitting = patch.sitting;
        if (typeof patch.praying === 'boolean') entry.praying = patch.praying;
        if (patch.playingInstrument !== undefined) {
            const nextInst = isInstrumentId(patch.playingInstrument) ? patch.playingInstrument : null;
            if (nextInst !== entry.playingInstrument) {
                entry.playingInstrument = nextInst;
                entry.rig.setHeldInstrument(nextInst);
                if (!nextInst) entry.instrumentStrum = 0;
            }
        }
        if (typeof patch.playingConsole === 'boolean') {
            entry.playingConsole = patch.playingConsole;
            entry.bubble.setConsoleBadge(patch.playingConsole);
        }
    }

    public applyOutfitPatch(patch: {
        readonly userId: string;
        readonly displayName?: string;
        readonly cloakColor?: CloakId;
        readonly outfit?: OutfitId;
        readonly hairStyle?: HairId;
        readonly headAccessory?: HeadAccessoryId;
        readonly wearHat?: boolean;
    }): void {
        const entry = this.entries.get(patch.userId);
        if (!entry) return;

        if (patch.displayName && patch.displayName !== entry.displayName) {
            entry.displayName = patch.displayName;
            const canvas = entry.nameTex.image as HTMLCanvasElement;
            drawNameplate(canvas, entry.displayName);
            entry.nameTex.needsUpdate = true;
        }
        if (isCloakId(patch.cloakColor) && patch.cloakColor !== entry.cloakColor) {
            entry.cloakColor = patch.cloakColor;
            entry.rig.setCloak(patch.cloakColor);
            applyFogClearingToObject(entry.rig.root, 0.42);
        }
        if (isOutfitId(patch.outfit) && patch.outfit !== entry.outfit) {
            entry.outfit = patch.outfit;
            entry.rig.setOutfit(patch.outfit);
            applyFogClearingToObject(entry.rig.root, 0.42);
        }
        if (isHairId(patch.hairStyle) && patch.hairStyle !== entry.hairStyle) {
            entry.hairStyle = patch.hairStyle;
            entry.rig.setHairStyle(patch.hairStyle);
            applyFogClearingToObject(entry.rig.root, 0.42);
        }
        if (patch.headAccessory !== undefined) {
            const nextAcc: HeadAccessoryId = isHeadAccessoryId(patch.headAccessory)
                ? patch.headAccessory
                : null;
            if (nextAcc !== entry.headAccessory) {
                entry.headAccessory = nextAcc;
                entry.rig.setHeadAccessory(nextAcc);
                applyFogClearingToObject(entry.rig.root, 0.42);
            }
        }
        if (typeof patch.wearHat === 'boolean' && patch.wearHat !== entry.wearHat) {
            entry.wearHat = patch.wearHat;
            entry.rig.setWearHat(patch.wearHat);
        }
    }

    public triggerUkulele(userId: string): { readonly x: number; readonly z: number } | null {
        const entry = this.entries.get(userId);
        if (!entry || entry.zoneId !== this.activeZoneId) return null;
        entry.instrumentStrum = 1.0;
        return { x: entry.currentPos.x, z: entry.currentPos.z };
    }

    public showChatBubble(userId: string, text: string): void {
        const entry = this.entries.get(userId);
        if (!entry) return;
        entry.bubble.showMessage(text);
    }

    public setOffering(userId: string, interactionId: string | null, label?: string): void {
        const entry = this.entries.get(userId);
        if (!entry) return;
        entry.offeringInteraction = interactionId;
        entry.rig.setHeldStarlight(Boolean(interactionId?.startsWith('unlock:')));
        entry.bubble.setOfferBadge(interactionId ? `${label ?? interactionId}?` : null);
    }

    public triggerCoopEmote(
        userId: string,
        interactionId: string,
        faceX: number,
        faceZ: number,
    ): void {
        const entry = this.entries.get(userId);
        if (!entry) return;
        entry.offeringInteraction = null;
        entry.rig.setHeldStarlight(false);
        entry.bubble.setOfferBadge(null);
        entry.activeCoopEmote = {
            interactionId,
            elapsed: 0,
            duration: 1.35,
            faceX,
            faceZ,
        };
    }

    public getPlayer(userId: string): RemoteWandererEntry | undefined {
        return this.entries.get(userId);
    }

    public getAllPlayerIds(): string[] {
        return Array.from(this.entries.keys());
    }

    public values(): IterableIterator<RemoteWandererEntry> {
        return this.entries.values();
    }

    public getPlayerCount(): number {
        return this.entries.size;
    }

    public getInteractableRoots(): THREE.Object3D[] {
        const out: THREE.Object3D[] = [];
        for (const entry of this.entries.values()) {
            if (entry.zoneId === this.activeZoneId) {
                out.push(entry.rig.root);
            }
        }
        return out;
    }

    public removePlayer(userId: string): void {
        const entry = this.entries.get(userId);
        if (!entry) return;
        this.scene.remove(entry.rig.root);
        entry.bubble.dispose();
        entry.nameTex.dispose();
        entry.nameMat.dispose();
        entry.rig.dispose();
        this.entries.delete(userId);
    }

    public update(dt: number, elapsedTime: number): void {
        const posLerp = Math.min(1, dt * 12);
        const rotLerp = Math.min(1, dt * 12);

        for (const entry of this.entries.values()) {
            entry.bubble.update(dt, elapsedTime);
            if (entry.zoneId !== this.activeZoneId) continue;

            if (entry.activeCoopEmote) {
                const em = entry.activeCoopEmote;
                em.elapsed += dt;
                const progress = Math.min(1, em.elapsed / em.duration);
                entry.currentPos.lerp(entry.targetPos, posLerp);
                const dx = em.faceX - entry.currentPos.x;
                const dz = em.faceZ - entry.currentPos.z;
                const desiredYaw =
                    dx * dx + dz * dz > 0.001 ? Math.atan2(dx, dz) : entry.targetFacing;
                let diff = desiredYaw - entry.currentFacing;
                while (diff > Math.PI) diff -= Math.PI * 2;
                while (diff < -Math.PI) diff += Math.PI * 2;
                entry.currentFacing += diff * Math.min(1, dt * 14);
                entry.rig.root.position.copy(entry.currentPos);
                entry.rig.root.rotation.y = entry.currentFacing;
                entry.rig.updateCoopEmotePose(dt, elapsedTime, em.interactionId, progress);
                if (em.elapsed >= em.duration) {
                    entry.activeCoopEmote = null;
                }
                continue;
            }

            entry.currentPos.lerp(entry.targetPos, posLerp);
            let diff = entry.targetFacing - entry.currentFacing;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            entry.currentFacing += diff * rotLerp;

            entry.rig.root.position.copy(entry.currentPos);
            entry.rig.root.rotation.y = entry.currentFacing;

            if (entry.instrumentStrum > 0) {
                entry.instrumentStrum = Math.max(0, entry.instrumentStrum - dt * 5.0);
            }

            if (entry.sitting) {
                entry.rig.updateSitPose(dt, elapsedTime);
                if (entry.playingInstrument) {
                    entry.rig.updateInstrumentPose(dt, elapsedTime, entry.instrumentStrum, true);
                }
                continue;
            }

            if (entry.praying) {
                entry.rig.updatePrayPose(dt, elapsedTime);
                continue;
            }

            const movedDist = entry.currentPos.distanceTo(entry.targetPos);
            const isMoving = entry.moving || movedDist > 0.04;
            let windIntensity = 0.25;

            if (isMoving) {
                const strideBoost = entry.sprinting ? 0.75 : 0;
                const cadence = 9.5 + strideBoost * 4.0;
                windIntensity = 0.45 + strideBoost * 0.5;
                entry.walkPhase += dt * cadence;
                entry.rig.updateWalkPose(dt, entry.walkPhase, strideBoost, 0);
                if (entry.playingInstrument) {
                    entry.rig.updateInstrumentPose(dt, elapsedTime, entry.instrumentStrum, true);
                }
            } else if (entry.offeringInteraction) {
                entry.rig.updateEmoteOfferPose(dt, elapsedTime, entry.offeringInteraction);
            } else if (entry.playingInstrument) {
                entry.rig.updateInstrumentPose(dt, elapsedTime, entry.instrumentStrum, false);
            } else {
                entry.rig.updateIdlePose(dt, elapsedTime);
            }

            entry.rig.updateBlinkAndScarf(dt, elapsedTime, windIntensity);
        }
    }

    public disposeAll(): void {
        for (const userId of Array.from(this.entries.keys())) {
            this.removePlayer(userId);
        }
    }
}
