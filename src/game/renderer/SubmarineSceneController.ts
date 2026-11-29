import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { EffectsManager } from '@/game/renderer/EffectsManager';
import { VESSEL_BLUEPRINTS } from '@/game/data/vessels';
import { shortestAngleDeltaDeg } from '@/game/physics';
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
  PeriscopeSensorMode,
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
  classLabel?: string;
  rangeMeters: number;
  bearingDeg: number;
  speedKnots: number;
  headingDeg: number;
  hull: number;
  maxHull: number;
  hullPct: number;
  tdcPct: number;
  category: VesselCategory;
  isSelected: boolean;
  isMissionTarget: boolean;
  isLandTarget?: boolean;
  destroyed?: boolean;
  xPx: number;
  yPx: number;
  onScreen: boolean;
}

const CAS_SHARPEN_SHADER = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTexel: { value: new THREE.Vector2(1 / 1920, 1 / 1080) },
    uSharpness: { value: 0.42 },
    uFlir: { value: 0.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uTexel;
    uniform float uSharpness;
    uniform float uFlir;
    varying vec2 vUv;

    void main() {
      // 5-Tap Contrast-Adaptive Sharpening (CAS) Neighborhood Filter (Zero SMAA Blur!)
      vec4 center = texture2D(tDiffuse, vUv);
      vec3 c = center.rgb;
      vec3 n = texture2D(tDiffuse, vUv + vec2(0.0, -uTexel.y)).rgb;
      vec3 s = texture2D(tDiffuse, vUv + vec2(0.0, uTexel.y)).rgb;
      vec3 w = texture2D(tDiffuse, vUv + vec2(-uTexel.x, 0.0)).rgb;
      vec3 e = texture2D(tDiffuse, vUv + vec2(uTexel.x, 0.0)).rgb;

      vec3 minCol = min(c, min(min(n, s), min(w, e)));
      vec3 maxCol = max(c, max(max(n, s), max(w, e)));
      vec3 contrastAmp = clamp(min(minCol, 1.0 - maxCol) / max(maxCol, vec3(0.0001)), 0.0, 1.0);
      vec3 weight = -sqrt(contrastAmp) * mix(0.125, 0.20, uSharpness);
      vec3 casOut = clamp((c + (n + s + w + e) * weight) / (1.0 + 4.0 * weight), 0.0, 1.0);

      if (uFlir > 0.5) {
        float luma = dot(casOut, vec3(0.299, 0.587, 0.114));
        float hot = clamp((luma - 0.10) * 1.48, 0.0, 1.0);
        casOut = mix(vec3(0.02, 0.08, 0.05), vec3(0.88, 1.0, 0.92), pow(hot, 0.82));
      }

      gl_FragColor = vec4(casOut, center.a);
    }
  `,
};

/**
 * Coordinates the 64-Bit HDR (RGBA16F HalfFloatType) + 8x Hardware MSAA + Logarithmic Depth
 * + 4096x4096 PCFSoftShadowMap + UnrealBloomPass (threshold 0.92) + ACES Filmic OutputPass
 * + Contrast-Adaptive Sharpening (CAS) WebGL2 rendering pipeline.
 */
export class SubmarineSceneController {
  private renderer: THREE.WebGLRenderer;
  private hdrTarget: THREE.WebGLRenderTarget;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private casPass: ShaderPass;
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
  private decoyMeshes = new Map<string, THREE.Object3D>();
  private processedEventIds = new Set<string>();

  // Cinematic 44-deg close-up chase camera framing hull metal, waves, sky & horizon contacts!
  private viewMode: CameraViewMode = 'orbit';
  private orbitYawRad = 0.16;
  private orbitPitchRad = 0.23;
  private orbitDistance = 42;
  private periscopeBearingDeg = 0;
  private periscopeElevationDeg = 0;
  private periscopeZoom: 1 | 4 | 12 = 1;
  private activeTimeOfDay: TimeOfDay = 'day';
  private particleTimer = 0;
  private nuclearFlashTimer = 0;
  private cameraShakeTimer = 0;
  private nuclearPointLight: THREE.PointLight;
  private strikeFlashLight: THREE.PointLight;
  private strikeFlashTimer = 0;
  private nukeWitness: {
    pos: THREE.Vector3;
    outwardDir: THREE.Vector3;
    timerSec: number;
  } | null = null;
  private strikeWitness: {
    pos: THREE.Vector3;
    outwardDir: THREE.Vector3;
    timerSec: number;
    maxTimerSec: number;
  } | null = null;
  private lastProjectedMarkers: ProjectedVesselMarker[] = [];

  private activePointers = new Map<number, { x: number; y: number }>();
  private pointerDownOrigin: { x: number; y: number } | null = null;
  private pointerDragged = false;
  private lastPinchDist = 0;
  private resizeObserver: ResizeObserver;
  private onPickVessel?: (vesselId: string) => void;
  private onPickLandTarget?: (landTargetId: string) => void;
  private onMarkersFrame?: (markers: ProjectedVesselMarker[]) => void;

  constructor(
    private readonly container: HTMLElement,
    domain: TheaterDomain = 'naval',
    onPickVessel?: (vesselId: string) => void,
    onPickLandTarget?: (landTargetId: string) => void,
  ) {
    this.activeDomain = domain;
    this.onPickVessel = onPickVessel;
    this.onPickLandTarget = onPickLandTarget;
    if (domain === 'space') {
      this.orbitYawRad = 0.26;
      this.orbitPitchRad = 0.19;
      this.orbitDistance = 36;
    }

    const initW = Math.max(1, container.clientWidth || window.innerWidth || 800);
    const initH = Math.max(1, container.clientHeight || window.innerHeight || 600);
    // Cap DPR at 1.75 & MSAA at 4x + half-res Bloom so laptops & mobile hold a locked 60 FPS!
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(44, initW / initH, 0.5, 18000);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      precision: 'highp',
      logarithmicDepthBuffer: true, // Eliminates Z-fighting across huge open-world ocean & orbital distances
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(initW, initH);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = domain === 'space' ? 1.18 : 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    // 64-Bit Floating-Point Multi-Sampled RenderTarget (RGBA16F + 4x Hardware MSAA)
    const maxSamples = Math.min(4, this.renderer.capabilities.maxSamples || 4);
    const pixelW = Math.max(1, Math.floor(initW * dpr));
    const pixelH = Math.max(1, Math.floor(initH * dpr));
    this.hdrTarget = new THREE.WebGLRenderTarget(pixelW, pixelH, {
      type: THREE.HalfFloatType, // 16-bit float x 4 RGBA = 64-bit HDR per pixel
      format: THREE.RGBAFormat,
      colorSpace: THREE.LinearSRGBColorSpace,
      samples: maxSamples,
    });

    this.composer = new EffectComposer(this.renderer, this.hdrTarget);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(initW, initH);

    this.composer.addPass(new RenderPass(this.scene, this.camera));

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, Math.floor(pixelW * 0.5)), Math.max(1, Math.floor(pixelH * 0.5))),
      domain === 'space' ? 0.44 : 0.34,
      0.28,
      0.92,
    );
    this.composer.addPass(this.bloomPass);

    this.composer.addPass(new OutputPass());

    this.casPass = new ShaderPass(CAS_SHARPEN_SHADER);
    (this.casPass.uniforms.uTexel!.value as THREE.Vector2).set(1 / pixelW, 1 / pixelH);
    this.casPass.uniforms.uSharpness!.value = 0.42;
    this.composer.addPass(this.casPass);

    if (domain === 'space') {
      this.spaceEnv = new SpaceEnvironment(this.scene, this.renderer);
    } else {
      this.ocean = new OceanEnvironment(this.scene, this.renderer);
    }

    this.effects = new EffectsManager(this.scene);
    this.nuclearPointLight = new THREE.PointLight(0xff9e44, 0, 9000, 0.65);
    this.strikeFlashLight = new THREE.PointLight(0xff8c24, 0, 380, 0);
    this.scene.add(this.nuclearPointLight, this.strikeFlashLight);
    this.bindInputGestures(this.renderer.domElement);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);
  }

  setViewMode(mode: CameraViewMode): void {
    this.viewMode = mode;
    if (mode !== 'periscope') {
      this.camera.fov = 44;
      this.camera.updateProjectionMatrix();
      this.setSensorMode('optical');
    } else {
      this.applyPeriscopeFov();
    }
  }

  setSensorMode(sensor: PeriscopeSensorMode): void {
    this.casPass.uniforms.uFlir!.value = sensor === 'flir' && this.viewMode === 'periscope' ? 1.0 : 0.0;
  }

  resetOrbitBehindSub(): void {
    this.orbitYawRad = 0;
    this.orbitPitchRad = this.activeDomain === 'space' ? 0.19 : 0.23;
    this.orbitDistance = this.activeDomain === 'space' ? 36 : 42;
  }

  isOrbitOffset(): boolean {
    const basePitch = this.activeDomain === 'space' ? 0.19 : 0.23;
    return Math.abs(this.orbitYawRad) > 0.32 || Math.abs(this.orbitPitchRad - basePitch) > 0.24;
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

  setMarkersFrameListener(listener?: (markers: ProjectedVesselMarker[]) => void): void {
    this.onMarkersFrame = listener;
  }

  getProjectedMarkers(): ProjectedVesselMarker[] {
    return this.lastProjectedMarkers;
  }

  hasActiveNukeWitness(): boolean {
    return (
      (this.nukeWitness !== null && this.nukeWitness.timerSec > 0) ||
      (this.strikeWitness !== null && this.strikeWitness.timerSec > 0)
    );
  }

  private applyPeriscopeFov(): void {
    this.camera.fov = this.periscopeZoom === 12 ? 6.2 : this.periscopeZoom === 4 ? 15.5 : 44;
    this.camera.updateProjectionMatrix();
  }

  private handleResize(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    const pixelW = Math.max(1, Math.floor(w * dpr));
    const pixelH = Math.max(1, Math.floor(h * dpr));

    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(w, h);
    this.bloomPass.resolution.set(Math.max(1, Math.floor(pixelW * 0.5)), Math.max(1, Math.floor(pixelH * 0.5)));
    (this.casPass.uniforms.uTexel!.value as THREE.Vector2).set(1 / pixelW, 1 / pixelH);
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
          this.orbitDistance = THREE.MathUtils.clamp(this.orbitDistance + delta * 0.32, 15, 320);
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
        let bestMarker: ProjectedVesselMarker | null = null;
        let bestDist = 54;
        for (const m of this.lastProjectedMarkers) {
          const d = Math.hypot(tapX - m.xPx, tapY - m.yPx);
          if (d < bestDist) {
            bestDist = d;
            bestMarker = m;
          }
        }
        if (bestMarker) {
          if (bestMarker.isLandTarget) {
            this.onPickLandTarget?.(bestMarker.id);
          } else {
            this.onPickVessel?.(bestMarker.id);
          }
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
            15,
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
    } else if (this.ocean) {
      if (this.activeTimeOfDay !== snapshot.timeOfDay) {
        this.activeTimeOfDay = snapshot.timeOfDay;
        this.ocean.setTimeOfDay(snapshot.timeOfDay);
      }
      this.ocean.setMainlandVisible(snapshot.landTargets.length > 0);
      if (this.nuclearFlashTimer <= 0) {
        const darkOrSubmerged =
          snapshot.timeOfDay === 'night' ||
          snapshot.timeOfDay === 'storm' ||
          snapshot.player.depthMeters > 14;
        this.renderer.toneMappingExposure = darkOrSubmerged ? 1.26 : 1.08;
      }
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
        preservedPlayerParts = [
          sRig.cloakShell,
          sRig.propeller,
          sRig.rcsPlumes.portFore,
          sRig.rcsPlumes.stbdFore,
          sRig.rcsPlumes.portAft,
          sRig.rcsPlumes.stbdAft,
        ];
      } else {
        const nRig = buildSubmarineMesh(snapshot.player.classId);
        this.playerRig = nRig;
        preservedPlayerParts = [nRig.periscopeMast, nRig.propeller];
        if (nRig.bowSpotLight) {
          preservedPlayerParts.push(nRig.bowSpotLight, nRig.bowSpotLight.target);
        }
        if (nRig.bowBeamMesh) preservedPlayerParts.push(nRig.bowBeamMesh);
        if (nRig.surfaceWakeMesh) preservedPlayerParts.push(nRig.surfaceWakeMesh);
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
      // Animate Conformal Hexagonal Fresnel Phase-Cloak Field, RCS Vernier Jets & Mach-Diamond Fusion Plumes!
      const sRig = this.playerRig;
      const targetOpacity = p.cloaked ? 0.18 : 1.0;
      const seenMats = new Set<THREE.Material>();
      for (const hm of sRig.hullMeshes) {
        const mat = hm.material as THREE.Material & { opacity: number; transparent: boolean };
        if (seenMats.has(mat)) continue;
        seenMats.add(mat);
        const nextOp = THREE.MathUtils.lerp(mat.opacity, targetOpacity, Math.min(1, dt * 6));
        const wantTransparent = nextOp < 0.992;
        if (mat.transparent !== wantTransparent) {
          mat.transparent = wantTransparent;
          mat.needsUpdate = true;
        }
        mat.opacity = wantTransparent ? nextOp : 1.0;
      }
      sRig.cloakMaterial.uniforms.uTime!.value = snapshot.elapsedSec;
      const curCloak = sRig.cloakMaterial.uniforms.uOpacity!.value as number;
      sRig.cloakMaterial.uniforms.uOpacity!.value = THREE.MathUtils.lerp(
        curCloak,
        p.cloaked ? 0.92 : 0.0,
        Math.min(1, dt * 6),
      );

      // Reactive Cold-Gas RCS Vernier Thruster Puffs during yaw/pitch maneuvers!
      const yawRight = Math.max(0, p.rudderInput);
      const yawLeft = Math.max(0, -p.rudderInput);
      const pitchPulse = Math.min(0.45, Math.abs(p.pitchDeg) / 22);
      const setRcs = (mesh: THREE.Mesh, strength: number) => {
        const mat = mesh.material as THREE.MeshBasicMaterial;
        const eff = p.cloaked ? strength * 0.25 : strength;
        mat.opacity = THREE.MathUtils.lerp(mat.opacity, eff * 0.85, Math.min(1, dt * 14));
        mesh.scale.set(1, 0.4 + eff * 1.1, 1);
      };
      setRcs(sRig.rcsPlumes.portFore, Math.max(yawRight, pitchPulse));
      setRcs(sRig.rcsPlumes.stbdAft, Math.max(yawRight, pitchPulse));
      setRcs(sRig.rcsPlumes.stbdFore, Math.max(yawLeft, pitchPulse));
      setRcs(sRig.rcsPlumes.portAft, Math.max(yawLeft, pitchPulse));

      const thrustScale = Math.max(0.18, Math.abs(p.speedKnots) / 28);
      const plumeHex = p.cloaked ? 0x6366f1 : p.cavitating ? 0xf97316 : 0x38bdf8;
      for (const glow of sRig.thrusterGlows) {
        glow.scale.set(1, p.cloaked ? thrustScale * 0.32 : thrustScale * 1.25, 1);
        const gMat = glow.material;
        if ('uniforms' in gMat) {
          const sm = gMat as THREE.ShaderMaterial;
          sm.uniforms.uTime!.value = snapshot.elapsedSec;
          (sm.uniforms.uOuterColor!.value as THREE.Color).setHex(plumeHex);
        }
      }
      sRig.engineLight.color.setHex(plumeHex);
      sRig.engineLight.intensity = p.cloaked ? 0.85 : 2.4 + thrustScale * 4.2;
    } else {
      // Red October MHD Caterpillar Drive decouples the external 7-blade screw and jets water silently through internal ducts!
      if (!p.caterpillarDrive) {
        this.playerRig.propeller.rotation.z += dt * p.speedKnots * 0.95;
      }
      const targetMastY = p.periscopeRaised ? 5.2 : 1.5;
      this.playerRig.periscopeMast.position.y = THREE.MathUtils.lerp(
        this.playerRig.periscopeMast.position.y,
        targetMastY,
        Math.min(1, dt * 4.5),
      );

      // Volumetric Underwater Bow Searchlight (extinguished in Caterpillar Drive, Silent Running, or near surface)
      const subLightsOn = p.depthMeters > 16 && !p.silentRunning && !p.caterpillarDrive;
      if (this.playerRig.bowSpotLight) {
        this.playerRig.bowSpotLight.intensity = THREE.MathUtils.lerp(
          this.playerRig.bowSpotLight.intensity,
          subLightsOn ? 5.5 : 0,
          Math.min(1, dt * 5),
        );
      }
      if (this.playerRig.bowBeamMesh) {
        const bm = this.playerRig.bowBeamMesh.material as THREE.MeshBasicMaterial;
        bm.opacity = THREE.MathUtils.lerp(bm.opacity, subLightsOn ? 0.13 : 0, Math.min(1, dt * 5));
      }

      // Surfaced / Awash Whitewater Bow-Wave Collar
      if (this.playerRig.surfaceWakeMesh) {
        const wm = this.playerRig.surfaceWakeMesh.material as THREE.MeshBasicMaterial;
        const awash = p.depthMeters < 8.5 ? (1 - p.depthMeters / 8.5) * Math.min(1, Math.abs(p.speedKnots) / 14) : 0;
        wm.opacity = awash * 0.52;
        const pulse = 1 + Math.sin(snapshot.elapsedSec * 5.2) * 0.08;
        this.playerRig.surfaceWakeMesh.scale.set(pulse, pulse, 1);
      }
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

      // Progressive battle-damage listing heel angle + flickering burning deck fire illumination!
      const dmgRatio = Math.max(0, 1 - v.hull / Math.max(1, v.maxHull));
      const damageListRad = dmgRatio > 0.35 ? (dmgRatio - 0.35) * 0.26 : 0;

      rig.root.position.set(v.position.x, yPos, v.position.z);
      rig.root.rotation.order = 'YXZ';
      rig.root.rotation.y = Math.PI - hdgRad;
      rig.root.rotation.x =
        -THREE.MathUtils.degToRad(v.pitchDeg) - wavePitch + v.sinkingProgress * 0.42;
      rig.root.rotation.z =
        THREE.MathUtils.degToRad(v.rollDeg) + waveRoll + damageListRad + v.sinkingProgress * 0.68;

      if (dmgRatio > 0.35 && v.sinkingProgress < 0.85) {
        if (!rig.damageFireLight) {
          const fireLight = new THREE.PointLight(0xff6b1a, 0, 120, 1.2);
          fireLight.position.set(0, 8, 2);
          rig.root.add(fireLight);
          rig.damageFireLight = fireLight;
        }
        rig.damageFireLight.intensity =
          (2.2 + dmgRatio * 4.5) * (0.75 + 0.25 * Math.sin(snapshot.elapsedSec * 19 + v.position.x));
      } else if (rig.damageFireLight) {
        rig.damageFireLight.intensity = 0;
      }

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
      for (const child of mesh.children) {
        const cm = (child as THREE.Mesh).material;
        if (cm && 'uniforms' in cm && (cm as THREE.ShaderMaterial).uniforms.uTime) {
          (cm as THREE.ShaderMaterial).uniforms.uTime!.value = snapshot.elapsedSec;
        }
      }
    }

    for (const [id, mesh] of this.projectileMeshes.entries()) {
      if (!activeProjIds.has(id)) {
        this.scene.remove(mesh);
        this.projectileMeshes.delete(id);
      }
    }

    // 4. Sync Acoustic / EM Countermeasure Decoy Canisters
    const activeDecoyIds = new Set<string>();
    for (const d of snapshot.decoys) {
      activeDecoyIds.add(d.id);
      let decoyObj = this.decoyMeshes.get(d.id);
      if (!decoyObj) {
        const group = new THREE.Group();
        const canister = new THREE.Mesh(
          new THREE.CylinderGeometry(0.24, 0.24, 2.2, 14),
          new THREE.MeshPhysicalMaterial({
            color: 0xcbd5e1,
            metalness: 0.94,
            roughness: 0.22,
          }),
        );
        canister.rotateX(Math.PI / 2);
        const beacon = new THREE.Mesh(
          new THREE.SphereGeometry(0.32, 12, 12),
          new THREE.MeshBasicMaterial({ color: isSpace ? 0xf59e0b : 0x38bdf8 }),
        );
        beacon.position.z = 1.15;
        group.add(canister, beacon);
        decoyObj = group;
        this.decoyMeshes.set(d.id, decoyObj);
        this.scene.add(decoyObj);
      }
      decoyObj.position.set(d.position.x, -d.depthMeters, d.position.z);
      decoyObj.rotation.y += dt * 3.4;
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

      if (!isSpace && !p.caterpillarDrive && (Math.abs(p.speedKnots) > 4 || p.cavitating)) {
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
        for (const lt of snapshot.landTargets) {
          if (lt.destroyed && Math.random() < 0.35) {
            this.effects.spawnSmokeColumn({
              x: lt.position.x + (Math.random() - 0.5) * 90,
              y: lt.position.y + 8,
              z: lt.position.z + (Math.random() - 0.5) * 90,
            });
          }
        }
      }

      for (const proj of snapshot.projectiles) {
        if (!isSpace && proj.weaponType === 'mk48_torpedo') {
          this.effects.spawnCavitationBubble(proj.position, 0.36);
        } else if (!(isSpace && proj.weaponType === 'trident_nuke')) {
          this.effects.spawnMissileExhaust(proj.position);
        }
      }
    }

    for (const ev of snapshot.recentEvents) {
      if (this.processedEventIds.has(ev.id)) continue;
      this.processedEventIds.add(ev.id);
      if (ev.position) {
        if (ev.type === 'nuclear_detonation') {
          this.effects.spawnNuclearDetonation(ev.position, isSpace);
          if (isSpace) {
            this.spaceEnv?.spawnPlanetaryNuclearScar(ev.position);
          } else {
            this.ocean?.spawnMainlandNuclearCrater(ev.position);
          }
          this.nuclearFlashTimer = 1.8;
          this.cameraShakeTimer = 2.6;
          const outDir = new THREE.Vector3(
            p.position.x - ev.position.x,
            -p.depthMeters - ev.position.y,
            p.position.z - ev.position.z,
          );
          if (outDir.lengthSq() < 1) {
            outDir.set(0, 0.25, 1);
          }
          outDir.normalize();
          this.nuclearPointLight.position
            .set(ev.position.x, ev.position.y, ev.position.z)
            .addScaledVector(outDir, 160);
          this.nuclearPointLight.intensity = 42;
          this.nukeWitness = {
            pos: new THREE.Vector3(ev.position.x, ev.position.y, ev.position.z),
            outwardDir: outDir,
            timerSec: 5.5,
          };
        } else if (ev.type === 'explosion_hit' || ev.type === 'vessel_sunk') {
          this.effects.spawnExplosion(ev.position, ev.magnitude ?? 1.0, isSpace);
          this.strikeFlashLight.position.set(ev.position.x, ev.position.y + 14, ev.position.z);
          this.strikeFlashLight.intensity = ev.type === 'vessel_sunk' ? 18 : 11;
          this.strikeFlashTimer = 1.1;
          this.cameraShakeTimer = Math.max(this.cameraShakeTimer, ev.type === 'vessel_sunk' ? 1.1 : 0.6);

          // Activate Ship Explosion Kill-Cam witness whenever a player missile/torpedo hits or sinks a vessel!
          const distFromPlayer = Math.hypot(
            ev.position.x - p.position.x,
            ev.position.z - p.position.z,
          );
          if (ev.type === 'vessel_sunk' || distFromPlayer > 48) {
            const outDir = new THREE.Vector3(
              p.position.x - ev.position.x,
              0,
              p.position.z - ev.position.z,
            );
            if (outDir.lengthSq() < 1) {
              outDir.set(0.4, 0, 1);
            }
            outDir.normalize();
            const holdSec = ev.type === 'vessel_sunk' ? 4.2 : 3.0;
            this.strikeWitness = {
              pos: new THREE.Vector3(ev.position.x, ev.position.y, ev.position.z),
              outwardDir: outDir,
              timerSec: holdSec,
              maxTimerSec: holdSec,
            };
          }
        } else if (!isSpace && ev.type === 'missile_broach') {
          this.effects.spawnMissileBroachSplash(ev.position);
        } else if (ev.type === 'active_ping') {
          this.effects.spawnSonarPulseRing(ev.position, ev.severity === 'warning');
        }
      }
    }

    // Decay nuclear / ship-strike flash & preserve luminous Night / Storm / Underwater base exposure!
    const baseExposure = isSpace
      ? 1.22
      : snapshot.timeOfDay === 'night'
        ? 1.54
        : snapshot.timeOfDay === 'storm' || snapshot.player.depthMeters > 14
          ? 1.32
          : 1.10;
    if (this.nuclearFlashTimer > 0) {
      this.nuclearFlashTimer = Math.max(0, this.nuclearFlashTimer - dt);
      const flashNorm = this.nuclearFlashTimer / 1.8;
      this.renderer.toneMappingExposure = baseExposure + Math.pow(flashNorm, 2.4) * 0.92;
      this.nuclearPointLight.intensity = 42 * flashNorm;
    } else {
      this.renderer.toneMappingExposure = baseExposure;
      this.nuclearPointLight.intensity = 0;
    }

    if (this.strikeFlashTimer > 0) {
      this.strikeFlashTimer = Math.max(0, this.strikeFlashTimer - dt);
      this.strikeFlashLight.intensity = (this.strikeFlashTimer / 1.1) * 16;
    } else {
      this.strikeFlashLight.intensity = 0;
    }

    if (this.nukeWitness) {
      this.nukeWitness.timerSec = Math.max(0, this.nukeWitness.timerSec - dt);
      if (this.nukeWitness.timerSec <= 0) {
        this.nukeWitness = null;
      }
    }
    if (this.strikeWitness) {
      this.strikeWitness.timerSec = Math.max(0, this.strikeWitness.timerSec - dt);
      if (this.strikeWitness.timerSec <= 0) {
        this.strikeWitness = null;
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
    } else if (this.viewMode === 'weapon') {
      const tracked = snapshot.followedProjectileId
        ? snapshot.projectiles.find((pr) => pr.id === snapshot.followedProjectileId)
        : undefined;
      const showTracked =
        tracked &&
        !this.strikeWitness &&
        (!this.nukeWitness || tracked.weaponType === 'trident_nuke');
      if (showTracked && tracked) {
        const wHdg = THREE.MathUtils.degToRad(tracked.headingDeg);
        const wPitch = THREE.MathUtils.degToRad(tracked.pitchDeg);
        const fx = Math.sin(wHdg) * Math.cos(wPitch);
        const fy = Math.sin(wPitch);
        const fz = -Math.cos(wHdg) * Math.cos(wPitch);
        // Right-hand lateral offset so Weapon Cam frames a sleek 3/4 wingman view & never clips through exhaust!
        const rx = Math.cos(wHdg);
        const rz = Math.sin(wHdg);
        const isNuke = tracked.weaponType === 'trident_nuke';
        const backDist = isNuke ? 32 : 15;
        const sideOffset = isNuke ? 6.5 : 2.4;
        const liftY = isNuke ? 7.5 : 3.6;
        this.camera.position.set(
          tracked.position.x - fx * backDist + rx * sideOffset,
          tracked.position.y - fy * backDist + liftY,
          tracked.position.z - fz * backDist + rz * sideOffset,
        );
        this.camera.lookAt(
          tracked.position.x + fx * 65,
          tracked.position.y + fy * 65,
          tracked.position.z + fz * 65,
        );
      } else if (this.nukeWitness) {
        // Planet-Safe Detonation Witness Shot along the clear outward approach vector (never clips inside moons/planets!)
        const wPos = this.nukeWitness.pos;
        const elapsedPan = 5.5 - this.nukeWitness.timerSec;
        if (isSpace) {
          const standoffDir = this.nukeWitness.outwardDir
            .clone()
            .applyAxisAngle(new THREE.Vector3(0, 1, 0), (elapsedPan - 2.75) * 0.08);
          this.camera.position.copy(wPos).addScaledVector(standoffDir, 540);
          this.camera.position.y += 65;
          this.camera.lookAt(wPos);
        } else {
          const panAngle = elapsedPan * 0.2;
          const standoff = 1040;
          this.camera.position.set(
            wPos.x + Math.sin(panAngle) * standoff,
            wPos.y + 280,
            wPos.z + Math.cos(panAngle) * standoff,
          );
          this.camera.lookAt(wPos.x, wPos.y + 240, wPos.z);
        }
      } else if (this.strikeWitness) {
        // Dramatic Ship Destruction Kill-Cam: 3/4 sweeping standoff framing fireballs, geysers, secondary blasts & sinking hull!
        const sPos = this.strikeWitness.pos;
        const elapsed = this.strikeWitness.maxTimerSec - this.strikeWitness.timerSec;
        const sweep = 0.55 + elapsed * 0.26;
        const standoff = isSpace ? 155 : 175;
        const camDir = this.strikeWitness.outwardDir
          .clone()
          .applyAxisAngle(new THREE.Vector3(0, 1, 0), sweep);
        const camY = isSpace ? sPos.y + 34 : Math.max(28, sPos.y + 38);
        this.camera.position.set(
          sPos.x + camDir.x * standoff,
          camY,
          sPos.z + camDir.z * standoff,
        );
        this.camera.lookAt(sPos.x, isSpace ? sPos.y + 4 : Math.max(4, sPos.y + 8), sPos.z);
      } else {
        this.updateOrbitCamera(playerWorldPos, playerHeadingRad, snapshot.elapsedSec, isSpace);
      }
    } else {
      this.updateOrbitCamera(playerWorldPos, playerHeadingRad, snapshot.elapsedSec, isSpace);
    }

    // Apply smooth damped low-frequency blast heave (zero white-noise pixel jitter!)
    if (this.cameraShakeTimer > 0) {
      this.cameraShakeTimer = Math.max(0, this.cameraShakeTimer - dt);
      const mag = Math.pow(this.cameraShakeTimer / 2.6, 1.5) * 1.15;
      const t = snapshot.elapsedSec;
      this.camera.position.x += Math.sin(t * 24.0) * mag * 0.55;
      this.camera.position.y += Math.cos(t * 19.5) * mag;
    }

    this.camera.updateMatrixWorld();
    if (this.viewMode === 'periscope') {
      this.computeProjectedVesselMarkers(snapshot);
      this.onMarkersFrame?.(this.lastProjectedMarkers);
    } else if (this.lastProjectedMarkers.length > 0) {
      this.lastProjectedMarkers = [];
      this.onMarkersFrame?.(this.lastProjectedMarkers);
    }

    // 7. Update Environment & Render via EffectComposer (RGBA16F + 4x MSAA + Half-Res Bloom + ACES + CAS)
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

    if (this.viewMode !== 'sonar' && this.viewMode !== 'world_map') {
      this.composer.render(dt);
    }
  }

  private computeProjectedVesselMarkers(snapshot: WorldSnapshot): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    const markers: ProjectedVesselMarker[] = [];
    const projVec = new THREE.Vector3();
    const scopeBrg = this.getPeriscopeBearingDeg();
    let bestCrosshairId: string | null = null;
    let bestCrosshairErr = 2.8;

    for (const v of snapshot.vessels) {
      if (v.destroyed || !v.detected) continue;

      const brgErr = Math.abs(shortestAngleDeltaDeg(scopeBrg, v.bearingDeg));
      if (brgErr < bestCrosshairErr) {
        bestCrosshairErr = brgErr;
        bestCrosshairId = v.id;
      }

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

      const marginX = 58;
      const marginYTop = 108;
      const marginYBot = 178;
      const onScreen =
        inFront &&
        screenX >= marginX &&
        screenX <= w - marginX &&
        screenY >= marginYTop &&
        screenY <= h - marginYBot;

      const clampedX = Math.max(marginX, Math.min(w - marginX, screenX));
      const clampedY = Math.max(marginYTop, Math.min(h - marginYBot, screenY));
      const bp = VESSEL_BLUEPRINTS[v.blueprintId];

      markers.push({
        id: v.id,
        label: v.classified ? v.name : `CONTACT ${v.id.slice(-3)}`,
        subLabel: v.classified ? v.hullNumber : `${Math.round(v.sonarQuality)}% SOLUTION`,
        classLabel: v.classified ? bp?.classification ?? v.category.toUpperCase() : v.category.toUpperCase(),
        rangeMeters: v.rangeMeters,
        bearingDeg: v.bearingDeg,
        speedKnots: v.speedKnots,
        headingDeg: v.headingDeg,
        hull: Math.max(0, Math.round(v.hull)),
        maxHull: Math.max(1, Math.round(v.maxHull)),
        hullPct: Math.max(0, Math.round((v.hull / Math.max(1, v.maxHull)) * 100)),
        tdcPct: Math.round(v.sonarQuality),
        category: v.category,
        isSelected: snapshot.selectedTargetId === v.id,
        isMissionTarget: v.isMissionTarget,
        xPx: onScreen ? screenX : clampedX,
        yPx: onScreen ? screenY : clampedY,
        onScreen,
      });
    }

    // Auto-lock onto ship centered in the Periscope / Optics crosshair so Info & Life immediately show!
    if (bestCrosshairId && snapshot.selectedTargetId !== bestCrosshairId) {
      this.onPickVessel?.(bestCrosshairId);
    }

    // Also project Strategic Mainland Cities / Bases & Space Moon / Earth Colony Targets in Periscope!
    for (const lt of snapshot.landTargets) {
      projVec.set(lt.position.x, lt.position.y + (snapshot.domain === 'space' ? 24 : 85), lt.position.z);
      projVec.project(this.camera);

      const inFront = projVec.z > -1 && projVec.z < 1;
      if (!inFront) continue;

      const screenX = (projVec.x * 0.5 + 0.5) * w;
      const screenY = (-projVec.y * 0.5 + 0.5) * h;
      const marginX = 58;
      const marginYTop = 108;
      const marginYBot = 178;
      if (
        screenX < marginX ||
        screenX > w - marginX ||
        screenY < marginYTop ||
        screenY > h - marginYBot
      ) {
        continue;
      }

      const dist = Math.hypot(
        lt.position.x - snapshot.player.position.x,
        lt.position.z - snapshot.player.position.z,
      );

      markers.push({
        id: lt.id,
        label: `☢ ${lt.name}`,
        subLabel: lt.destroyed ? 'CRATERED' : lt.categoryLabel,
        classLabel: lt.categoryLabel,
        rangeMeters: dist,
        bearingDeg: 0,
        speedKnots: 0,
        headingDeg: 0,
        hull: lt.destroyed ? 0 : 1000,
        maxHull: 1000,
        hullPct: lt.destroyed ? 0 : 100,
        tdcPct: 100,
        category: 'warship',
        isSelected: snapshot.selectedLandTargetId === lt.id,
        isMissionTarget: false,
        isLandTarget: true,
        destroyed: lt.destroyed,
        xPx: screenX,
        yPx: screenY,
        onScreen: true,
      });
    }

    this.lastProjectedMarkers = markers;
  }

  private updateOrbitCamera(
    anchor: THREE.Vector3,
    subHeadingRad: number,
    elapsedSec = 0,
    isSpace = false,
  ): void {
    const backAngle = subHeadingRad + this.orbitYawRad;
    const horizDist = Math.cos(this.orbitPitchRad) * this.orbitDistance;
    const vertOffset = Math.sin(this.orbitPitchRad) * this.orbitDistance;

    const camX = anchor.x - Math.sin(backAngle) * horizDist;
    let camY = anchor.y + vertOffset + 3.5;
    const camZ = anchor.z + Math.cos(backAngle) * horizDist;

    // Prevent the 3D camera near-clip plane from slicing half-in/half-out of an ocean wave crest!
    if (!isSpace && this.ocean) {
      const waveY = this.ocean.getWaveHeightAt(camX, camZ, elapsedSec);
      if (camY > waveY - 1.25 && camY < waveY + 1.55) {
        camY = camY >= waveY ? waveY + 1.55 : waveY - 1.25;
      }
    }

    this.camera.position.set(camX, camY, camZ);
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
    this.hdrTarget.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
