import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from '@/App';
import { ALL_VESSEL_BLUEPRINTS } from '@/game/data/vessels';
import {
  buildProjectileMesh,
  buildSubmarineMesh,
  buildVesselMesh,
} from '@/game/renderer/NavalModels';

describe('Full UI & 3D Model Verification — CommandCenterPage to CombatArenaPage', () => {
  it('constructs 3D Three.js meshes for all 3 submarines, all 11 ship classes, and all weapons', () => {
    for (const subId of ['virginia', 'seawolf', 'astute'] as const) {
      const rig = buildSubmarineMesh(subId);
      expect(rig.root.children.length).toBeGreaterThan(4);
    }
    for (const bp of ALL_VESSEL_BLUEPRINTS) {
      const rig = buildVesselMesh(bp.id);
      expect(rig.root.children.length).toBeGreaterThan(1);
    }
    expect(buildProjectileMesh('mk48_torpedo').children.length).toBeGreaterThan(1);
    expect(buildProjectileMesh('ugm84_harpoon').children.length).toBeGreaterThan(1);
    expect(buildProjectileMesh('tomahawk_strike').children.length).toBeGreaterThan(1);
  });

  it('transitions cleanly from DEPLOY PATROL into Combat Arena, switches views, fires weapons, and extracts', async () => {
    render(<App />);

    expect(screen.getByText('SILENT RUNNING')).toBeTruthy();

    const deployButtons = screen.getAllByText('DEPLOY PATROL');
    expect(deployButtons.length).toBeGreaterThan(0);

    fireEvent.click(deployButtons[0]!);

    // Verify CombatArenaPage HUD mounted with Crash-Dive gauges, telegraph, time scale & modern weapons
    const fireBtn = await screen.findByText(/FIRE MK-48 ADCAP/i);
    expect(fireBtn).toBeTruthy();
    fireEvent.click(fireBtn);

    // Test Crash Dive modern controls: ALIGN BOW, FLANK telegraph, 4x Time Dilation, VLS HARPOON & CRASH DIVE
    fireEvent.click(screen.getByText('ALIGN BOW'));
    fireEvent.click(screen.getByText('FLANK'));
    fireEvent.click(screen.getByText('4x'));
    fireEvent.click(screen.getByText(/VLS HARPOON/i));
    fireEvent.click(screen.getByText('CRASH DIVE'));

    // Switch to Periscope view and toggle FLIR
    fireEvent.click(screen.getByText('PERISCOPE'));
    expect(screen.getByText(/PHOTONIC MAST/i)).toBeTruthy();
    fireEvent.click(screen.getByText('FLIR IR'));
    expect(screen.getByText('FLIR ON')).toBeTruthy();

    // Switch to Sonar Map view
    fireEvent.click(screen.getByText('SONAR MAP'));
    expect(screen.getByText(/AN\/BQQ-10 SONAR PLOT/i)).toBeTruthy();

    // Extract back to Naval Command
    fireEvent.click(screen.getByText('EXTRACT'));
    expect(screen.getByText('AFTER-ACTION REPORT')).toBeTruthy();

    fireEvent.click(screen.getByText('RETURN TO NAVAL COMMAND'));
    expect(screen.getByText('SILENT RUNNING')).toBeTruthy();

    // Test WW3 Missions Tab & Sortie Launch
    fireEvent.click(screen.getByText('WW3 MISSIONS'));
    expect(screen.getByText(/OPERATION POLAR SPEAR/i)).toBeTruthy();
    fireEvent.click(screen.getAllByText('LAUNCH WW3 SORTIE')[0]!);
    expect(await screen.findByText(/WW3 OBJECTIVE/i)).toBeTruthy();
    fireEvent.click(screen.getByText('EXTRACT'));
    fireEvent.click(screen.getByText('RETURN TO NAVAL COMMAND'));

    // Test Fleet Drydock Tab & Upgrade Purchase
    fireEvent.click(screen.getByText('FLEET DRYDOCK'));
    expect(screen.getByText('Anechoic Stealth Tiles')).toBeTruthy();
    fireEvent.click(screen.getByText('UPGRADE (700 CR)'));
    expect(screen.getByText('TIER 1/3')).toBeTruthy();

    // Test Sandbox Spawner Tab & In-Game Ship Spawner Drawer
    fireEvent.click(screen.getByText('SANDBOX SPAWNER'));
    fireEvent.click(screen.getByText('ENTER SANDBOX OCEAN RANGE'));
    const spawnDrawerBtn = await screen.findByText('+ SPAWN SHIPS');
    fireEvent.click(spawnDrawerBtn);
    expect(screen.getByText('SPAWN STRIKE GROUP')).toBeTruthy();
    fireEvent.click(screen.getByText('SPAWN STRIKE GROUP'));
  });
});
