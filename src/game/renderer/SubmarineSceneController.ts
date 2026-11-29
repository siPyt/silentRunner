import { N8AOPostPass } from 'n8ao';
import {
  BloomEffect,
  EffectComposer,
  EffectPass,
  RenderPass,
  SMAAEffect,
  SMAAPreset,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
} from 'postprocessing';
import * as THREE from 'three';
import { EffectsManager } from '@/game/renderer/EffectsManager';
import { modelAssetLoader } from '@/game/renderer/ModelAssetLoader';
import {
  buildProjectileMesh,
  buildSubmarineMesh,
  buildVesselMesh,
  type SubmarineRig,
  type VesselRig,
} from '@/game/renderer/NavalModels';
import { OceanEnvironment } from '@/game/renderer/OceanEnvironment';
import { SpaceEnvironment } from '@/game/renderer/SpaceEnvironment';
import {
  buildSpaceProjectileMesh,
  buildSpaceSubmarineMesh,
  buildSpaceVesselMesh,
  type SpaceSubRig,
} from '@/game/renderer/SpaceModels';
import type {
  CameraViewMode,
  SubmarineClassId,
  TheaterDomain,
  TimeOfDay,
  VesselCategory,
  WorldSnapshot,
} from '@/types/game';

export interface ProjectedVesselMarker {
  id: string;
  label: string;
  subLabel: string;
  rangeMeters: number;
  hullPct: number;
  tdcPct: number;
  category: VesselCategory;
  isSelected: boolean;
  isMissionTarget: boolean;
  xPx: number;
  yPx: number;
  onScreen: boolean;
}

/**
 * Coordinates the Three.js WebGL scene, real-time PCFSoftShadowMap shadows,
 * pmndrs/postprocessing + N8AO Screen-Space Ambient Occlusion + SMAA + Mipmap Bloom + ACES Filmic,
 * Naval Ocean vs. Deep-Space Solar System environments, GLB overrides, and 3D tap-to-lock reticles.
 */
export class SubmarineSceneController {
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private n8aoPass: N8AOPostPass;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private ocean: OceanEnvironment | null = null;
  private spaceEnv: SpaceEnvironment | null = null;
  private effects: EffectsManager;

  private activeDomain: TheaterDomain;
  private playerRig: SubmarineRig | SpaceSubRig | null = null;
  private loadedPlayerSubClass: SubmarineClassId | null = null;
  private vesselRigs = new Map<string, VesselRig>();
  private projectileMeshes = new Map<string, THREE.Group>();
  private decoyMeshes = new Map<string, THREE.Mesh>();
  private processedEventIds = new Set<string>();

  // Default bow-forward elevated chase camera so ocean waves, sky & horizon ships are all in frame!
  private viewMode: CameraViewMode = 'orbit';
  private orbitYawRad = 0;
  private orbitPitchRad = 0.42;
  private orbitDistance = 68;
  private periscopeBearingDeg = 0;
  private periscopeElevationDeg = 0;
  private periscopeZoom: 1 | 4 | 12 = 1;
  private activeTimeOfDay: TimeOfDay = 'day';
  private particleTimer = 0;
  private lastProjectedMarkers: ProjectedVesselMarker[] = [];

  private activePointers = new Map<number, { x: number; y: number }>();
  private pointerDownOrigin: { x: number; y: number } | null = null;
  private pointerDragged = false;
  private lastPinchDist = 0;
  private resizeObserver: ResizeObserver;
  private onPickVessel?: (vesselId: string) => void;

  constructor(
    private readonly container: HTMLElement,
    domain: TheaterDomain = 'naval',
    onPickVessel?: (vesselId: string) => void,
  ) {
    this.activeDomain = domain;
    this.onPickVessel = onPickVessel;
    if (domain === 'space') {
      this.orbitPitchRad = 0.26;
      this.orbitDistance = 62;
    }

    const initW = Math.max(1, container.clientWidth || window.innerWidth || 800);
    const initH = Math.max(1, container.clientHeight || window.innerHeight || 600);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(52, initW / initH, 0.5, 18000);

    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      stencil: false,
      depth: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(initW, initH);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.toneMappingExposure = domain === 'space' ? 1.16 : 1.04;
    container.appendChild(this.renderer.domElement);

    this.composer = new EffectComposer(this.renderer, {
      frameBufferType: THREE.HalfFloatType,
    });
    this.composer.addPass(new RenderPass(this.scene, this.camera));

    this.n8aoPass = new N8AOPostPass(this.scene, this.camera, initW, initH);
    this.n8aoPass.setQualityMode('Medium');
    this.n8aoPass.configuration.halfRes = true;
    this.n8aoPass.configuration.aoRadius = 4.8;
    this.n8aoPass.configuration.distanceFalloff = 1.0;
    this.n8aoPass.configuration.intensity = domain === 'space' ? 2.2 : 2.5;
    this.composer.addPass(this.n8aoPass);

    const bloomEffect = new BloomEffect({
      intensity: domain === 'space' ? 1.15 : 0.62,
      luminanceThreshold: 0.82,
      luminanceSmoothing: 0.22,
      mipmapBlur: true,
    });
    const smaaEffect = new SMAAEffect({ preset: SMAAPreset.HIGH });
    const vignetteEffect = new VignetteEffect({ darkness: 0.3, offset: 0.36 });
    const toneMappingEffect = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });

    this.composer.addPass(
      new EffectPass(this.camera, bloomEffect, smaaEffect, vignetteEffect, toneMappingEffect),
    );

    if (domain === 'space') {
      this.spaceEnv = new SpaceEnvironment(this.scene, this.renderer);
    } else {
      this.ocean = new OceanEnvironment(this.scene, this.renderer);
    }

    this.effects = new EffectsManager(this.scene);
    this.bindInputGestures(this.renderer.domElement);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);
  }

  setViewMode(mode: CameraViewMode): void {
    this.viewMode = mode;
    if (mode !== 'periscope') {
      this.camera.fov = 52;
      this.camera.updateProjectionMatrix();
    } else {
      this.applyPeriscopeFov();
    }
  }

  resetOrbitBehindSub(): void {
    this.orbitYawRad = 0;
    this.orbitPitchRad = this.activeDomain === 'space' ? 0.26 : 0.42;
    this.orbitDistance = this.activeDomain === 'space' ? 62 : 68;
  }

  isOrbitOffset(): boolean {
    const basePitch = this.activeDomain === 'space' ? 0.26 : 0.42;
    return Math.abs(this.orbitYawRad) > 0.12 || Math.abs(this.orbitPitchRad - basePitch) > 0.24;
  }

  setPeriscopeZoom(zoom: 1 | 4 | 12): void {
    this.periscopeZoom = zoom;
    if (this.viewMode === 'periscope') {
      this.applyPeriscopeFov();
    }
  }

  getPeriscopeBearingDeg(): number {
    return ((this.periscopeBearingDeg % 360) + 360) % 360;
  }

  snapPeriscopeToBearing(bearingDeg: number): void {
    this.periscopeBearingDeg = ((bearingDeg % 360) + 360) % 360;
    this.periscopeElevationDeg = 0;
  }

  getProjectedMarkers(): ProjectedVesselMarker[] {
    return this.lastProjectedMarkers;
  }

  private applyPeriscopeFov(): void {
    this.camera.fov = this.periscopeZoom === 12 ? 6.2 : this.periscopeZoom === 4 ? 15.5 : 44;
    this.camera.updateProjectionMatrix();
  }

  private handleResize(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.n8aoPass.setSize(w, h);
  }

  private bindInputGestures(dom: HTMLCanvasElement): void {
    dom.addEventListener('pointerdown', (e) => {
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.activePointers.size === 1) {
        this.pointerDownOrigin = { x: e.clientX, y: e.clientY };
        this.pointerDragged = false;
      } else if (this.activePointers.size === 2) {
        this.pointerDragged = true;
        const pts = [...this.activePointers.values()];
        this.lastPinchDist = Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y);
      }
    });

    dom.addEventListener('pointermove', (e) => {
      const prev = this.activePointers.get(e.pointerId);
      if (!prev) return;
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (
        this.pointerDownOrigin &&
        Math.hypot(e.clientX - this.pointerDownOrigin.x, e.clientY - this.pointerDownOrigin.y) > 7
      ) {
        this.pointerDragged = true;
      }

      if (this.activePointers.size === 1) {
        if (this.viewMode === 'periscope') {
          const sens = this.periscopeZoom === 12 ? 0.042 : this.periscopeZoom === 4 ? 0.095 : 0.2;
          this.periscopeBearingDeg = (this.periscopeBearingDeg + dx * sens + 360) % 360;
          this.periscopeElevationDeg = THREE.MathUtils.clamp(
            this.periscopeElevationDeg - dy * sens * 0.65,
            -22,
            28,
          );
        } else {
          this.orbitYawRad += dx * 0.0065;
          this.orbitPitchRad = THREE.MathUtils.clamp(
            this.orbitPitchRad + dy * 0.0055,
            -0.95,
            1.28,
          );
        }
      } else if (this.activePointers.size === 2 && this.viewMode !== 'periscope') {
        const pts = [...this.activePointers.values()];
        const dist = Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y);
        if (this.lastPinchDist > 0) {
          const delta = this.lastPinchDist - dist;
          this.orbitDistance = THREE.MathUtils.clamp(this.orbitDistance + delta * 0.32, 24, 320);
        }
        this.lastPinchDist = dist;
      }
    });

    const clearPointer = (e: PointerEvent) => {
      if (
        !this.pointerDragged &&
        this.pointerDownOrigin &&
        this.onPickVessel &&
        this.viewMode !== 'sonar'
      ) {
        const rect = dom.getBoundingClientRect();
        const tapX = e.clientX - rect.left;
        const tapY = e.clientY - rect.top;
        let bestId: string | null = null;
        let bestDist = 54;
        for (const m of this.lastProjectedMarkers) {
          const d = Math.hypot(tapX - m.xPx, tapY - m.yPx);
          if (d < bestDist) {
            bestDist = d;
            bestId = m.id;
          }
        }
        if (bestId) {
          this.onPickVessel(bestId);
        }
      }
      this.activePointers.delete(e.pointerId);
      if (this.activePointers.size === 0) {
        this.pointerDownOrigin = null;
      }
      if (this.activePointers.size < 2) {
        this.lastPinchDist = 0;
      }
    };
    dom.addEventListener('pointerup', clearPointer);
    dom.addEventListener('pointercancel', clearPointer);

    dom.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        if (this.viewMode !== 'periscope') {
          this.orbitDistance = THREE.MathUtils.clamp(
            this.orbitDistance + e.deltaY * 0.065,
            24,
            320,
          );
        }
      },
      { passive: false },
    );
  }

  renderSnapshot(snapshot: WorldSnapshot, dt: number): void {
    const isSpace = snapshot.domain === 'space';

    if (isSpace && this.spaceEnv) {
      this.spaceEnv.configureSector(snapshot.sector);
    } else if (this.ocean && this.activeTimeOfDay !== snapshot.timeOfDay) {
      this.activeTimeOfDay = snapshot.timeOfDay;
      this.ocean.setTimeOfDay(snapshot.timeOfDay);
    }

    // 1. Sync Player Submarine / Space-Sub 3D Rig
    if (!this.playerRig || this.loadedPlayerSubClass !== snapshot.player.classId) {
      if (this.playerRig) {
        this.scene.remove(this.playerRig.root);
      }
      let preservedPlayerParts: THREE.Object3D[];
      if (isSpace) {
        const sRig = buildSpaceSubmarineMesh(snapshot.player.classId);
        this.playerRig = sRig;
        preservedPlayerParts = [sRig.cloakShell, ...sRig.thrusterGlows];
      } else {
        const nRig = buildSubmarineMesh(snapshot.player.classId);
        this.playerRig = nRig;
        preservedPlayerParts = [nRig.periscopeMast];
      }
      this.loadedPlayerSubClass = snapshot.player.classId;
      this.scene.add(this.playerRig.root);
      void modelAssetLoader.applySubmarineOverride(
        snapshot.player.classId,
        snapshot.domain,
        this.playerRig.root,
        preservedPlayerParts,
      );
    }

    const p = snapshot.player;
    const playerHeadingRad = THREE.MathUtils.degToRad(p.headingDeg);
    this.playerRig.root.position.set(p.position.x, -p.depthMeters, p.position.z);
    this.playerRig.root.rotation.order = 'YXZ';
    this.playerRig.root.rotation.y = Math.PI - playerHeadingRad;
    this.playerRig.root.rotation.x = -THREE.MathUtils.degToRad(p.pitchDeg);
    this.playerRig.root.rotation.z = THREE.MathUtils.degToRad(p.rollDeg);

    if (isSpace && 'cloakShell' in this.playerRig) {
      // Animate Active Phase-Cloak Field & Fusion Drive Thruster Plumes!
      const sRig = this.playerRig;
      const targetOpacity = p.cloaked ? 0.22 : 1.0;
      for (const hm of sRig.hullMeshes) {
        const mat = hm.material as THREE.Material & { opacity: number };
        mat.opacity = THREE.MathUtils.lerp(mat.opacity, targetOpacity, Math.min(1, dt * 6));
      }
      const shellMat = sRig.cloakShell.material as THREE.MeshBasicMaterial;
      const desiredShell = p.cloaked
        ? 0.34 + 0.12 * Math.sin(snapshot.elapsedSec * 5.5)
        : 0.0;
      shellMat.opacity = THREE.MathUtils.lerp(shellMat.opacity, desiredShell, Math.min(1, dt * 6));

      const thrustScale = Math.max(0.15, Math.abs(p.speedKnots) / 28);
      for (const glow of sRig.thrusterGlows) {
        glow.scale.set(1, p.cloaked ? thrustScale * 0.35 : thrustScale * 1.25, 1);
        (glow.material as THREE.MeshBasicMaterial).color.setHex(
          p.cloaked ? 0x6366f1 : p.cavitating ? 0xf97316 : 0x38bdf8,
        );
      }
    } else {
      this.playerRig.propeller.rotation.z += dt * p.speedKnots * 0.95;
      const targetMastY = p.periscopeRaised ? 5.2 : 1.5;
      this.playerRig.periscopeMast.position.y = THREE.MathUtils.lerp(
        this.playerRig.periscopeMast.position.y,
        targetMastY,
        Math.min(1, dt * 4.5),
      );
    }

    this.playerRig.divePlanes.rotation.x = THREE.MathUtils.degToRad(p.pitchDeg * 0.85);
    this.playerRig.rudderFin.rotation.y = THREE.MathUtils.degToRad(-p.rudderInput * 24);

    // 2. Sync World Vessels / Starships
    const activeVesselIds = new Set<string>();
    for (const v of snapshot.vessels) {
      if (v.destroyed && v.sinkingProgress >= 1) continue;
      activeVesselIds.add(v.id);

      let rig = this.vesselRigs.get(v.id);
      if (!rig) {
        rig = isSpace ? buildSpaceVesselMesh(v.blueprintId) : buildVesselMesh(v.blueprintId);
        this.vesselRigs.set(v.id, rig);
        this.scene.add(rig.root);
        const preservedParts: THREE.Object3D[] = [];
        if (rig.radarSpinner) preservedParts.push(rig.radarSpinner);
        if (rig.heliRotor) preservedParts.push(rig.heliRotor);
        void modelAssetLoader.applyVesselOverride(v.blueprintId, rig.root, preservedParts);
      }

      const hdgRad = THREE.MathUtils.degToRad(v.headingDeg);
      let yPos = -v.depthMeters;
      let wavePitch = 0;
      let waveRoll = 0;

      if (!isSpace && this.ocean && v.category !== 'submarine') {
        const waveCenter = this.ocean.getWaveHeightAt(
          v.position.x,
          v.position.z,
          snapshot.elapsedSec,
        );
        const waveBow = this.ocean.getWaveHeightAt(
          v.position.x + Math.sin(hdgRad) * 20,
          v.position.z - Math.cos(hdgRad) * 20,
          snapshot.elapsedSec,
        );
        yPos = waveCenter - v.sinkingProgress * 28;
        wavePitch = Math.atan2(waveBow - waveCenter, 20) * 0.65;
        waveRoll = Math.sin(snapshot.elapsedSec * 0.95 + v.position.x * 0.02) * 0.035;
      } else if (isSpace) {
        yPos = -v.depthMeters - v.sinkingProgress * 35;
      }

      rig.root.position.set(v.position.x, yPos, v.position.z);
      rig.root.rotation.order = 'YXZ';
      rig.root.rotation.y = Math.PI - hdgRad;
      rig.root.rotation.x =
        -THREE.MathUtils.degToRad(v.pitchDeg) - wavePitch + v.sinkingProgress * 0.42;
      rig.root.rotation.z =
        THREE.MathUtils.degToRad(v.rollDeg) + waveRoll + v.sinkingProgress * 0.68;

      if (rig.radarSpinner && !v.destroyed) {
        rig.radarSpinner.rotation.y += dt * 2.6;
      }
      if (rig.heliRotor && !v.destroyed) {
        if (isSpace) {
          rig.heliRotor.rotation.z += dt * 0.85;
        } else {
          rig.heliRotor.rotation.y += dt * 16.0;
        }
      }
    }

    for (const [id, rig] of this.vesselRigs.entries()) {
      if (!activeVesselIds.has(id)) {
        this.scene.remove(rig.root);
        this.vesselRigs.delete(id);
      }
    }

    // 3. Sync Torpedoes & VLS Missiles
    const activeProjIds = new Set<string>();
    for (const proj of snapshot.projectiles) {
      if (proj.exploded) continue;
      activeProjIds.add(proj.id);

      let mesh = this.projectileMeshes.get(proj.id);
      if (!mesh) {
        mesh = isSpace
          ? buildSpaceProjectileMesh(proj.weaponType)
          : buildProjectileMesh(proj.weaponType);
        this.projectileMeshes.set(proj.id, mesh);
        this.scene.add(mesh);
      }
      mesh.position.set(proj.position.x, proj.position.y, proj.position.z);
      mesh.rotation.order = 'YXZ';
      mesh.rotation.y = Math.PI - THREE.MathUtils.degToRad(proj.headingDeg);
      mesh.rotation.x = -THREE.MathUtils.degToRad(proj.pitchDeg);
    }

    for (const [id, mesh] of this.projectileMeshes.entries()) {
      if (!activeProjIds.has(id)) {
        this.scene.remove(mesh);
        this.projectileMeshes.delete(id);
      }
    }

    // 4. Sync Decoys
    const activeDecoyIds = new Set<string>();
    for (const d of snapshot.decoys) {
      activeDecoyIds.add(d.id);
      let mesh = this.decoyMeshes.get(d.id);
      if (!mesh) {
        mesh = new THREE.Mesh(
          new THREE.OctahedronGeometry(1.2, 1),
          new THREE.MeshBasicMaterial({ color: 0x00e5ff, wireframe: true }),
        );
        this.decoyMeshes.set(d.id, mesh);
        this.scene.add(mesh);
      }
      mesh.position.set(d.position.x, -d.depthMeters, d.position.z);
      mesh.rotation.y += dt * 4.2;
    }

    for (const [id, mesh] of this.decoyMeshes.entries()) {
      if (!activeDecoyIds.has(id)) {
        this.scene.remove(mesh);
        this.decoyMeshes.delete(id);
      }
    }

    // 5. Particle Trails & Combat VFX
    this.particleTimer += dt;
    if (this.particleTimer >= 0.06 && !snapshot.paused) {
      this.particleTimer = 0;

      if (!isSpace && (Math.abs(p.speedKnots) > 4 || p.cavitating)) {
        const sternOffset = 20;
        this.effects.spawnCavitationBubble(
          {
            x: p.position.x - Math.sin(playerHeadingRad) * sternOffset,
            y: -p.depthMeters,
            z: p.position.z + Math.cos(playerHeadingRad) * sternOffset,
          },
          p.cavitating ? 0.95 : 0.4,
        );
      }

      if (!isSpace && this.ocean) {
        for (const v of snapshot.vessels) {
          if (v.category !== 'submarine' && v.speedKnots > 3 && !v.destroyed) {
            const vHdg = THREE.MathUtils.degToRad(v.headingDeg);
            const wy = this.ocean.getWaveHeightAt(v.position.x, v.position.z, snapshot.elapsedSec);
            this.effects.spawnWakeFoam(
              v.position.x - Math.sin(vHdg) * 28,
              wy,
              v.position.z + Math.cos(vHdg) * 28,
              9,
            );
          }
          if ((v.hull < v.maxHull * 0.6 || v.aiState === 'sinking') && v.category !== 'submarine') {
            this.effects.spawnSmokeColumn({ x: v.position.x, y: 3, z: v.position.z });
          }
        }
      }

      for (const proj of snapshot.projectiles) {
        if (!isSpace && proj.weaponType === 'mk48_torpedo') {
          this.effects.spawnCavitationBubble(proj.position, 0.36);
        } else {
          this.effects.spawnMissileExhaust(proj.position);
        }
      }
    }

    for (const ev of snapshot.recentEvents) {
      if (this.processedEventIds.has(ev.id)) continue;
      this.processedEventIds.add(ev.id);
      if (ev.position) {
        if (ev.type === 'explosion_hit' || ev.type === 'vessel_sunk') {
          this.effects.spawnExplosion(ev.position, ev.magnitude ?? 1.0);
        } else if (!isSpace && ev.type === 'missile_broach') {
          this.effects.spawnMissileBroachSplash(ev.position);
        } else if (ev.type === 'active_ping') {
          this.effects.spawnSonarPulseRing(ev.position, ev.severity === 'warning');
        }
      }
    }

    // 6. Update Camera
    const playerWorldPos = new THREE.Vector3(p.position.x, -p.depthMeters, p.position.z);

    if (this.viewMode === 'periscope') {
      const waveAtSub =
        !isSpace && this.ocean
          ? this.ocean.getWaveHeightAt(p.position.x, p.position.z, snapshot.elapsedSec)
          : 0;
      const mastTopY = -p.depthMeters + (isSpace ? 5.2 : 9.4);
      const eyeY =
        !isSpace && p.depthMeters <= 22 ? Math.max(waveAtSub + 3.2, mastTopY) : mastTopY;
      this.camera.position.set(
        p.position.x + Math.sin(playerHeadingRad) * 6.8,
        eyeY,
        p.position.z - Math.cos(playerHeadingRad) * 6.8,
      );
      const bRad = THREE.MathUtils.degToRad(this.periscopeBearingDeg);
      const eRad = THREE.MathUtils.degToRad(this.periscopeElevationDeg);
      const lookTarget = new THREE.Vector3(
        this.camera.position.x + Math.sin(bRad) * Math.cos(eRad) * 500,
        this.camera.position.y + Math.sin(eRad) * 500,
        this.camera.position.z - Math.cos(bRad) * Math.cos(eRad) * 500,
      );
      this.camera.lookAt(lookTarget);
    } else if (this.viewMode === 'weapon' && snapshot.followedProjectileId) {
      const tracked = snapshot.projectiles.find((pr) => pr.id === snapshot.followedProjectileId);
      if (tracked) {
        const wHdg = THREE.MathUtils.degToRad(tracked.headingDeg);
        this.camera.position.set(
          tracked.position.x - Math.sin(wHdg) * 15,
          tracked.position.y + 3.8,
          tracked.position.z + Math.cos(wHdg) * 15,
        );
        this.camera.lookAt(
          tracked.position.x + Math.sin(wHdg) * 30,
          tracked.position.y,
          tracked.position.z - Math.cos(wHdg) * 30,
        );
      } else {
        this.updateOrbitCamera(playerWorldPos, playerHeadingRad);
      }
    } else {
      this.updateOrbitCamera(playerWorldPos, playerHeadingRad);
    }

    this.camera.updateMatrixWorld();
    this.computeProjectedVesselMarkers(snapshot);

    // 7. Update Environment & Render via EffectComposer (N8AO SSAO + SMAA + Mipmap Bloom + ACES)
    this.effects.update(dt, this.camera);
    if (isSpace && this.spaceEnv) {
      this.spaceEnv.update(
        snapshot.elapsedSec,
        this.camera,
        playerWorldPos,
        snapshot.thermoclineDepthMeters,
      );
    } else if (this.ocean) {
      this.ocean.update(
        snapshot.elapsedSec,
        this.camera,
        playerWorldPos,
        snapshot.thermoclineDepthMeters,
        snapshot.seaFloorDepthMeters,
        this.scene,
      );
    }

    if (this.viewMode !== 'sonar') {
      this.composer.render(dt);
    }
  }

  private computeProjectedVesselMarkers(snapshot: WorldSnapshot): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    const markers: ProjectedVesselMarker[] = [];
    const projVec = new THREE.Vector3();

    for (const v of snapshot.vessels) {
      if (v.destroyed || !v.detected) continue;
      const elevationOffset =
        snapshot.domain === 'space'
          ? -v.depthMeters + 12
          : v.category === 'submarine'
            ? -v.depthMeters + 6
            : 16;
      projVec.set(v.position.x, elevationOffset, v.position.z);
      projVec.project(this.camera);

      const inFront = projVec.z > -1 && projVec.z < 1;
      let screenX = (projVec.x * 0.5 + 0.5) * w;
      let screenY = (-projVec.y * 0.5 + 0.5) * h;

      if (!inFront) {
        screenX = w - screenX;
        screenY = h * 0.52;
      }

      const marginX = 52;
      const marginYTop = 92;
      const marginYBot = 175;
      const onScreen =
        inFront &&
        screenX >= marginX &&
        screenX <= w - marginX &&
        screenY >= marginYTop &&
        screenY <= h - marginYBot;

      const clampedX = Math.max(marginX, Math.min(w - marginX, screenX));
      const clampedY = Math.max(marginYTop, Math.min(h - marginYBot, screenY));

      markers.push({
        id: v.id,
        label: v.classified ? v.name : `CONTACT ${v.id.slice(-3)}`,
        subLabel: v.classified ? v.hullNumber : `${Math.round(v.sonarQuality)}% SOLUTION`,
        rangeMeters: v.rangeMeters,
        hullPct: Math.round((v.hull / v.maxHull) * 100),
        tdcPct: Math.round(v.sonarQuality),
        category: v.category,
        isSelected: snapshot.selectedTargetId === v.id,
        isMissionTarget: v.isMissionTarget,
        xPx: onScreen ? screenX : clampedX,
        yPx: onScreen ? screenY : clampedY,
        onScreen,
      });
    }

    this.lastProjectedMarkers = markers;
  }

  private updateOrbitCamera(anchor: THREE.Vector3, subHeadingRad: number): void {
    const backAngle = subHeadingRad + this.orbitYawRad;
    const horizDist = Math.cos(this.orbitPitchRad) * this.orbitDistance;
    const vertOffset = Math.sin(this.orbitPitchRad) * this.orbitDistance;

    this.camera.position.set(
      anchor.x - Math.sin(backAngle) * horizDist,
      anchor.y + vertOffset + 3.5,
      anchor.z + Math.cos(backAngle) * horizDist,
    );
    this.camera.lookAt(
      anchor.x + Math.sin(subHeadingRad) * 16,
      anchor.y + 3.0,
      anchor.z - Math.cos(subHeadingRad) * 16,
    );
  }

  dispose(): void {
    this.resizeObserver.disconnect();
    this.ocean?.dispose();
    this.spaceEnv?.dispose();
    this.effects.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
