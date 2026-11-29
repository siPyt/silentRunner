import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { SOLAR_SYSTEM_SECTORS } from '@/game/data/solarSystem';
import { buildSubmarineMesh, type SubmarineRig } from '@/game/renderer/NavalModels';
import { OceanEnvironment } from '@/game/renderer/OceanEnvironment';
import { SpaceEnvironment } from '@/game/renderer/SpaceEnvironment';
import { buildSpaceSubmarineMesh, type SpaceSubRig } from '@/game/renderer/SpaceModels';
import type { SubmarineClassId, TheaterDomain, TimeOfDay } from '@/types/game';

interface HeroShowroom3DProps {
  domain: TheaterDomain;
  subClassId: SubmarineClassId;
  vesselName: string;
  sectorId: string;
}

const WEATHER_CYCLE: TimeOfDay[] = ['day', 'sunset', 'storm'];

export const HeroShowroom3D: React.FC<HeroShowroom3DProps> = ({
  domain,
  subClassId,
  vesselName,
  sectorId,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [cloakPreview, setCloakPreview] = useState(false);
  const [weatherIdx, setWeatherIdx] = useState(0);
  const cloakRef = useRef(false);
  const weatherRef = useRef<TimeOfDay>('day');
  const sectorRef = useRef(sectorId);

  cloakRef.current = cloakPreview;
  weatherRef.current = WEATHER_CYCLE[weatherIdx] ?? 'day';
  sectorRef.current = sectorId;

  useEffect(() => {
    setCloakPreview(false);
  }, [domain, subClassId]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        precision: 'highp',
        logarithmicDepthBuffer: true,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    const initW = Math.max(1, container.clientWidth || 860);
    const initH = Math.max(1, container.clientHeight || 280);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2.5));
    renderer.setSize(initW, initH);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = domain === 'space' ? 1.24 : 1.12;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, initW / initH, 0.5, 18000);

    let ocean: OceanEnvironment | null = null;
    let spaceEnv: SpaceEnvironment | null = null;
    let rig: SubmarineRig | SpaceSubRig;

    if (domain === 'space') {
      spaceEnv = new SpaceEnvironment(scene, renderer);
      const sec =
        SOLAR_SYSTEM_SECTORS.find((s) => s.id === sectorRef.current) ??
        SOLAR_SYSTEM_SECTORS[4] ??
        SOLAR_SYSTEM_SECTORS[0]!;
      spaceEnv.configureSector(sec);
      rig = buildSpaceSubmarineMesh(subClassId);
    } else {
      ocean = new OceanEnvironment(scene, renderer);
      ocean.setTimeOfDay(weatherRef.current);
      rig = buildSubmarineMesh(subClassId);
    }
    scene.add(rig.root);

    // Close-up 3/4 side-bow hero camera so brushed titanium bevels, rivets & ocean whitecaps fill the viewport!
    let yaw = domain === 'space' ? 0.68 : 0.62;
    let pitch = domain === 'space' ? 0.21 : 0.24;
    let dist = domain === 'space' ? 29 : 34;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let appliedWeather: TimeOfDay = weatherRef.current;
    let appliedSector = sectorRef.current;

    const dom = renderer.domElement;
    const onDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      yaw += dx * 0.008;
      pitch = THREE.MathUtils.clamp(pitch + dy * 0.006, -0.35, 0.95);
    };
    const onUp = () => {
      dragging = false;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      dist = THREE.MathUtils.clamp(dist + e.deltaY * 0.04, 15, 78);
    };

    dom.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    dom.addEventListener('wheel', onWheel, { passive: false });

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => {
        if (!renderer) return;
        const w = Math.max(1, container.clientWidth);
        const h = Math.max(1, container.clientHeight);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      });
      ro.observe(container);
    }

    let rafId = 0;
    const t0 = performance.now();
    let prevSec = 0;
    const focusAnchor = new THREE.Vector3();

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const elapsedSec = (performance.now() - t0) * 0.001;
      const dt = Math.min(0.05, Math.max(0.001, elapsedSec - prevSec));
      prevSec = elapsedSec;

      if (!dragging) {
        yaw += dt * 0.16;
      }

      if (domain === 'space' && spaceEnv && 'cloakShell' in rig) {
        if (appliedSector !== sectorRef.current) {
          appliedSector = sectorRef.current;
          const nextSec =
            SOLAR_SYSTEM_SECTORS.find((s) => s.id === appliedSector) ?? SOLAR_SYSTEM_SECTORS[0]!;
          spaceEnv.configureSector(nextSec);
        }

        rig.root.position.set(0, Math.sin(elapsedSec * 0.9) * 0.45, 0);
        rig.root.rotation.set(
          Math.sin(elapsedSec * 0.7) * 0.03,
          Math.PI,
          Math.sin(elapsedSec * 0.55) * 0.06,
        );

        const cloaked = cloakRef.current;
        const targetOp = cloaked ? 0.18 : 1.0;
        const seen = new Set<THREE.Material>();
        for (const hm of rig.hullMeshes) {
          const mat = hm.material as THREE.Material & { opacity: number; transparent: boolean };
          if (seen.has(mat)) continue;
          seen.add(mat);
          const nextOp = THREE.MathUtils.lerp(mat.opacity, targetOp, Math.min(1, dt * 6));
          const wantTrans = nextOp < 0.992;
          if (mat.transparent !== wantTrans) {
            mat.transparent = wantTrans;
            mat.needsUpdate = true;
          }
          mat.opacity = wantTrans ? nextOp : 1.0;
        }
        rig.cloakMaterial.uniforms.uTime!.value = elapsedSec;
        const curCloak = rig.cloakMaterial.uniforms.uOpacity!.value as number;
        rig.cloakMaterial.uniforms.uOpacity!.value = THREE.MathUtils.lerp(
          curCloak,
          cloaked ? 0.92 : 0.0,
          Math.min(1, dt * 6),
        );

        const plumeHex = cloaked ? 0x6366f1 : 0x38bdf8;
        for (const glow of rig.thrusterGlows) {
          glow.scale.set(1, cloaked ? 0.35 : 1.08, 1);
          const gm = glow.material;
          if ('uniforms' in gm) {
            const sm = gm as THREE.ShaderMaterial;
            sm.uniforms.uTime!.value = elapsedSec;
            (sm.uniforms.uOuterColor!.value as THREE.Color).setHex(plumeHex);
          }
        }
        rig.engineLight.color.setHex(plumeHex);
        rig.engineLight.intensity = cloaked ? 0.9 : 4.8;

        camera.position.set(
          Math.sin(yaw) * Math.cos(pitch) * dist,
          Math.sin(pitch) * dist + 1.2,
          Math.cos(yaw) * Math.cos(pitch) * dist,
        );
        camera.lookAt(0, 0.6, 1.5);
        spaceEnv.update(elapsedSec, camera, focusAnchor, 180);
      } else if (ocean) {
        if (appliedWeather !== weatherRef.current) {
          appliedWeather = weatherRef.current;
          ocean.setTimeOfDay(appliedWeather);
        }

        const waveCenter = ocean.getWaveHeightAt(0, 0, elapsedSec);
        const waveBow = ocean.getWaveHeightAt(0, -18, elapsedSec);
        rig.root.position.set(0, waveCenter - 1.35, 0);
        rig.root.rotation.set(
          -Math.atan2(waveBow - waveCenter, 18) * 0.55,
          Math.PI,
          Math.sin(elapsedSec * 0.95) * 0.04,
        );
        if (!cloakRef.current) {
          rig.propeller.rotation.z += dt * 14.0;
        }
        rig.periscopeMast.position.y = 4.6;
        if (rig.surfaceWakeMesh) {
          (rig.surfaceWakeMesh.material as THREE.MeshBasicMaterial).opacity = cloakRef.current
            ? 0.14
            : 0.48;
        }

        const camY = Math.max(waveCenter + 2.4, Math.sin(pitch) * dist + 1.5);
        camera.position.set(
          Math.sin(yaw) * Math.cos(pitch) * dist,
          camY,
          Math.cos(yaw) * Math.cos(pitch) * dist,
        );
        camera.lookAt(0, waveCenter + 0.5, -1.5);
        ocean.update(elapsedSec, camera, focusAnchor, 110, 260, scene);
      }

      renderer?.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      ro?.disconnect();
      dom.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      dom.removeEventListener('wheel', onWheel);
      ocean?.dispose();
      spaceEnv?.dispose();
      renderer?.dispose();
      if (dom.parentElement === container) {
        container.removeChild(dom);
      }
    };
  }, [domain, subClassId]);

  const weatherLabel = (WEATHER_CYCLE[weatherIdx] ?? 'day').toUpperCase();

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height: 280,
        borderRadius: 12,
        overflow: 'hidden',
        border: '1px solid rgba(56, 189, 248, 0.28)',
        background: '#020611',
        touchAction: 'none',
        cursor: 'grab',
      }}
    >
      <div ref={mountRef} style={{ width: '100%', height: '100%' }} />

      {/* Top-Left Live PBR Telemetry Label */}
      <div
        className="sr-mono"
        style={{
          position: 'absolute',
          top: 10,
          left: 12,
          padding: '5px 10px',
          borderRadius: 8,
          background: 'rgba(2, 8, 20, 0.74)',
          border: '1px solid rgba(148, 163, 184, 0.28)',
          fontSize: 11,
          color: '#e2e8f0',
          pointerEvents: 'none',
        }}
      >
        <span style={{ color: '#38bdf8', fontWeight: 700 }}>LIVE 3D PBR INSPECTOR</span> •{' '}
        {vesselName.toUpperCase()}
      </div>

      {/* Bottom Interactive Controls */}
      <div
        style={{
          position: 'absolute',
          bottom: 10,
          left: 12,
          right: 12,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 8,
          pointerEvents: 'none',
        }}
      >
        <span
          className="sr-mono"
          style={{
            fontSize: 10,
            color: '#cbd5e1',
            background: 'rgba(2, 8, 20, 0.72)',
            padding: '4px 9px',
            borderRadius: 6,
          }}
        >
          DRAG 360° TO INSPECT HULL METAL • SCROLL TO ZOOM
        </span>

        {domain === 'space' ? (
          <button
            type="button"
            className={`sr-tactical-btn ${cloakPreview ? 'fire' : 'active'}`}
            style={{ pointerEvents: 'auto', padding: '6px 12px', fontSize: 11 }}
            onClick={() => setCloakPreview((v) => !v)}
          >
            {cloakPreview ? 'PHASE-CLOAK ACTIVE' : 'TEST PHASE-CLOAK'}
          </button>
        ) : (
          <div style={{ display: 'flex', gap: 6, pointerEvents: 'auto' }}>
            <button
              type="button"
              className={`sr-tactical-btn ${cloakPreview ? 'fire' : 'active'}`}
              style={{ padding: '6px 11px', fontSize: 11 }}
              onClick={() => setCloakPreview((v) => !v)}
            >
              {cloakPreview ? '🔇 CATERPILLAR MHD ON' : 'TEST CATERPILLAR MHD'}
            </button>
            <button
              type="button"
              className="sr-tactical-btn active"
              style={{ padding: '6px 12px', fontSize: 11 }}
              onClick={() => setWeatherIdx((i) => (i + 1) % WEATHER_CYCLE.length)}
            >
              SEA STATE: {weatherLabel}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
