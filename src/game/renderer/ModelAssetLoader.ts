import * as THREE from 'three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { SubmarineClassId, TheaterDomain, VesselBlueprintId } from '@/types/game';

export interface ModelOverrideEntry {
  url: string;
  /** Optional yaw offset in degrees if the source GLB does not face +Z Bow */
  yawOffsetDeg?: number;
  /** Optional vertical offset in meters relative to waterline / origin */
  yOffsetMeters?: number;
  /** Optional scale multiplier applied after auto-fitting to rig bounding length */
  scaleMultiplier?: number;
}

export interface ModelOverrideManifest {
  dracoDecoderPath?: string;
  submarines?: Partial<Record<SubmarineClassId, string | ModelOverrideEntry>>;
  spaceSubmarines?: Partial<Record<SubmarineClassId, string | ModelOverrideEntry>>;
  vessels?: Partial<Record<VesselBlueprintId, string | ModelOverrideEntry>>;
}

function isHeadlessTestEnv(): boolean {
  return typeof navigator !== 'undefined' && /jsdom|happy-dom/i.test(navigator.userAgent);
}

function normalizeEntry(raw: string | ModelOverrideEntry | undefined): ModelOverrideEntry | null {
  if (!raw) return null;
  return typeof raw === 'string' ? { url: raw } : raw;
}

/**
 * Optional Draco-enabled `.glb` / `.gltf` asset override pipeline.
 * Reads `/models/manifest.json` once at startup; whenever a submarine or vessel ID
 * has a registered `.glb` path, loads & caches the 3D asset, auto-normalizes its
 * bounding box to match the rig's physical dimensions (+Z Bow), enables shadows,
 * and swaps it into the live rig Group with zero 404 errors when unconfigured.
 */
class ModelAssetOverrideService {
  private manifestPromise: Promise<ModelOverrideManifest> | null = null;
  private gltfLoader: GLTFLoader | null = null;
  private templateCache = new Map<string, Promise<THREE.Group | null>>();

  private getLoader(dracoPath?: string): GLTFLoader {
    if (this.gltfLoader) return this.gltfLoader;
    const loader = new GLTFLoader();
    const draco = new DRACOLoader();
    draco.setDecoderPath(dracoPath ?? '/models/draco/');
    loader.setDRACOLoader(draco);
    this.gltfLoader = loader;
    return loader;
  }

  private fetchManifest(): Promise<ModelOverrideManifest> {
    if (this.manifestPromise) return this.manifestPromise;
    if (typeof fetch === 'undefined' || isHeadlessTestEnv()) {
      this.manifestPromise = Promise.resolve({});
      return this.manifestPromise;
    }

    this.manifestPromise = fetch('/models/manifest.json')
      .then(async (res) => {
        if (!res.ok) return {};
        return (await res.json()) as ModelOverrideManifest;
      })
      .catch(() => ({}));

    return this.manifestPromise;
  }

  private loadTemplate(url: string, dracoPath?: string): Promise<THREE.Group | null> {
    const cached = this.templateCache.get(url);
    if (cached) return cached;

    const p = new Promise<THREE.Group | null>((resolve) => {
      this.getLoader(dracoPath).load(
        url,
        (gltf) => resolve(gltf.scene),
        undefined,
        () => resolve(null),
      );
    });
    this.templateCache.set(url, p);
    return p;
  }

  async applySubmarineOverride(
    classId: SubmarineClassId,
    domain: TheaterDomain,
    root: THREE.Group,
    preserveObjects: THREE.Object3D[] = [],
  ): Promise<boolean> {
    const manifest = await this.fetchManifest();
    const raw =
      domain === 'space'
        ? manifest.spaceSubmarines?.[classId]
        : manifest.submarines?.[classId];
    const entry = normalizeEntry(raw);
    if (!entry) return false;
    return this.swapIntoGroup(root, entry, manifest.dracoDecoderPath, preserveObjects);
  }

  async applyVesselOverride(
    blueprintId: VesselBlueprintId,
    root: THREE.Group,
    preserveObjects: THREE.Object3D[] = [],
  ): Promise<boolean> {
    const manifest = await this.fetchManifest();
    const entry = normalizeEntry(manifest.vessels?.[blueprintId]);
    if (!entry) return false;
    return this.swapIntoGroup(root, entry, manifest.dracoDecoderPath, preserveObjects);
  }

  private async swapIntoGroup(
    root: THREE.Group,
    entry: ModelOverrideEntry,
    dracoPath: string | undefined,
    preserveObjects: THREE.Object3D[],
  ): Promise<boolean> {
    // Measure procedural reference dimensions before swapping
    const refBox = new THREE.Box3().setFromObject(root);
    const refSize = new THREE.Vector3();
    refBox.getSize(refSize);
    const targetLength = Math.max(12, refSize.z);

    const template = await this.loadTemplate(entry.url, dracoPath);
    if (!template) return false;

    const instance = template.clone(true);
    if (entry.yawOffsetDeg) {
      instance.rotation.y = THREE.MathUtils.degToRad(entry.yawOffsetDeg);
      instance.updateMatrixWorld(true);
    }

    const srcBox = new THREE.Box3().setFromObject(instance);
    const srcSize = new THREE.Vector3();
    const srcCenter = new THREE.Vector3();
    srcBox.getSize(srcSize);
    srcBox.getCenter(srcCenter);

    const dominantSpan = Math.max(0.001, srcSize.z, srcSize.x);
    const scale = (targetLength / dominantSpan) * (entry.scaleMultiplier ?? 1.0);
    instance.scale.multiplyScalar(scale);

    // Re-center horizontally & align vertical origin
    instance.position.set(
      -srcCenter.x * scale,
      -srcCenter.y * scale + (entry.yOffsetMeters ?? 0),
      -srcCenter.z * scale,
    );

    instance.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });

    const preserveSet = new Set<THREE.Object3D>(preserveObjects);
    for (let i = root.children.length - 1; i >= 0; i--) {
      const child = root.children[i]!;
      if (!preserveSet.has(child)) {
        root.remove(child);
      }
    }
    root.add(instance);
    return true;
  }
}

export const modelAssetLoader = new ModelAssetOverrideService();
