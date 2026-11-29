import * as THREE from 'three';
import type { Vec3 } from '@/types/game';

interface TransientPuff {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  age: number;
  maxAge: number;
  startScale: number;
  endScale: number;
  fadeOpacity: number;
}

interface ExpandingRing {
  mesh: THREE.Mesh;
  age: number;
  maxAge: number;
  maxScale: number;
}

/**
 * Manages 3D combat VFX: cavitation bubble trails, surface Kelvin foam wakes,
 * VLS missile water broaches, towering torpedo water plumes, shockwaves, and active sonar rings.
 */
export class EffectsManager {
  private readonly group = new THREE.Group();
  private puffs: TransientPuff[] = [];
  private rings: ExpandingRing[] = [];
  private sharedSphereGeo = new THREE.SphereGeometry(1, 10, 8);
  private sharedColumnGeo = new THREE.CylinderGeometry(0.65, 1.8, 1, 12);
  private sharedRingGeo = new THREE.RingGeometry(0.82, 1.0, 40);

  constructor(scene: THREE.Scene) {
    this.sharedRingGeo.rotateX(-Math.PI / 2);
    scene.add(this.group);
  }

  spawnCavitationBubble(pos: Vec3, scale = 0.55): void {
    if (this.puffs.length > 260) return;
    const mat = new THREE.MeshBasicMaterial({
      color: '#bae6fd',
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.sharedSphereGeo, mat);
    mesh.position.set(
      pos.x + (Math.random() - 0.5) * 0.8,
      pos.y + (Math.random() - 0.5) * 0.6,
      pos.z + (Math.random() - 0.5) * 0.8,
    );
    this.group.add(mesh);
    this.puffs.push({
      mesh,
      velocity: new THREE.Vector3(
        (Math.random() - 0.5) * 0.8,
        0.55 + Math.random() * 0.6,
        (Math.random() - 0.5) * 0.8,
      ),
      age: 0,
      maxAge: 1.35,
      startScale: scale * 0.5,
      endScale: scale * 2.1,
      fadeOpacity: 0.42,
    });
  }

  spawnWakeFoam(x: number, waveY: number, z: number, width: number): void {
    if (this.puffs.length > 260) return;
    const mat = new THREE.MeshBasicMaterial({
      color: '#f0f9ff',
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.sharedSphereGeo, mat);
    mesh.position.set(
      x + (Math.random() - 0.5) * width * 0.5,
      waveY + 0.08,
      z + (Math.random() - 0.5) * width * 0.5,
    );
    mesh.scale.set(width * 0.4, 0.14, width * 0.55);
    this.group.add(mesh);
    this.puffs.push({
      mesh,
      velocity: new THREE.Vector3(0, 0, 0),
      age: 0,
      maxAge: 2.1,
      startScale: width * 0.35,
      endScale: width * 0.95,
      fadeOpacity: 0.32,
    });
  }

  spawnMissileExhaust(pos: Vec3): void {
    if (this.puffs.length > 280) return;
    const isUnderwater = pos.y < 0;
    const mat = new THREE.MeshBasicMaterial({
      color: isUnderwater ? '#e0f2fe' : '#cbd5e1',
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.sharedSphereGeo, mat);
    mesh.position.set(pos.x, pos.y, pos.z);
    this.group.add(mesh);
    this.puffs.push({
      mesh,
      velocity: new THREE.Vector3(
        (Math.random() - 0.5) * 1.4,
        isUnderwater ? 2.2 : 0.8,
        (Math.random() - 0.5) * 1.4,
      ),
      age: 0,
      maxAge: 1.6,
      startScale: 0.65,
      endScale: 3.1,
      fadeOpacity: 0.55,
    });
  }

  spawnMissileBroachSplash(pos: Vec3): void {
    const splashMat = new THREE.MeshBasicMaterial({
      color: '#f8fafc',
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    const col = new THREE.Mesh(this.sharedColumnGeo, splashMat);
    col.position.set(pos.x, 4.5, pos.z);
    this.group.add(col);
    this.puffs.push({
      mesh: col,
      velocity: new THREE.Vector3(0, 8, 0),
      age: 0,
      maxAge: 1.3,
      startScale: 2.4,
      endScale: 7.5,
      fadeOpacity: 0.78,
    });
    this.spawnRing({ x: pos.x, y: 0.2, z: pos.z }, '#e0f2fe', 22, 1.4);
  }

  spawnExplosion(pos: Vec3, magnitude = 1.0): void {
    // 1. Fiery core blast
    for (let i = 0; i < 10; i++) {
      const fireMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? '#fb923c' : '#fde047',
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      });
      const fireball = new THREE.Mesh(this.sharedSphereGeo, fireMat);
      fireball.position.set(
        pos.x + (Math.random() - 0.5) * 6 * magnitude,
        pos.y + Math.random() * 4 * magnitude,
        pos.z + (Math.random() - 0.5) * 6 * magnitude,
      );
      this.group.add(fireball);
      this.puffs.push({
        mesh: fireball,
        velocity: new THREE.Vector3(
          (Math.random() - 0.5) * 14 * magnitude,
          (4 + Math.random() * 14) * magnitude,
          (Math.random() - 0.5) * 14 * magnitude,
        ),
        age: 0,
        maxAge: 1.45,
        startScale: 2.5 * magnitude,
        endScale: 10.5 * magnitude,
        fadeOpacity: 0.92,
      });
    }

    // 2. Towering white water plume geyser if near/at surface
    if (pos.y > -35) {
      const plumeMat = new THREE.MeshBasicMaterial({
        color: '#f0f9ff',
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      });
      const plume = new THREE.Mesh(this.sharedColumnGeo, plumeMat);
      plume.position.set(pos.x, Math.max(0, pos.y) + 8 * magnitude, pos.z);
      this.group.add(plume);
      this.puffs.push({
        mesh: plume,
        velocity: new THREE.Vector3(0, 18 * magnitude, 0),
        age: 0,
        maxAge: 2.4,
        startScale: 4.5 * magnitude,
        endScale: 22 * magnitude,
        fadeOpacity: 0.85,
      });
    }

    // 3. Expanding shockwave ring
    this.spawnRing(
      { x: pos.x, y: Math.max(-2, pos.y + 0.35), z: pos.z },
      '#7dd3fc',
      58 * magnitude,
      1.9,
    );
  }

  spawnSmokeColumn(pos: Vec3): void {
    if (this.puffs.length > 280) return;
    const smokeMat = new THREE.MeshBasicMaterial({
      color: '#1e293b',
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    const smoke = new THREE.Mesh(this.sharedSphereGeo, smokeMat);
    smoke.position.set(
      pos.x + (Math.random() - 0.5) * 4,
      pos.y + 5,
      pos.z + (Math.random() - 0.5) * 4,
    );
    this.group.add(smoke);
    this.puffs.push({
      mesh: smoke,
      velocity: new THREE.Vector3((Math.random() - 0.5) * 2.5, 6.5, (Math.random() - 0.5) * 2.5),
      age: 0,
      maxAge: 3.2,
      startScale: 2.8,
      endScale: 11.5,
      fadeOpacity: 0.55,
    });
  }

  spawnSonarPulseRing(pos: Vec3, hostile = false): void {
    this.spawnRing(pos, hostile ? '#f87171' : '#00e5ff', 680, 2.5);
  }

  private spawnRing(pos: Vec3, colorHex: string, maxScale: number, maxAge: number): void {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.68,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.sharedRingGeo, mat);
    mesh.position.set(pos.x, pos.y, pos.z);
    this.group.add(mesh);
    this.rings.push({ mesh, age: 0, maxAge, maxScale });
  }

  update(dt: number): void {
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i]!;
      p.age += dt;
      if (p.age >= p.maxAge) {
        this.group.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.puffs.splice(i, 1);
        continue;
      }
      const t = p.age / p.maxAge;
      p.mesh.position.addScaledVector(p.velocity, dt);
      const s = THREE.MathUtils.lerp(p.startScale, p.endScale, t);
      if (p.mesh.geometry === this.sharedColumnGeo) {
        p.mesh.scale.set(s * 0.35, s * 1.35, s * 0.35);
      } else {
        p.mesh.scale.setScalar(s);
      }
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = p.fadeOpacity * (1 - t);
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i]!;
      r.age += dt;
      if (r.age >= r.maxAge) {
        this.group.remove(r.mesh);
        (r.mesh.material as THREE.Material).dispose();
        this.rings.splice(i, 1);
        continue;
      }
      const t = r.age / r.maxAge;
      const scale = Math.max(1, r.maxScale * t);
      r.mesh.scale.setScalar(scale);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = 0.68 * (1 - t);
    }
  }

  dispose(): void {
    for (const p of this.puffs) {
      (p.mesh.material as THREE.Material).dispose();
    }
    for (const r of this.rings) {
      (r.mesh.material as THREE.Material).dispose();
    }
    this.sharedSphereGeo.dispose();
    this.sharedColumnGeo.dispose();
    this.sharedRingGeo.dispose();
  }
}
