import * as THREE from 'three';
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
  WorldSnapshot,
} from '@/types/game';

/**
 * Coordinates the Three.js WebGL scene, hybrid cameras (3D Orbit, Attack Periscope, Weapon Cam),
 * submarine/fleet model lifecycle, and real-time VFX synchronization.
 */
export class SubmarineSceneController {
  private renderer: THREE.WebGLRenderer;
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

  // Camera state
  private viewMode: CameraViewMode = 'orbit';
  private orbitYawRad = 0.65;
  private orbitPitchRad = 0.24;
  private orbitDistance = 68;
  private periscopeBearingDeg = 0;
  private periscopeElevationDeg = 0;
  private periscopeZoom = 1; // 1x | 4x | 12x
  private activeTimeOfDay: TimeOfDay = 'day';
  private particleTimer = 0;

  // Pointer/Touch gesture tracking
  private activePointers = new Map<number, { x: number; y: number }>();
  private lastPinchDist = 0;
  private resizeObserver: ResizeObserver;

  constructor(private readonly container: HTMLElement) {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      55,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.5,
      14000,
    );

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(container.clientWidth || 800, container.clientHeight || 600);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    container.appendChild(this.renderer.domElement);

    this.ocean = new OceanEnvironment(this.scene);
    this.effects = new EffectsManager(this.scene);

    this.bindInputGestures(this.renderer.domElement);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);
  }

  setViewMode(mode: CameraViewMode): void {
    this.viewMode = mode;
    if (mode !== 'periscope') {
      this.camera.fov = 55;
      this.camera.updateProjectionMatrix();
    } else {
      this.applyPeriscopeFov();
    }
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
  }

  private applyPeriscopeFov(): void {
    this.camera.fov = this.periscopeZoom === 12 ? 6.5 : this.periscopeZoom === 4 ? 16 : 46;
    this.camera.updateProjectionMatrix();
  }

  private handleResize(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private bindInputGestures(dom: HTMLCanvasElement): void {
    dom.addEventListener('pointerdown', (e) => {
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.activePointers.size === 2) {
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

      if (this.activePointers.size === 1) {
        if (this.viewMode === 'periscope') {
          const sens = this.periscopeZoom === 12 ? 0.045 : this.periscopeZoom === 4 ? 0.1 : 0.22;
          this.periscopeBearingDeg = (this.periscopeBearingDeg + dx * sens + 360) % 360;
          this.periscopeElevationDeg = THREE.MathUtils.clamp(
            this.periscopeElevationDeg - dy * sens * 0.65,
            -18,
            28,
          );
        } else {
          this.orbitYawRad -= dx * 0.0065;
          this.orbitPitchRad = THREE.MathUtils.clamp(
            this.orbitPitchRad + dy * 0.0055,
            -1.15,
            1.28,
          );
        }
      } else if (this.activePointers.size === 2 && this.viewMode !== 'periscope') {
        const pts = [...this.activePointers.values()];
        const dist = Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y);
        if (this.lastPinchDist > 0) {
          const delta = this.lastPinchDist - dist;
          this.orbitDistance = THREE.MathUtils.clamp(this.orbitDistance + delta * 0.35, 24, 340);
        }
        this.lastPinchDist = dist;
      }
    });

    const clearPointer = (e: PointerEvent) => {
      this.activePointers.delete(e.pointerId);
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
            this.orbitDistance + e.deltaY * 0.08,
            24,
            340,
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
    // Right-handed naval: 0 deg = -Z (North), 90 deg = +X (East); local mesh bow = +Z -> yaw = PI - headingRad
    this.playerRig.root.rotation.order = 'YXZ';
    this.playerRig.root.rotation.y = Math.PI - playerHeadingRad;
    this.playerRig.root.rotation.x = -THREE.MathUtils.degToRad(p.pitchDeg);
    this.playerRig.root.rotation.z = THREE.MathUtils.degToRad(p.rollDeg);

    // Animate pump-jet rotor & retractable photonic mast
    this.playerRig.propeller.rotation.z += dt * p.speedKnots * 0.85;
    const targetMastY = p.periscopeRaised ? 5.6 : 2.1;
    this.playerRig.periscopeMast.position.y = THREE.MathUtils.lerp(
      this.playerRig.periscopeMast.position.y,
      targetMastY,
      Math.min(1, dt * 4.5),
    );
    this.playerRig.divePlanes.rotation.x = THREE.MathUtils.degToRad(p.pitchDeg * 0.8);

    // 2. Sync World Vessels (Civilian Shipping, Warships, Carriers, Enemy Subs)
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
        const waveCenter = this.ocean.getWaveHeightAt(v.position.x, v.position.z, snapshot.elapsedSec);
        const waveBow = this.ocean.getWaveHeightAt(
          v.position.x + Math.sin(hdgRad) * 18,
          v.position.z - Math.cos(hdgRad) * 18,
          snapshot.elapsedSec,
        );
        yPos = waveCenter - v.sinkingProgress * 28;
        wavePitch = Math.atan2(waveBow - waveCenter, 18) * 0.65;
        waveRoll = Math.sin(snapshot.elapsedSec * 0.9 + v.position.x * 0.02) * 0.03;
      }

      rig.root.position.set(v.position.x, yPos, v.position.z);
      rig.root.rotation.order = 'YXZ';
      rig.root.rotation.y = Math.PI - hdgRad;
      rig.root.rotation.x =
        -THREE.MathUtils.degToRad(v.pitchDeg) - wavePitch + v.sinkingProgress * 0.42;
      rig.root.rotation.z =
        THREE.MathUtils.degToRad(v.rollDeg) + waveRoll + v.sinkingProgress * 0.68;

      if (rig.radarSpinner && !v.destroyed) {
        rig.radarSpinner.rotation.y += dt * 2.4;
      }
    }

    for (const [id, rig] of this.vesselRigs.entries()) {
      if (!activeVesselIds.has(id)) {
        this.scene.remove(rig.root);
        this.vesselRigs.delete(id);
      }
    }

    // 3. Sync Torpedoes & VLS Anti-Ship Missiles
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
          new THREE.OctahedronGeometry(0.9, 1),
          new THREE.MeshBasicMaterial({ color: '#22d3ee', wireframe: true }),
        );
        this.decoyMeshes.set(d.id, mesh);
        this.scene.add(mesh);
      }
      mesh.position.set(d.position.x, -d.depthMeters, d.position.z);
      mesh.rotation.y += dt * 3.5;
    }

    for (const [id, mesh] of this.decoyMeshes.entries()) {
      if (!activeDecoyIds.has(id)) {
        this.scene.remove(mesh);
        this.decoyMeshes.delete(id);
      }
    }

    // 5. Continuous Particle Trails & Combat Events
    this.particleTimer += dt;
    if (this.particleTimer >= 0.065 && !snapshot.paused) {
      this.particleTimer = 0;

      // Player cavitation bubbles
      if (Math.abs(p.speedKnots) > 6 || p.cavitating) {
        const sternOffset = 19;
        this.effects.spawnCavitationBubble(
          {
            x: p.position.x - Math.sin(playerHeadingRad) * sternOffset,
            y: -p.depthMeters,
            z: p.position.z + Math.cos(playerHeadingRad) * sternOffset,
          },
          p.cavitating ? 0.95 : 0.42,
        );
      }

      // Surface ship wakes & burning ship smoke
      for (const v of snapshot.vessels) {
        if (v.category !== 'submarine' && v.speedKnots > 3 && !v.destroyed) {
          const vHdg = THREE.MathUtils.degToRad(v.headingDeg);
          const wy = this.ocean.getWaveHeightAt(v.position.x, v.position.z, snapshot.elapsedSec);
          this.effects.spawnWakeFoam(
            v.position.x - Math.sin(vHdg) * 26,
            wy,
            v.position.z + Math.cos(vHdg) * 26,
            8,
          );
        }
        if ((v.hull < v.maxHull * 0.55 || v.aiState === 'sinking') && v.category !== 'submarine') {
          this.effects.spawnSmokeColumn({ x: v.position.x, y: 2, z: v.position.z });
        }
      }

      // Projectile wakes / rocket plumes
      for (const proj of snapshot.projectiles) {
        if (proj.weaponType === 'mk48_torpedo') {
          this.effects.spawnCavitationBubble(proj.position, 0.36);
        } else {
          this.effects.spawnMissileExhaust(proj.position);
        }
      }
    }

    // Discrete one-shot VFX events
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
      const mastTopY = -p.depthMeters + 9.2;
      const eyeY = p.depthMeters <= 22 ? Math.max(waveAtSub + 2.4, mastTopY) : mastTopY;
      this.camera.position.set(
        p.position.x + Math.sin(playerHeadingRad) * 6.5,
        eyeY,
        p.position.z - Math.cos(playerHeadingRad) * 6.5,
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
          tracked.position.x - Math.sin(wHdg) * 16,
          tracked.position.y + 4.2,
          tracked.position.z + Math.cos(wHdg) * 16,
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

    // 7. Step VFX & Ocean shaders, then render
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
      this.renderer.render(this.scene, this.camera);
    }
  }

  private updateOrbitCamera(anchor: THREE.Vector3, subHeadingRad: number): void {
    const backAngle = subHeadingRad + this.orbitYawRad;
    const horizDist = Math.cos(this.orbitPitchRad) * this.orbitDistance;
    const vertOffset = Math.sin(this.orbitPitchRad) * this.orbitDistance;

    this.camera.position.set(
      anchor.x - Math.sin(backAngle) * horizDist,
      anchor.y + vertOffset,
      anchor.z + Math.cos(backAngle) * horizDist,
    );
    this.camera.lookAt(anchor.x, anchor.y + 1.5, anchor.z);
  }

  dispose(): void {
    this.resizeObserver.disconnect();
    this.ocean.dispose();
    this.effects.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
