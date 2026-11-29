import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { EffectsManager } from '@/game/renderer/EffectsManager';
import {
  buildProjectileMesh,
  buildSubmarineMesh,
  buildVesselMesh,
  type SubmarineRig,
  type VesselRig,
} from '@/game/renderer/NavalModels';
import { OceanEnvironment } from '@/game/renderer/OceanEnvironment';
import type {
  CameraViewMode,
  SubmarineClassId,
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
 * Coordinates the Three.js WebGL scene, UnrealBloom post-processing,
 * hybrid cameras (3D Chase/Orbit, Attack Periscope, Weapon Cam),
 * 3D screen-space target projection, and tap-to-lock picking.
 */
export class SubmarineSceneController {
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private ocean: OceanEnvironment;
  private effects: EffectsManager;

  private playerRig: SubmarineRig | null = null;
  private loadedPlayerSubClass: SubmarineClassId | null = null;
  private vesselRigs = new Map<string, VesselRig>();
  private projectileMeshes = new Map<string, THREE.Group>();
  private decoyMeshes = new Map<string, THREE.Mesh>();
  private processedEventIds = new Set<string>();

  // Camera state — defaults directly behind submarine bow-forward!
  private viewMode: CameraViewMode = 'orbit';
  private orbitYawRad = 0;
  private orbitPitchRad = 0.2;
  private orbitDistance = 54;
  private periscopeBearingDeg = 0;
  private periscopeElevationDeg = 0;
  private periscopeZoom: 1 | 4 | 12 = 1;
  private activeTimeOfDay: TimeOfDay = 'day';
  private particleTimer = 0;
  private lastProjectedMarkers: ProjectedVesselMarker[] = [];

  // Pointer/Touch gesture & tap-to-select tracking
  private activePointers = new Map<number, { x: number; y: number }>();
  private pointerDownOrigin: { x: number; y: number } | null = null;
  private pointerDragged = false;
  private lastPinchDist = 0;
  private resizeObserver: ResizeObserver;
  private onPickVessel?: (vesselId: string) => void;

  constructor(
    private readonly container: HTMLElement,
    onPickVessel?: (vesselId: string) => void,
  ) {
    this.onPickVessel = onPickVessel;
    const initW = Math.max(1, container.clientWidth || window.innerWidth || 800);
    const initH = Math.max(1, container.clientHeight || window.innerHeight || 600);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(52, initW / initH, 0.5, 14000);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(initW, initH);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    container.appendChild(this.renderer.domElement);

    // Post-Processing: RenderPass + UnrealBloomPass + OutputPass
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(initW, initH), 0.34, 0.42, 0.85);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    this.ocean = new OceanEnvironment(this.scene, this.renderer);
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
    this.orbitPitchRad = 0.2;
    this.orbitDistance = 54;
  }

  isOrbitOffset(): boolean {
    return Math.abs(this.orbitYawRad) > 0.12 || Math.abs(this.orbitPitchRad - 0.2) > 0.22;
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
    this.bloomPass.resolution.set(w, h);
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
            -18,
            26,
          );
        } else {
          this.orbitYawRad += dx * 0.0065;
          this.orbitPitchRad = THREE.MathUtils.clamp(
            this.orbitPitchRad + dy * 0.0055,
            -0.95,
            1.25,
          );
        }
      } else if (this.activePointers.size === 2 && this.viewMode !== 'periscope') {
        const pts = [...this.activePointers.values()];
        const dist = Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y);
        if (this.lastPinchDist > 0) {
          const delta = this.lastPinchDist - dist;
          this.orbitDistance = THREE.MathUtils.clamp(this.orbitDistance + delta * 0.32, 22, 300);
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
        // Pick nearest visible projected vessel marker within 52px tap radius
        let bestId: string | null = null;
        let bestDist = 52;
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
            22,
            300,
          );
        }
      },
      { passive: false },
    );
  }

  renderSnapshot(snapshot: WorldSnapshot, dt: number): void {
    if (this.activeTimeOfDay !== snapshot.timeOfDay) {
      this.activeTimeOfDay = snapshot.timeOfDay;
      this.ocean.setTimeOfDay(snapshot.timeOfDay);
    }

    // 1. Sync Player Submarine 3D Rig
    if (!this.playerRig || this.loadedPlayerSubClass !== snapshot.player.classId) {
      if (this.playerRig) {
        this.scene.remove(this.playerRig.root);
      }
      this.playerRig = buildSubmarineMesh(snapshot.player.classId);
      this.loadedPlayerSubClass = snapshot.player.classId;
      this.scene.add(this.playerRig.root);
    }

    const p = snapshot.player;
    const playerHeadingRad = THREE.MathUtils.degToRad(p.headingDeg);
    this.playerRig.root.position.set(p.position.x, -p.depthMeters, p.position.z);
    this.playerRig.root.rotation.order = 'YXZ';
    this.playerRig.root.rotation.y = Math.PI - playerHeadingRad;
    this.playerRig.root.rotation.x = -THREE.MathUtils.degToRad(p.pitchDeg);
    this.playerRig.root.rotation.z = THREE.MathUtils.degToRad(p.rollDeg);

    // Animate pump-jet rotor, control surfaces & retractable photonic mast
    this.playerRig.propeller.rotation.z += dt * p.speedKnots * 0.95;
    const targetMastY = p.periscopeRaised ? 5.2 : 1.5;
    this.playerRig.periscopeMast.position.y = THREE.MathUtils.lerp(
      this.playerRig.periscopeMast.position.y,
      targetMastY,
      Math.min(1, dt * 4.5),
    );
    this.playerRig.divePlanes.rotation.x = THREE.MathUtils.degToRad(p.pitchDeg * 0.85);
    this.playerRig.rudderFin.rotation.y = THREE.MathUtils.degToRad(-p.rudderInput * 24);

    // 2. Sync World Vessels
    const activeVesselIds = new Set<string>();
    for (const v of snapshot.vessels) {
      if (v.destroyed && v.sinkingProgress >= 1) continue;
      activeVesselIds.add(v.id);

      let rig = this.vesselRigs.get(v.id);
      if (!rig) {
        rig = buildVesselMesh(v.blueprintId);
        this.vesselRigs.set(v.id, rig);
        this.scene.add(rig.root);
      }

      const hdgRad = THREE.MathUtils.degToRad(v.headingDeg);
      let yPos = -v.depthMeters;
      let wavePitch = 0;
      let waveRoll = 0;

      if (v.category !== 'submarine') {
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
        rig.heliRotor.rotation.y += dt * 16.0;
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
        mesh = buildProjectileMesh(proj.weaponType);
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

    // 4. Sync Acoustic Decoys
    const activeDecoyIds = new Set<string>();
    for (const d of snapshot.decoys) {
      activeDecoyIds.add(d.id);
      let mesh = this.decoyMeshes.get(d.id);
      if (!mesh) {
        mesh = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.95, 1),
          new THREE.MeshBasicMaterial({ color: '#38bdf8', wireframe: true }),
        );
        this.decoyMeshes.set(d.id, mesh);
        this.scene.add(mesh);
      }
      mesh.position.set(d.position.x, -d.depthMeters, d.position.z);
      mesh.rotation.y += dt * 3.8;
    }

    for (const [id, mesh] of this.decoyMeshes.entries()) {
      if (!activeDecoyIds.has(id)) {
        this.scene.remove(mesh);
        this.decoyMeshes.delete(id);
      }
    }

    // 5. Continuous Particle Trails & Combat VFX
    this.particleTimer += dt;
    if (this.particleTimer >= 0.06 && !snapshot.paused) {
      this.particleTimer = 0;

      if (Math.abs(p.speedKnots) > 4 || p.cavitating) {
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

      for (const proj of snapshot.projectiles) {
        if (proj.weaponType === 'mk48_torpedo') {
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
        } else if (ev.type === 'missile_broach') {
          this.effects.spawnMissileBroachSplash(ev.position);
        } else if (ev.type === 'active_ping') {
          this.effects.spawnSonarPulseRing(ev.position, ev.severity === 'warning');
        }
      }
    }

    // 6. Update Camera Position & Target
    const playerWorldPos = new THREE.Vector3(p.position.x, -p.depthMeters, p.position.z);

    if (this.viewMode === 'periscope') {
      const waveAtSub = this.ocean.getWaveHeightAt(p.position.x, p.position.z, snapshot.elapsedSec);
      const mastTopY = -p.depthMeters + 9.4;
      const eyeY = p.depthMeters <= 22 ? Math.max(waveAtSub + 2.8, mastTopY) : mastTopY;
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

    // 7. Project detected vessels into 2D screen space for floating Crash-Dive HUD reticles
    this.computeProjectedVesselMarkers(snapshot);

    // 8. Step VFX & Ocean shaders, then render through UnrealBloom EffectComposer
    this.effects.update(dt);
    this.ocean.update(
      snapshot.elapsedSec,
      this.camera,
      playerWorldPos,
      snapshot.thermoclineDepthMeters,
      snapshot.seaFloorDepthMeters,
      this.scene,
    );

    if (this.viewMode !== 'sonar') {
      this.composer.render();
    }
  }

  private computeProjectedVesselMarkers(snapshot: WorldSnapshot): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    const markers: ProjectedVesselMarker[] = [];
    const projVec = new THREE.Vector3();

    for (const v of snapshot.vessels) {
      if (v.destroyed || !v.detected) continue;
      const elevationOffset = v.category === 'submarine' ? -v.depthMeters + 6 : 16;
      projVec.set(v.position.x, elevationOffset, v.position.z);
      projVec.project(this.camera);

      const inFront = projVec.z > -1 && projVec.z < 1;
      let screenX = (projVec.x * 0.5 + 0.5) * w;
      let screenY = (-projVec.y * 0.5 + 0.5) * h;

      if (!inFront) {
        // Flip behind-camera coordinates to screen edges so player sees directional indicator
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
        label: v.classified ? v.name : `SONAR CONTACT ${v.id.slice(-3)}`,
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
      anchor.y + vertOffset + 3.0,
      anchor.z + Math.cos(backAngle) * horizDist,
    );
    this.camera.lookAt(
      anchor.x + Math.sin(subHeadingRad) * 10,
      anchor.y + 2.2,
      anchor.z - Math.cos(subHeadingRad) * 10,
    );
  }

  dispose(): void {
    this.resizeObserver.disconnect();
    this.ocean.dispose();
    this.effects.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
