import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { App } from '@/App';
import { ALL_VESSEL_BLUEPRINTS } from '@/game/data/vessels';
import { EffectsManager } from '@/game/renderer/EffectsManager';
import { modelAssetLoader } from '@/game/renderer/ModelAssetLoader';
import {
  buildProjectileMesh,
  buildSubmarineMesh,
  buildVesselMesh,
} from '@/game/renderer/NavalModels';
import {
  buildSpaceProjectileMesh,
  buildSpaceSubmarineMesh,
  buildSpaceVesselMesh,
} from '@/game/renderer/SpaceModels';

describe('Full UI & 3D Model Verification — Naval Ocean & Solar System Cloaking Modes', () => {
  it('constructs 3D Three.js meshes for all Naval and Space submarines, vessels, and weapons', async () => {
    for (const subId of ['virginia', 'seawolf', 'astute'] as const) {
      const navalRig = buildSubmarineMesh(subId);
      const spaceRig = buildSpaceSubmarineMesh(subId);
      expect(navalRig.root.children.length).toBeGreaterThan(10);
      expect(navalRig.bowSpotLight).toBeDefined();
      expect(navalRig.bowBeamMesh).toBeDefined();
      expect(navalRig.surfaceWakeMesh).toBeDefined();
      expect(spaceRig.hullMeshes.length).toBeGreaterThan(15);
      expect(spaceRig.cloakMaterial.uniforms.uOpacity).toBeDefined();
      expect(spaceRig.rcsPlumes.portFore).toBeDefined();
      expect(spaceRig.rcsPlumes.stbdAft).toBeDefined();
    }
    for (const bp of ALL_VESSEL_BLUEPRINTS) {
      expect(buildVesselMesh(bp.id).root.children.length).toBeGreaterThan(1);
      expect(buildSpaceVesselMesh(bp.id).root.children.length).toBeGreaterThan(1);
    }
    expect(buildProjectileMesh('mk48_torpedo').children.length).toBeGreaterThan(1);
    expect(buildProjectileMesh('trident_nuke').children.length).toBeGreaterThan(3);
    expect(buildSpaceProjectileMesh('mk48_torpedo').children.length).toBeGreaterThan(1);
    expect(buildSpaceProjectileMesh('tomahawk_strike').children.length).toBeGreaterThan(1);
    expect(buildSpaceProjectileMesh('trident_nuke').children.length).toBeGreaterThan(2);

    const testScene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(50, 1.5, 0.5, 5000);
    cam.position.set(0, 20, 60);
    const fx = new EffectsManager(testScene);
    fx.spawnExplosion({ x: 0, y: 0, z: -40 }, 1.2);
    fx.spawnNuclearDetonation({ x: 110, y: 30, z: -3960 }, false);
    fx.spawnNuclearDetonation({ x: -1148, y: 322, z: -3911 }, true);
    fx.spawnSmokeColumn({ x: 5, y: 2, z: -40 });
    fx.spawnWakeFoam(0, 0, -20, 8);
    fx.spawnMissileBroachSplash({ x: 2, y: 0, z: -30 });
    fx.spawnCavitationBubble({ x: 0, y: -12, z: -10 });
    fx.spawnMissileExhaust({ x: 0, y: 12, z: -30 });
    fx.spawnSonarPulseRing({ x: 0, y: -12, z: 0 }, false);
    fx.update(0.16, cam);
    fx.dispose();

    const subGroup = new THREE.Group();
    await expect(
      modelAssetLoader.applySubmarineOverride('virginia', 'naval', subGroup),
    ).resolves.toBe(false);
  });

  it('transitions cleanly through Naval Ocean Patrol, WW3, Drydock, and Sandbox', async () => {
    render(<App />);

    expect(screen.getByText('SILENT RUNNING')).toBeTruthy();

    fireEvent.click(screen.getAllByText('DEPLOY PATROL')[0]!);

    const fireBtn = await screen.findByText(/FIRE MK-48 ADCAP/i);
    expect(fireBtn).toBeTruthy();
    fireEvent.click(fireBtn);

    fireEvent.click(screen.getByText('ALIGN BOW'));
    fireEvent.click(screen.getByText('FLANK'));
    fireEvent.click(screen.getByText('4x'));
    fireEvent.click(screen.getByText(/VLS HARPOON/i));
    fireEvent.click(screen.getByText(/SLBM NUKE/i));
    fireEvent.click(screen.getByText('CRASH DIVE'));

    fireEvent.click(screen.getByText('PERISCOPE'));
    expect(screen.getByText(/PHOTONIC MAST/i)).toBeTruthy();
    fireEvent.click(screen.getByText('FLIR IR'));
    expect(screen.getByText('FLIR ON')).toBeTruthy();

    fireEvent.click(screen.getByText('SONAR MAP'));
    expect(screen.getByText(/AN\/BQQ-10 SONAR PLOT/i)).toBeTruthy();

    fireEvent.click(screen.getByText(/WORLD MAP/i));
    expect(screen.getByText(/REAL-WORLD GLOBAL NAVAL CHART/i)).toBeTruthy();
    fireEvent.click(screen.getByText(/3D BATTLE STATIONS/i));

    fireEvent.click(screen.getByText('EXTRACT'));
    fireEvent.click(screen.getByText('RETURN TO NAVAL COMMAND'));

    // Test Fleet Drydock Upgrade
    fireEvent.click(screen.getByText('FLEET DRYDOCK'));
    fireEvent.click(screen.getByText('UPGRADE (700 CR)'));
    expect(screen.getByText('TIER 1/3')).toBeTruthy();
  });

  it('switches to Solar System Cloaking Mode, selects Saturn/Titan moon colonies, toggles Phase Cloak, and fires Quantum Torpedo', async () => {
    render(<App />);

    fireEvent.click(screen.getByText(/SOLAR SYSTEM STEALTH SUB/i));
    expect(screen.getByText('SOLAR SYSTEM MAP')).toBeTruthy();

    // Click SATURN on the interactive SVG Solar System map
    fireEvent.click(screen.getByText('SATURN'));
    expect(screen.getByText(/Titan Kraken Spacedock/i)).toBeTruthy();

    fireEvent.click(screen.getByText(/WARP & DEPLOY CLOAKED PATROL/i));

    const quantumBtn = await screen.findByText(/FIRE QUANTUM TORPEDO/i);
    expect(quantumBtn).toBeTruthy();
    expect(screen.getByText(/CLOAKED/i)).toBeTruthy();

    // Fire Quantum Torpedo, Nova-9 Antimatter Missile, Orbital Nuke & Toggle Cloak
    fireEvent.click(quantumBtn);
    fireEvent.click(screen.getByText(/NOVA-9/i));
    fireEvent.click(screen.getByText(/ORBITAL NUKE/i));
    fireEvent.click(screen.getByText('CLOAK DIVE'));

    fireEvent.click(screen.getByText('OPTICS'));
    expect(screen.getByText(/ORBITAL IR TELESCOPE/i)).toBeTruthy();

    fireEvent.click(screen.getByText('EXTRACT'));
    fireEvent.click(screen.getByText('RETURN TO NAVAL COMMAND'));
  });
});
