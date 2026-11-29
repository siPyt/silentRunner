import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  formatNavalLatLon,
  resolveOceanRegion,
  snapToNavigableOcean,
  WORLD_COASTAL_PORTS,
  WORLD_LANDMASS_POLYGONS,
  WORLD_OCEAN_REGIONS,
} from '@/game/data/worldGlobeData';
import type { GlobalConvoyContact, WorldSnapshot } from '@/types/game';

export type ChartViewportId = 'atlantic_europe' | 'britain_france_zoom' | 'full_globe';

interface ChartViewportBounds {
  id: ChartViewportId;
  label: string;
  minLon: number;
  maxLon: number;
  minLat: number;
  maxLat: number;
}

const CHART_VIEWPORTS: Record<ChartViewportId, ChartViewportBounds> = {
  atlantic_europe: {
    id: 'atlantic_europe',
    label: 'ATLANTIC • BRITAIN • FRANCE',
    minLon: -78,
    maxLon: 42,
    minLat: 30,
    maxLat: 75,
  },
  britain_france_zoom: {
    id: 'britain_france_zoom',
    label: 'BRITAIN • CHANNEL • FRANCE ZOOM',
    minLon: -13.5,
    maxLon: 8.5,
    minLat: 42.8,
    maxLat: 61.2,
  },
  full_globe: {
    id: 'full_globe',
    label: 'FULL REAL-WORLD GLOBE',
    minLon: -180,
    maxLon: 180,
    minLat: -64,
    maxLat: 82,
  },
};

const SEA_WATER_LABELS: ReadonlyArray<{
  text: string;
  lat: number;
  lon: number;
  minView?: ChartViewportId;
}> = [
  { text: 'NORTH ATLANTIC OCEAN', lat: 48.5, lon: -31.5 },
  { text: 'GIUK GAP', lat: 62.2, lon: -16.5 },
  { text: 'ENGLISH CHANNEL', lat: 50.05, lon: -1.6 },
  { text: 'BAY OF BISCAY', lat: 45.4, lon: -4.9 },
  { text: 'CELTIC SEA', lat: 50.6, lon: -8.4 },
  { text: 'NORTH SEA', lat: 56.2, lon: 2.8 },
  { text: 'NORWEGIAN SEA', lat: 66.8, lon: 3.5 },
  { text: 'BARENTS SEA', lat: 72.5, lon: 36.5 },
  { text: 'MEDITERRANEAN SEA', lat: 36.2, lon: 15.5 },
  { text: 'SOUTH ATLANTIC', lat: -22.0, lon: -18.0, minView: 'full_globe' },
  { text: 'INDIAN OCEAN', lat: -10.0, lon: 68.0, minView: 'full_globe' },
  { text: 'ARABIAN SEA', lat: 19.5, lon: 63.0, minView: 'full_globe' },
  { text: 'WESTERN PACIFIC', lat: 21.0, lon: 132.0, minView: 'full_globe' },
  { text: 'PACIFIC OCEAN', lat: 12.0, lon: -145.0, minView: 'full_globe' },
];

interface WorldOceanGlobeMapProps {
  mode: 'hub' | 'live';
  /** Live Combat snapshot when mode === 'live' */
  snapshot?: WorldSnapshot;
  /** Selected coordinates in Command Center when mode === 'hub' */
  hubCoords?: { lat: number; lon: number };
  onSelectHubCoords?: (lat: number, lon: number, regionId: string) => void;
  onPlotCourse?: (lat: number, lon: number, label?: string) => void;
  onRelocateHere?: (lat: number, lon: number, label?: string) => void;
  onInterceptConvoy?: (convoyId: string) => void;
  onStepChartTransit?: (transitMinutes: number) => {
    interceptedConvoy: GlobalConvoyContact | null;
    regionChanged: boolean;
    arrivedWaypoint: boolean;
  } | null;
  onReturnTo3D?: () => void;
}

const SVG_W = 980;
const SVG_H = 500;

export const WorldOceanGlobeMap: React.FC<WorldOceanGlobeMapProps> = ({
  mode,
  snapshot,
  hubCoords,
  onSelectHubCoords,
  onPlotCourse,
  onRelocateHere,
  onInterceptConvoy,
  onStepChartTransit,
  onReturnTo3D,
}) => {
  const [viewportId, setViewportId] = useState<ChartViewportId>('atlantic_europe');
  const [cruiseMultiplier, setCruiseMultiplier] = useState<0 | 64 | 256>(0);
  const [selectedConvoyId, setSelectedConvoyId] = useState<string | null>(null);
  const [transitBanner, setTransitBanner] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const vp = CHART_VIEWPORTS[viewportId];

  const subLat = mode === 'live' ? (snapshot?.globe.lat ?? 50.18) : (hubCoords?.lat ?? 50.18);
  const subLon = mode === 'live' ? (snapshot?.globe.lon ?? -1.45) : (hubCoords?.lon ?? -1.45);
  const subHdg = mode === 'live' ? (snapshot?.player.headingDeg ?? 0) : 68;
  const caterpillarOn = mode === 'live' ? Boolean(snapshot?.player.caterpillarDrive) : true;

  const activeRegion = useMemo(() => resolveOceanRegion(subLat, subLon), [subLat, subLon]);

  // Crash Dive Real-Time Strategic Ocean Cruise Loop (64x / 256x)
  useEffect(() => {
    if (mode !== 'live' || cruiseMultiplier === 0 || !onStepChartTransit) return;

    const timer = window.setInterval(() => {
      // At 64x: ~5.5 simulated minutes per 80ms tick (~68 NM/sec at 22kts); at 256x: ~18 min/tick
      const mins = cruiseMultiplier === 256 ? 18 : 5.5;
      const res = onStepChartTransit(mins);
      if (!res) return;
      if (res.interceptedConvoy) {
        setCruiseMultiplier(0);
        setTransitBanner(
          `🔊 HYDROPHONE CONTACT! ${res.interceptedConvoy.name} intercepted — Ready for 3D Battle Stations!`,
        );
      } else if (res.arrivedWaypoint) {
        setCruiseMultiplier(0);
        setTransitBanner(`⚓ Arrived at plotted ocean station (${formatNavalLatLon(subLat, subLon)}).`);
      }
    }, 80);

    return () => window.clearInterval(timer);
  }, [mode, cruiseMultiplier, onStepChartTransit, subLat, subLon]);

  const project = (lon: number, lat: number): { x: number; y: number } => {
    const x = ((lon - vp.minLon) / (vp.maxLon - vp.minLon)) * SVG_W;
    const y = ((vp.maxLat - lat) / (vp.maxLat - vp.minLat)) * SVG_H;
    return { x, y };
  };

  const unproject = (clientX: number, clientY: number): { lat: number; lon: number } | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const u = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const v = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    const lon = vp.minLon + u * (vp.maxLon - vp.minLon);
    const lat = vp.maxLat - v * (vp.maxLat - vp.minLat);
    return { lat, lon };
  };

  const handleMapClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const raw = unproject(e.clientX, e.clientY);
    if (!raw) return;
    const safe = snapToNavigableOcean(raw.lat, raw.lon);
    const reg = resolveOceanRegion(safe.lat, safe.lon);
    if (mode === 'hub') {
      onSelectHubCoords?.(safe.lat, safe.lon, reg.id);
    } else {
      setTransitBanner(null);
      onPlotCourse?.(safe.lat, safe.lon, reg.name.split('—')[0]?.trim());
    }
  };

  const subPt = project(subLon, subLat);
  const wpLat = snapshot?.globe.waypointLat ?? null;
  const wpLon = snapshot?.globe.waypointLon ?? null;
  const wpPt = wpLat !== null && wpLon !== null ? project(wpLon, wpLat) : null;

  const visiblePorts = useMemo(
    () =>
      WORLD_COASTAL_PORTS.filter(
        (p) =>
          p.lon >= vp.minLon &&
          p.lon <= vp.maxLon &&
          p.lat >= vp.minLat &&
          p.lat <= vp.maxLat,
      ),
    [vp],
  );

  const convoys = snapshot?.globe.globalConvoys ?? [];
  const selectedConvoy = convoys.find((c) => c.id === selectedConvoyId) ?? null;

  const QuickTheaterPills: Array<{
    label: string;
    lat: number;
    lon: number;
    view: ChartViewportId;
  }> = [
    { label: '🇬🇧🇫🇷 English Channel', lat: 50.18, lon: -1.45, view: 'britain_france_zoom' },
    { label: '🇫🇷 Brest & Bay of Biscay', lat: 47.45, lon: -4.85, view: 'britain_france_zoom' },
    { label: '🇬🇧 Western Approaches', lat: 50.85, lon: -7.40, view: 'britain_france_zoom' },
    { label: '🌊 Mid-Atlantic Lanes', lat: 51.40, lon: -24.50, view: 'atlantic_europe' },
    { label: '🧊 GIUK Gap', lat: 63.30, lon: -14.70, view: 'atlantic_europe' },
    { label: '🇳🇴 North Sea / Bergen', lat: 57.40, lon: 1.40, view: 'atlantic_europe' },
    { label: '⚓ Gibraltar & Med', lat: 35.95, lon: -6.75, view: 'atlantic_europe' },
    { label: '🌏 Pacific & Hormuz', lat: 21.75, lon: 120.83, view: 'full_globe' },
  ];

  const containerStyle: React.CSSProperties =
    mode === 'live'
      ? {
          position: 'absolute',
          inset: 0,
          zIndex: 18,
          background: 'rgba(2, 9, 20, 0.96)',
          display: 'flex',
          flexDirection: 'column',
          padding: '64px 16px 82px',
          gap: 8,
          pointerEvents: 'auto',
        }
      : {
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
        };

  return (
    <div style={containerStyle}>
      {/* Top Chart Controls: Title + Lens Zoom Switcher + Crash Dive Cruise Time Compression */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 8,
        }}
      >
        <div>
          <div className="sr-mono" style={{ fontSize: 11, color: '#38bdf8', fontWeight: 700 }}>
            🌍 REAL-WORLD GLOBAL NAVAL CHART //{' '}
            {mode === 'live' ? 'CRASH DIVE OCEAN PATROL' : 'SELECT PATROL WATERS'}
          </div>
          <div className="sr-mono" style={{ fontSize: 11.5, color: '#e2e8f0' }}>
            POS: <span style={{ color: '#fde047' }}>{formatNavalLatLon(subLat, subLon)}</span> •{' '}
            {activeRegion.name} (Floor {activeRegion.waterDepthMeters}m / Layer{' '}
            {activeRegion.thermoclineDepthMeters}m)
          </div>
        </div>

        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
          {(Object.keys(CHART_VIEWPORTS) as ChartViewportId[]).map((vid) => (
            <button
              key={vid}
              type="button"
              className={`sr-tactical-btn ${viewportId === vid ? 'active' : ''}`}
              style={{ padding: '5px 9px', fontSize: 10 }}
              onClick={() => setViewportId(vid)}
            >
              {CHART_VIEWPORTS[vid].label}
            </button>
          ))}

          {mode === 'live' && onReturnTo3D && (
            <button
              type="button"
              className="sr-tactical-btn fire"
              style={{ padding: '6px 12px', fontSize: 10.5 }}
              onClick={() => {
                setCruiseMultiplier(0);
                onReturnTo3D();
              }}
            >
              ⚓ 3D BATTLE STATIONS →
            </button>
          )}
        </div>
      </div>

      {/* Quick Ocean Jump / Waypoint Presets (Atlantic, Britain, English Channel, France, GIUK, Global) */}
      <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
        {QuickTheaterPills.map((pill) => (
          <button
            key={pill.label}
            type="button"
            className="sr-tactical-btn"
            style={{ padding: '4px 8px', fontSize: 10 }}
            onClick={() => {
              setViewportId(pill.view);
              if (mode === 'hub') {
                const reg = resolveOceanRegion(pill.lat, pill.lon);
                onSelectHubCoords?.(pill.lat, pill.lon, reg.id);
              } else {
                onPlotCourse?.(pill.lat, pill.lon, pill.label.replace(/^[^\w]+/, '').trim());
              }
            }}
          >
            {pill.label}
          </button>
        ))}
      </div>

      {/* Main Interactive Vector World Ocean Chart */}
      <div
        style={{
          position: 'relative',
          flex: mode === 'live' ? 1 : undefined,
          minHeight: mode === 'live' ? 280 : 320,
          borderRadius: 10,
          overflow: 'hidden',
          border: '1px solid rgba(56, 189, 248, 0.36)',
          background: 'radial-gradient(circle at 45% 42%, #082842 0%, #041628 62%, #020b16 100%)',
          boxShadow: 'inset 0 0 42px rgba(0, 0, 0, 0.75)',
        }}
      >
        <svg
          ref={svgRef}
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          preserveAspectRatio="none"
          onClick={handleMapClick}
          style={{
            width: '100%',
            height: mode === 'live' ? '100%' : 340,
            display: 'block',
            cursor: 'crosshair',
          }}
        >
          <defs>
            <pattern id="srChartGrid" width="49" height="50" patternUnits="userSpaceOnUse">
              <path
                d="M 49 0 L 0 0 0 50"
                fill="none"
                stroke="rgba(56, 189, 248, 0.11)"
                strokeWidth="0.8"
              />
            </pattern>
          </defs>

          {/* Bathymetric Graticule */}
          <rect x="0" y="0" width={SVG_W} height={SVG_H} fill="url(#srChartGrid)" />

          {/* Continental Shelf Coastal Glow + Landmass Polygons */}
          {WORLD_LANDMASS_POLYGONS.map((poly) => {
            const ptsStr = poly.points
              .map(([lon, lat]) => {
                const p = project(lon, lat);
                return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
              })
              .join(' ');
            return (
              <g key={poly.id}>
                {/* Shallow Continental Shelf Halo */}
                <polygon
                  points={ptsStr}
                  fill="none"
                  stroke="rgba(34, 211, 238, 0.16)"
                  strokeWidth="7"
                  strokeLinejoin="round"
                />
                {/* Landmass Topography */}
                <polygon
                  points={ptsStr}
                  fill="#172a24"
                  stroke="#5ea897"
                  strokeWidth="1.25"
                  strokeLinejoin="round"
                />
              </g>
            );
          })}

          {/* Major Transatlantic, Channel & Biscay Shipping Lane Dashed Corridors */}
          {[
            [
              [-63.5, 44.6],
              [-35.0, 49.5],
              [-11.0, 50.2],
              [-1.5, 50.2],
            ],
            [
              [-8.5, 49.5],
              [-5.2, 48.2],
              [-2.5, 46.8],
            ],
            [
              [-9.8, 43.2],
              [-9.9, 37.0],
              [-5.6, 35.95],
              [15.0, 36.2],
            ],
            [
              [-3.0, 58.9],
              [-14.5, 63.3],
              [14.0, 68.5],
              [33.4, 69.5],
            ],
          ].map((lane, idx) => {
            const d = lane
              .map(([lon, lat], i) => {
                const pt = project(lon!, lat!);
                return `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
              })
              .join(' ');
            return (
              <path
                key={idx}
                d={d}
                fill="none"
                stroke="rgba(125, 211, 252, 0.22)"
                strokeWidth="1.3"
                strokeDasharray="5 5"
              />
            );
          })}

          {/* Named Ocean & Sea Basin Labels */}
          {SEA_WATER_LABELS.filter((lbl) => !lbl.minView || viewportId === lbl.minView).map(
            (lbl) => {
              if (
                lbl.lon < vp.minLon ||
                lbl.lon > vp.maxLon ||
                lbl.lat < vp.minLat ||
                lbl.lat > vp.maxLat
              ) {
                return null;
              }
              const pt = project(lbl.lon, lbl.lat);
              return (
                <text
                  key={lbl.text}
                  x={pt.x}
                  y={pt.y}
                  textAnchor="middle"
                  fill="rgba(125, 211, 252, 0.34)"
                  fontSize={viewportId === 'britain_france_zoom' ? '12' : '10'}
                  fontFamily="monospace"
                  fontWeight="bold"
                  letterSpacing="1.5"
                  style={{ pointerEvents: 'none' }}
                >
                  {lbl.text}
                </text>
              );
            },
          )}

          {/* Real-World Coastal Ports, Shipyards & Submarine Pens */}
          {visiblePorts.map((port) => {
            const pt = project(port.lon, port.lat);
            return (
              <g
                key={port.id}
                style={{ cursor: 'pointer' }}
                onClick={(e) => {
                  e.stopPropagation();
                  const sea = snapToNavigableOcean(port.lat, port.lon);
                  if (mode === 'hub') {
                    const reg = resolveOceanRegion(sea.lat, sea.lon);
                    onSelectHubCoords?.(sea.lat, sea.lon, reg.id);
                  } else {
                    onPlotCourse?.(sea.lat, sea.lon, `Approaches to ${port.shortName}`);
                  }
                }}
              >
                <rect
                  x={pt.x - 3.2}
                  y={pt.y - 3.2}
                  width="6.4"
                  height="6.4"
                  fill={port.kind === 'military_base' ? '#f97316' : '#fbbf24'}
                  stroke="#020617"
                  strokeWidth="1"
                />
                <text
                  x={pt.x + 6}
                  y={pt.y + 3}
                  fill="#fde68a"
                  fontSize={viewportId === 'full_globe' ? '8.5' : '9.5'}
                  fontFamily="monospace"
                  fontWeight="bold"
                >
                  {port.shortName}
                </text>
              </g>
            );
          })}

          {/* Live Moving Global Convoys & Naval Task Forces */}
          {convoys.map((c) => {
            if (
              c.lon < vp.minLon ||
              c.lon > vp.maxLon ||
              c.lat < vp.minLat ||
              c.lat > vp.maxLat
            ) {
              return null;
            }
            const pt = project(c.lon, c.lat);
            const isSel = c.id === selectedConvoyId;
            const color = c.faction === 'hostile' ? '#fb7185' : '#fbbf24';
            return (
              <g
                key={c.id}
                style={{ cursor: 'pointer' }}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedConvoyId(c.id);
                  if (mode === 'live') {
                    onPlotCourse?.(c.lat, c.lon, c.name);
                  } else {
                    const reg = resolveOceanRegion(c.lat, c.lon);
                    onSelectHubCoords?.(c.lat, c.lon, reg.id);
                  }
                }}
              >
                {isSel && (
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r="11"
                    fill="rgba(251, 191, 36, 0.16)"
                    stroke="#fde047"
                    strokeWidth="1.4"
                  />
                )}
                <g transform={`translate(${pt.x}, ${pt.y}) rotate(${c.headingDeg})`}>
                  <polygon points="0,-7 -5,5 5,5" fill={color} stroke="#0f172a" strokeWidth="1" />
                </g>
                {viewportId !== 'full_globe' && (
                  <text
                    x={pt.x}
                    y={pt.y - 10}
                    textAnchor="middle"
                    fill={color}
                    fontSize="8.5"
                    fontFamily="monospace"
                  >
                    {c.name.split(' ').slice(0, 2).join(' ')}
                  </text>
                )}
              </g>
            );
          })}

          {/* Plotted Navigation Course Line & Destination Waypoint */}
          {wpPt && (
            <g>
              <line
                x1={subPt.x}
                y1={subPt.y}
                x2={wpPt.x}
                y2={wpPt.y}
                stroke="#fde047"
                strokeWidth="2"
                strokeDasharray="6 4"
              />
              <circle
                cx={wpPt.x}
                cy={wpPt.y}
                r="6.5"
                fill="rgba(250, 204, 21, 0.25)"
                stroke="#fde047"
                strokeWidth="1.8"
              />
              <text
                x={wpPt.x}
                y={wpPt.y - 10}
                textAnchor="middle"
                fill="#fef08a"
                fontSize="9.5"
                fontFamily="monospace"
                fontWeight="bold"
              >
                WAYPOINT ({snapshot?.globe.distanceToWaypointNm ?? 0} NM)
              </text>
            </g>
          )}

          {/* Own Submarine Marker + Caterpillar MHD Silent Ring */}
          <g transform={`translate(${subPt.x}, ${subPt.y})`}>
            <circle
              cx="0"
              cy="0"
              r={caterpillarOn ? 15 : 11}
              fill={caterpillarOn ? 'rgba(0, 229, 255, 0.15)' : 'rgba(56, 189, 248, 0.10)'}
              stroke={caterpillarOn ? '#00e5ff' : '#38bdf8'}
              strokeWidth="1.4"
              strokeDasharray={caterpillarOn ? '3 3' : undefined}
            />
            <g transform={`rotate(${subHdg})`}>
              <line x1="0" y1="0" x2="0" y2="-20" stroke="#00e5ff" strokeWidth="2" />
              <rect x="-3.5" y="-9" width="7" height="18" rx="3.5" fill="#00e5ff" />
            </g>
            <text
              x="0"
              y="24"
              textAnchor="middle"
              fill="#67e8f9"
              fontSize="9.5"
              fontFamily="monospace"
              fontWeight="bold"
            >
              {mode === 'live' ? 'OWN SUB' : 'START POS'}
            </text>
          </g>
        </svg>

        {/* Transit Status Toast Banner */}
        {transitBanner && (
          <div
            className="sr-mono"
            style={{
              position: 'absolute',
              top: 10,
              left: '50%',
              transform: 'translateX(-50%)',
              padding: '6px 14px',
              borderRadius: 8,
              background: 'rgba(6, 24, 44, 0.94)',
              border: '1px solid #fde047',
              color: '#fef08a',
              fontSize: 11,
              fontWeight: 700,
              pointerEvents: 'none',
            }}
          >
            {transitBanner}
          </div>
        )}
      </div>

      {/* Bottom Crash Dive Transit Controls (Live Mode) OR Region Briefing Summary (Hub Mode) */}
      {mode === 'live' ? (
        <div
          className="sr-hud-panel"
          style={{
            padding: '8px 12px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          <div className="sr-mono" style={{ fontSize: 10.5, color: '#cbd5e1' }}>
            {wpLat !== null && wpLon !== null ? (
              <>
                COURSE PLOTTED → <strong style={{ color: '#fde047' }}>{snapshot?.globe.waypointLabel}</strong> (
                {snapshot?.globe.distanceToWaypointNm} NM) • Click water or any port/convoy to re-plot!
              </>
            ) : (
              <>
                CLICK ANY OCEAN WATER, PORT (PORTSMOUTH, BREST, CHERBOURG, MURMANSK), OR CONVOY TO PLOT COURSE!
              </>
            )}
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              className={`sr-tactical-btn ${cruiseMultiplier === 0 ? 'active' : ''}`}
              style={{ padding: '6px 10px', fontSize: 10.5 }}
              onClick={() => setCruiseMultiplier(0)}
            >
              ⏸ HOLD CHART
            </button>
            <button
              type="button"
              className={`sr-tactical-btn ${cruiseMultiplier === 64 ? 'active' : ''}`}
              style={{ padding: '6px 11px', fontSize: 10.5 }}
              onClick={() => setCruiseMultiplier(cruiseMultiplier === 64 ? 0 : 64)}
            >
              ▶ CRUISE 64x
            </button>
            <button
              type="button"
              className={`sr-tactical-btn ${cruiseMultiplier === 256 ? 'fire' : ''}`}
              style={{ padding: '6px 11px', fontSize: 10.5 }}
              onClick={() => setCruiseMultiplier(cruiseMultiplier === 256 ? 0 : 256)}
            >
              ⏩ OCEAN TRANSIT 256x
            </button>

            {wpLat !== null && wpLon !== null && onRelocateHere && (
              <button
                type="button"
                className="sr-tactical-btn active"
                style={{ padding: '6px 11px', fontSize: 10.5 }}
                onClick={() => {
                  setCruiseMultiplier(0);
                  onRelocateHere(wpLat, wpLon, snapshot?.globe.waypointLabel ?? undefined);
                  onReturnTo3D?.();
                }}
              >
                ⚡ ARRIVE &amp; DIVE 3D
              </button>
            )}

            {selectedConvoy && onInterceptConvoy && (
              <button
                type="button"
                className="sr-tactical-btn danger"
                style={{ padding: '6px 12px', fontSize: 10.5 }}
                onClick={() => {
                  setCruiseMultiplier(0);
                  onInterceptConvoy(selectedConvoy.id);
                  onReturnTo3D?.();
                }}
              >
                🎯 INTERCEPT {selectedConvoy.name.split(' ')[0]?.toUpperCase()}
              </button>
            )}
          </div>
        </div>
      ) : (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 8,
            fontSize: 12,
            color: '#cbd5e1',
          }}
        >
          <span>
            <strong>{activeRegion.name}:</strong> {activeRegion.description}
          </span>
          <span className="sr-mono" style={{ fontSize: 10.5, color: '#67e8f9' }}>
            {WORLD_OCEAN_REGIONS.length} GLOBAL SEAS • {WORLD_COASTAL_PORTS.length} REAL PORTS
          </span>
        </div>
      )}
    </div>
  );
};
