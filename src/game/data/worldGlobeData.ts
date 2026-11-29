import type {
  GlobalConvoyContact,
  LandTargetKind,
  StrategicLandTargetDefinition,
  TheaterSector,
  TimeOfDay,
} from '@/types/game';

export interface WorldLandmassPolygon {
  readonly id: string;
  readonly name: string;
  /** [lon, lat] vertices in geographic degrees (-180..180, -90..90) */
  readonly points: ReadonlyArray<readonly [number, number]>;
}

export interface WorldCoastalPort {
  readonly id: string;
  readonly name: string;
  readonly shortName: string;
  readonly country: string;
  readonly categoryLabel: string;
  readonly kind: LandTargetKind;
  readonly lat: number;
  readonly lon: number;
  readonly bountyCredits: number;
  readonly strategicTonnage: number;
}

export interface WorldOceanRegion {
  readonly id: string;
  readonly name: string;
  readonly subtitle: string;
  readonly minLat: number;
  readonly maxLat: number;
  readonly minLon: number;
  readonly maxLon: number;
  readonly defaultSpawnLat: number;
  readonly defaultSpawnLon: number;
  readonly waterDepthMeters: number;
  readonly thermoclineDepthMeters: number;
  readonly defaultTimeOfDay: TimeOfDay;
  readonly shippingDensity: 'moderate' | 'heavy' | 'warzone';
  readonly description: string;
}

/**
 * High-recognition vector landmass polygons for the Real-World Naval Chart,
 * with crisp detail along North America, Greenland, Iceland, Great Britain, Ireland,
 * the English Channel, France (Normandy, Brittany/Brest, Bay of Biscay), Iberia,
 * Norway/Murmansk, the Mediterranean, Africa, Middle East, and Pacific Rim.
 */
export const WORLD_LANDMASS_POLYGONS: readonly WorldLandmassPolygon[] = [
  {
    id: 'great_britain',
    name: 'Great Britain',
    points: [
      [-5.72, 50.07], // Land's End, Cornwall
      [-4.15, 50.35], // Plymouth
      [-2.45, 50.58], // Portland Bill
      [-1.08, 50.78], // Portsmouth / Solent
      [0.28, 50.76], // Beachy Head
      [1.38, 51.13], // Dover Cliffs
      [1.44, 51.38], // Margate
      [0.85, 51.75], // Thames Estuary
      [1.76, 52.48], // Lowestoft / East Anglia
      [0.12, 53.55], // Humber
      [-0.18, 54.12], // Flamborough
      [-1.42, 55.02], // Tyne
      [-2.85, 56.05], // Firth of Forth
      [-1.78, 57.48], // Peterhead / Aberdeen
      [-3.85, 57.65], // Moray Firth
      [-3.08, 58.64], // John o' Groats (Pentland Firth)
      [-5.05, 58.62], // Cape Wrath
      [-5.85, 57.35], // Skye / NW Highlands
      [-5.62, 55.32], // Mull of Kintyre / Clyde
      [-4.85, 54.65], // Galloway
      [-3.22, 54.12], // Morecambe
      [-3.05, 53.42], // Liverpool
      [-4.68, 53.30], // Anglesey, Wales
      [-5.26, 51.88], // St David's Head, Pembrokeshire
      [-3.15, 51.45], // Bristol Channel
      [-5.05, 50.52], // North Cornwall
    ],
  },
  {
    id: 'ireland',
    name: 'Ireland',
    points: [
      [-9.85, 51.45], // Mizen Head / Cork
      [-6.38, 52.22], // Wexford
      [-6.05, 53.35], // Dublin
      [-5.45, 54.45], // Belfast / Strangford
      [-7.35, 55.38], // Malin Head
      [-8.85, 54.65], // Donegal
      [-10.12, 53.95], // Achill
      [-9.95, 52.65], // Shannon
      [-10.35, 51.95], // Kerry
    ],
  },
  {
    id: 'western_europe_france_iberia',
    name: 'France, Iberia & Continental Europe',
    points: [
      [-9.30, 43.05], // Cape Finisterre, NW Spain
      [-9.48, 38.72], // Lisbon, Portugal
      [-8.98, 37.02], // Cape St. Vincent
      [-5.60, 36.02], // Strait of Gibraltar (Tarifa)
      [-2.15, 36.78], // Almeria
      [-0.32, 39.48], // Valencia
      [2.18, 41.38], // Barcelona
      [3.18, 42.45], // Pyrenees Med
      [5.92, 43.12], // Toulon, Southern France
      [7.42, 43.75], // Nice / Monaco
      [9.15, 44.35], // Genoa
      [12.45, 41.80], // Rome Coast
      [15.65, 38.15], // Calabria (Toe of Italy)
      [18.18, 40.15], // Heel of Italy
      [13.75, 45.65], // Trieste / Adriatic
      [19.85, 40.45], // Albania
      [23.75, 37.95], // Athens / Greece
      [26.25, 40.15], // Dardanelles
      [29.02, 41.05], // Bosphorus
      [41.50, 41.65], // Black Sea East
      [36.50, 45.25], // Crimea / Azov
      [30.75, 46.45], // Odessa
      [28.65, 44.18], // Constanta
      [27.50, 54.65], // Inland Eastern Europe tie
      [20.45, 54.72], // Kaliningrad / Baltic
      [18.65, 54.38], // Gdansk
      [14.15, 53.92], // Pomerania
      [10.22, 54.42], // Kiel
      [8.62, 55.45], // Jutland West
      [10.58, 57.72], // Skagen, Denmark
      [8.55, 53.55], // Bremerhaven / Heligoland Bight
      [4.12, 51.98], // Rotterdam, Netherlands
      [3.22, 51.34], // Zeebrugge, Belgium
      [1.85, 50.96], // Calais, Northern France
      [1.58, 50.72], // Boulogne
      [0.11, 49.49], // Le Havre / Seine Bay
      [-1.25, 49.68], // Barfleur, Normandy
      [-1.62, 49.65], // Cherbourg Peninsula
      [-1.88, 49.71], // Cap de la Hague
      [-1.55, 48.65], // Saint-Malo
      [-3.98, 48.72], // Roscoff, North Brittany
      [-4.78, 48.42], // Ushant / Brest Approaches, France
      [-4.49, 48.38], // Brest Roadstead
      [-4.72, 48.04], // Pointe du Raz
      [-3.38, 47.74], // Lorient U-Boat/Sub Pens
      [-2.21, 47.27], // Saint-Nazaire, Loire Estuary
      [-1.22, 46.16], // La Rochelle / La Pallice, Bay of Biscay
      [-1.18, 44.65], // Arcachon / Bordeaux
      [-1.55, 43.48], // Biarritz / Basque Coast
      [-3.82, 43.47], // Santander, North Spain
      [-8.40, 43.37], // Ferrol / La Coruna
    ],
  },
  {
    id: 'scandinavia_kola',
    name: 'Norway, Scandinavia & Kola Peninsula',
    points: [
      [5.32, 60.39], // Bergen, Norway
      [6.15, 62.47], // Alesund
      [10.39, 63.43], // Trondheim
      [14.40, 67.28], // Bodo / Lofoten
      [17.42, 68.44], // Narvik
      [18.95, 69.65], // Tromso
      [25.78, 71.17], // North Cape (Nordkapp)
      [31.10, 69.75], // Pechenga
      [33.42, 69.07], // Severomorsk / Murmansk Fjord
      [41.25, 67.65], // Kola East / Lumbovka
      [39.85, 64.55], // Severodvinsk / White Sea
      [30.30, 59.95], // St Petersburg
      [24.94, 60.17], // Helsinki
      [21.60, 63.10], // Gulf of Bothnia
      [18.07, 59.33], // Stockholm
      [16.35, 56.65], // Kalmar
      [12.98, 55.60], // Malmo
      [11.97, 57.71], // Gothenburg
      [10.75, 59.91], // Oslo Fjord
      [7.99, 58.15], // Kristiansand
      [5.73, 58.97], // Stavanger
    ],
  },
  {
    id: 'iceland',
    name: 'Iceland',
    points: [
      [-22.65, 63.98], // Keflavik / Reykjanes
      [-24.52, 65.50], // Westfjords
      [-21.80, 66.45], // Hornstrandir
      [-16.10, 66.52], // Melrakkasletta
      [-13.55, 65.05], // Eastfjords
      [-15.20, 64.25], // Hofn
      [-19.05, 63.42], // Vik South Coast
    ],
  },
  {
    id: 'greenland',
    name: 'Greenland',
    points: [
      [-43.90, 59.80], // Cape Farewell
      [-51.70, 64.18], // Nuuk
      [-55.80, 68.70], // Disko Bay
      [-69.20, 76.50], // Thule
      [-61.00, 81.80], // North Greenland
      [-22.00, 81.50], // Northeast Greenland
      [-18.50, 74.50], // Daneborg
      [-22.00, 70.40], // Scoresby Sund
      [-37.60, 65.60], // Tasiilaq (Denmark Strait)
    ],
  },
  {
    id: 'novaya_zemlya',
    name: 'Novaya Zemlya',
    points: [
      [51.8, 70.6],
      [57.8, 70.7],
      [68.5, 76.9],
      [63.5, 76.8],
      [53.5, 73.2],
    ],
  },
  {
    id: 'svalbard',
    name: 'Svalbard',
    points: [
      [11.0, 77.0],
      [16.5, 76.6],
      [25.5, 79.8],
      [18.0, 80.4],
      [11.5, 79.6],
    ],
  },
  {
    id: 'med_islands',
    name: 'Sicily & Sardinia',
    points: [
      [12.45, 37.80],
      [15.60, 38.25],
      [15.15, 36.68],
      [13.55, 37.25],
    ],
  },
  {
    id: 'north_america',
    name: 'North America',
    points: [
      [-166.0, 68.5], // NW Alaska
      [-141.0, 69.6], // Beaufort
      [-95.0, 72.0], // Canadian Arctic
      [-64.5, 66.0], // Baffin
      [-55.6, 52.0], // Labrador
      [-52.7, 47.5], // St. John's Newfoundland
      [-59.9, 46.1], // Cape Breton
      [-63.6, 44.6], // Halifax, Nova Scotia
      [-66.1, 43.8], // Yarmouth
      [-70.2, 42.0], // Cape Cod
      [-74.0, 40.6], // New York
      [-75.9, 36.9], // Norfolk / Chesapeake Bay
      [-75.5, 35.2], // Cape Hatteras
      [-79.9, 32.8], // Charleston
      [-80.1, 25.8], // Miami, Florida
      [-81.8, 24.6], // Key West
      [-82.6, 27.9], // Tampa
      [-89.2, 29.1], // Mississippi Delta
      [-97.1, 26.0], // Brownsville
      [-96.1, 19.2], // Veracruz
      [-89.6, 21.3], // Yucatan
      [-83.5, 15.0], // Nicaragua
      [-79.5, 9.0], // Panama
      [-87.8, 13.3], // Pacific Central America
      [-105.2, 20.6], // Puerto Vallarta
      [-109.9, 22.9], // Baja Tip
      [-117.2, 32.7], // San Diego
      [-122.5, 37.8], // San Francisco
      [-124.7, 48.4], // Cape Flattery / Puget Sound
      [-135.3, 57.0], // Sitka
      [-151.5, 59.6], // Gulf of Alaska
      [-165.0, 54.5], // Aleutian Chain Head
    ],
  },
  {
    id: 'south_america',
    name: 'South America',
    points: [
      [-77.5, 8.5], // Colombia
      [-66.9, 10.6], // Venezuela
      [-50.0, 1.5], // Amazon Mouth
      [-34.8, -7.1], // Natal, Brazil
      [-38.5, -13.0], // Salvador
      [-43.2, -22.9], // Rio de Janeiro
      [-53.5, -33.7], // Uruguay
      [-58.4, -34.6], // Buenos Aires
      [-65.0, -43.3], // Patagonia
      [-67.3, -55.9], // Cape Horn
      [-73.5, -42.0], // Southern Chile
      [-71.6, -33.0], // Valparaiso
      [-77.1, -12.0], // Lima, Peru
      [-81.3, -4.7], // Talara
      [-79.9, -2.2], // Guayaquil
    ],
  },
  {
    id: 'africa',
    name: 'Africa',
    points: [
      [-5.82, 35.78], // Tangier (South Pillar of Gibraltar)
      [-7.62, 33.60], // Casablanca
      [-17.05, 20.90], // Nouadhibou
      [-17.45, 14.70], // Dakar
      [-13.25, 8.48], // Sierra Leone
      [-4.02, 5.30], // Abidjan
      [3.40, 6.45], // Lagos
      [9.45, 0.40], // Gabon
      [13.23, -8.83], // Luanda
      [14.50, -22.95], // Walvis Bay
      [18.42, -33.92], // Cape Town / Good Hope
      [25.60, -33.96], // Port Elizabeth
      [31.02, -29.85], // Durban
      [40.70, -15.03], // Mozambique
      [39.66, -4.04], // Mombasa
      [51.28, 11.83], // Cape Guardafui (Horn of Africa)
      [43.15, 11.58], // Djibouti / Bab el-Mandeb
      [37.20, 21.50], // Red Sea West
      [32.55, 29.97], // Suez
      [29.92, 31.20], // Alexandria
      [20.07, 32.12], // Benghazi
      [13.19, 32.89], // Tripoli
      [10.18, 36.80], // Tunis
      [3.06, 36.75], // Algiers
      [-0.63, 35.70], // Oran
    ],
  },
  {
    id: 'middle_east_asia',
    name: 'Middle East, India & Mainland Asia',
    points: [
      [34.45, 31.50], // Levant South
      [35.78, 35.52], // Latakia, Syria
      [36.15, 36.60], // Iskenderun
      [27.14, 38.42], // Izmir, Turkey
      [41.60, 41.60], // Caucasus tie
      [50.00, 40.40], // Caspian region
      [48.50, 29.95], // Persian Gulf Head
      [50.85, 26.20], // Bahrain / Qatar
      [56.25, 26.20], // Musandam (South Hormuz)
      [59.80, 22.55], // Ras al Hadd, Oman
      [45.02, 12.80], // Aden
      [39.15, 21.50], // Jeddah (Red Sea East)
      [56.26, 27.18], // Bandar Abbas (North Hormuz)
      [62.30, 25.12], // Gwadar
      [67.01, 24.86], // Karachi
      [72.88, 19.07], // Mumbai
      [77.55, 8.08], // Cape Comorin, South India
      [80.27, 13.08], // Chennai
      [88.36, 22.57], // Bay of Bengal
      [96.15, 16.80], // Yangon
      [100.35, 5.42], // Malacca
      [103.85, 1.28], // Singapore
      [100.50, 13.75], // Gulf of Thailand
      [106.70, 10.77], // Saigon
      [108.22, 16.05], // Da Nang
      [109.55, 18.25], // Yulin / Hainan approach
      [110.40, 21.20], // Zhanjiang
      [114.17, 22.28], // Hong Kong
      [118.08, 24.48], // Xiamen (Taiwan Strait West)
      [121.50, 31.23], // Shanghai
      [120.38, 36.07], // Qingdao
      [121.62, 38.91], // Dalian
      [126.60, 37.45], // Incheon
      [129.04, 35.10], // Busan, Korea
      [131.88, 43.11], // Vladivostok
      [142.80, 50.80], // Tartary
      [158.65, 53.02], // Petropavlovsk-Kamchatsky
      [179.0, 66.0], // Chukotka
      [105.0, 77.5], // Cape Chelyuskin Arctic Siberia
      [68.0, 69.0], // Kara Sea
      [43.0, 68.0], // Kanin Peninsula
    ],
  },
  {
    id: 'japan',
    name: 'Japan',
    points: [
      [130.40, 31.25], // Kyushu South
      [132.45, 34.38], // Hiroshima
      [135.50, 33.45], // Kii
      [139.67, 35.29], // Yokosuka / Tokyo Bay
      [140.90, 38.25], // Sendai
      [141.35, 43.06], // Hokkaido
      [145.50, 43.35], // Nemuro
      [141.68, 45.42], // Wakkanai
      [139.05, 37.92], // Niigata
      [133.05, 35.47], // Sea of Japan Coast
    ],
  },
  {
    id: 'taiwan',
    name: 'Taiwan',
    points: [
      [120.85, 21.92],
      [121.85, 25.12],
      [121.00, 24.82],
      [120.18, 22.98],
    ],
  },
  {
    id: 'philippines',
    name: 'Philippines (Luzon & Mindanao)',
    points: [
      [120.28, 18.48],
      [122.40, 16.50],
      [126.20, 7.20],
      [125.15, 5.95],
      [121.90, 6.90],
      [120.95, 14.58],
    ],
  },
  {
    id: 'australia',
    name: 'Australia',
    points: [
      [114.1, -21.8],
      [130.8, -12.4],
      [142.5, -10.7],
      [153.1, -27.5],
      [151.2, -33.9],
      [144.9, -37.8],
      [138.6, -34.9],
      [115.8, -32.0],
    ],
  },
];

/**
 * Real-World Strategic Coastal Cities, Shipyards & Submarine Bases across Britain, France,
 * North Atlantic, Norway, Arctic, Mediterranean, Gulf, and Pacific.
 */
export const WORLD_COASTAL_PORTS: readonly WorldCoastalPort[] = [
  // Great Britain & English Channel
  {
    id: 'uk_portsmouth',
    name: 'Portsmouth Fleet Naval Base',
    shortName: 'Portsmouth',
    country: 'Britain',
    categoryLabel: 'BRITISH CHANNEL FLEET HQ',
    kind: 'military_base',
    lat: 50.80,
    lon: -1.11,
    bountyCredits: 3400,
    strategicTonnage: 270000,
  },
  {
    id: 'uk_plymouth',
    name: 'Plymouth Devonport Sub Yard',
    shortName: 'Plymouth',
    country: 'Britain',
    categoryLabel: 'WESTERN APPROACHES DOCKYARD',
    kind: 'military_base',
    lat: 50.37,
    lon: -4.18,
    bountyCredits: 3250,
    strategicTonnage: 255000,
  },
  {
    id: 'uk_dover',
    name: 'Dover Strait Radar Citadel',
    shortName: 'Dover',
    country: 'Britain',
    categoryLabel: 'CHANNEL CHOKEPOINT RADAR',
    kind: 'coastal_city',
    lat: 51.13,
    lon: 1.32,
    bountyCredits: 2950,
    strategicTonnage: 225000,
  },
  {
    id: 'uk_faslane',
    name: 'HMNB Clyde (Faslane Boomer Base)',
    shortName: 'Faslane',
    country: 'Britain',
    categoryLabel: 'SCOTTISH SSBN BASTION',
    kind: 'military_base',
    lat: 56.06,
    lon: -4.82,
    bountyCredits: 3850,
    strategicTonnage: 310000,
  },
  {
    id: 'uk_scapa',
    name: 'Scapa Flow Fleet Anchorage',
    shortName: 'Scapa Flow',
    country: 'Britain',
    categoryLabel: 'NORTH SEA FLEET ANCHORAGE',
    kind: 'military_base',
    lat: 58.89,
    lon: -3.05,
    bountyCredits: 3500,
    strategicTonnage: 280000,
  },

  // France (English Channel, Brittany & Bay of Biscay)
  {
    id: 'fr_cherbourg',
    name: 'Cherbourg Nuclear Sub Arsenal',
    shortName: 'Cherbourg',
    country: 'France',
    categoryLabel: 'FRENCH CHANNEL ARSENAL',
    kind: 'military_base',
    lat: 49.65,
    lon: -1.62,
    bountyCredits: 3450,
    strategicTonnage: 275000,
  },
  {
    id: 'fr_brest',
    name: 'Brest Île Longue Submarine Pens',
    shortName: 'Brest',
    country: 'France',
    categoryLabel: 'HARDENED ATLANTIC SUB PENS',
    kind: 'military_base',
    lat: 48.38,
    lon: -4.49,
    bountyCredits: 3900,
    strategicTonnage: 315000,
  },
  {
    id: 'fr_stnazaire',
    name: 'Saint-Nazaire Heavy Shipyard',
    shortName: 'St-Nazaire',
    country: 'France',
    categoryLabel: 'LOIRE CARRIER DRYDOCK',
    kind: 'coastal_city',
    lat: 47.27,
    lon: -2.21,
    bountyCredits: 3300,
    strategicTonnage: 260000,
  },
  {
    id: 'fr_larochelle',
    name: 'La Rochelle La Pallice Depot',
    shortName: 'La Rochelle',
    country: 'France',
    categoryLabel: 'BISCAY BUNKER & FUEL PORT',
    kind: 'coastal_city',
    lat: 46.16,
    lon: -1.22,
    bountyCredits: 3050,
    strategicTonnage: 235000,
  },
  {
    id: 'fr_toulon',
    name: 'Toulon Mediterranean Arsenal',
    shortName: 'Toulon',
    country: 'France',
    categoryLabel: 'MEDITERRANEAN FLEET BASE',
    kind: 'military_base',
    lat: 43.12,
    lon: 5.93,
    bountyCredits: 3500,
    strategicTonnage: 280000,
  },

  // North Atlantic, GIUK, Norway & Arctic
  {
    id: 'is_reykjavik',
    name: 'Keflavik GIUK SOSUS Station',
    shortName: 'Reykjavik',
    country: 'Iceland',
    categoryLabel: 'GIUK ASW & SOSUS ARRAY',
    kind: 'military_base',
    lat: 64.00,
    lon: -22.56,
    bountyCredits: 3350,
    strategicTonnage: 250000,
  },
  {
    id: 'no_bergen',
    name: 'Haakonsvern Fjord Sub Base',
    shortName: 'Bergen',
    country: 'Norway',
    categoryLabel: 'NORTH SEA FJORD FORTRESS',
    kind: 'military_base',
    lat: 60.34,
    lon: 5.23,
    bountyCredits: 3400,
    strategicTonnage: 265000,
  },
  {
    id: 'giuk_naval_hq',
    name: 'Severomorsk Fleet HQ',
    shortName: 'Severomorsk',
    country: 'Northern Bastion',
    categoryLabel: 'MAINLAND NAVAL CITADEL',
    kind: 'coastal_city',
    lat: 69.07,
    lon: 33.42,
    bountyCredits: 3200,
    strategicTonnage: 250000,
  },
  {
    id: 'giuk_radar_port',
    name: 'Murmansk Industrial Port',
    shortName: 'Murmansk',
    country: 'Northern Bastion',
    categoryLabel: 'MAINLAND PORT CITY',
    kind: 'coastal_city',
    lat: 68.97,
    lon: 33.08,
    bountyCredits: 2900,
    strategicTonnage: 220000,
  },
  {
    id: 'giuk_icbm_base',
    name: 'Kola Peninsula ICBM Silos',
    shortName: 'Kola Silos',
    country: 'Northern Bastion',
    categoryLabel: 'STRATEGIC MISSILE BASE',
    kind: 'military_base',
    lat: 68.45,
    lon: 35.85,
    bountyCredits: 3800,
    strategicTonnage: 300000,
  },
  {
    id: 'arc_warhead_citadel',
    name: 'Novaya Zemlya Nuclear Citadel',
    shortName: 'Novaya Zemlya',
    country: 'Arctic Circle',
    categoryLabel: 'STRATEGIC WARHEAD VAULT',
    kind: 'military_base',
    lat: 73.38,
    lon: 54.75,
    bountyCredits: 4000,
    strategicTonnage: 320000,
  },

  // North America & Gibraltar / Med / Gulf / Pacific
  {
    id: 'us_norfolk',
    name: 'Norfolk Atlantic Naval Station',
    shortName: 'Norfolk',
    country: 'North America',
    categoryLabel: 'ATLANTIC CARRIER HQ',
    kind: 'military_base',
    lat: 36.95,
    lon: -76.33,
    bountyCredits: 3800,
    strategicTonnage: 310000,
  },
  {
    id: 'ca_halifax',
    name: 'Halifax Convoy Assembly Port',
    shortName: 'Halifax',
    country: 'North America',
    categoryLabel: 'TRANSATLANTIC CONVOY HUB',
    kind: 'coastal_city',
    lat: 44.65,
    lon: -63.57,
    bountyCredits: 3100,
    strategicTonnage: 245000,
  },
  {
    id: 'gi_gibraltar',
    name: 'Gibraltar Strait Fortress',
    shortName: 'Gibraltar',
    country: 'Strait of Gibraltar',
    categoryLabel: 'MEDITERRANEAN GATEWAY BASE',
    kind: 'military_base',
    lat: 36.14,
    lon: -5.35,
    bountyCredits: 3450,
    strategicTonnage: 270000,
  },
  {
    id: 'med_tartus_hq',
    name: 'Tartus Levant Logistics Port',
    shortName: 'Tartus',
    country: 'Levant',
    categoryLabel: 'MAINLAND NAVAL PORT',
    kind: 'coastal_city',
    lat: 34.89,
    lon: 35.88,
    bountyCredits: 3000,
    strategicTonnage: 240000,
  },
  {
    id: 'med_sam_citadel',
    name: 'Latakia S-500 Air Defense Base',
    shortName: 'Latakia',
    country: 'Levant',
    categoryLabel: 'STRATEGIC SAM CITADEL',
    kind: 'military_base',
    lat: 35.52,
    lon: 35.78,
    bountyCredits: 3300,
    strategicTonnage: 255000,
  },
  {
    id: 'gulf_naval_terminal',
    name: 'Bandar Strategic Naval Port',
    shortName: 'Bandar',
    country: 'Strait of Hormuz',
    categoryLabel: 'MAINLAND REFINERY & PORT',
    kind: 'coastal_city',
    lat: 27.18,
    lon: 56.26,
    bountyCredits: 3100,
    strategicTonnage: 250000,
  },
  {
    id: 'gulf_oil_megaport',
    name: 'Jask Petrochemical Terminal',
    shortName: 'Jask',
    country: 'Gulf of Oman',
    categoryLabel: 'MAINLAND ENERGY CITY',
    kind: 'coastal_city',
    lat: 25.64,
    lon: 57.77,
    bountyCredits: 2950,
    strategicTonnage: 230000,
  },
  {
    id: 'pac_sub_pen',
    name: 'Yulin Underground Sub Base',
    shortName: 'Yulin',
    country: 'South China Sea',
    categoryLabel: 'MAINLAND SUBMARINE PEN',
    kind: 'military_base',
    lat: 18.22,
    lon: 109.55,
    bountyCredits: 3600,
    strategicTonnage: 280000,
  },
  {
    id: 'pac_coastal_hub',
    name: 'Zhanjiang Fleet Shipyard',
    shortName: 'Zhanjiang',
    country: 'Western Pacific',
    categoryLabel: 'MAINLAND PORT METROPOLIS',
    kind: 'coastal_city',
    lat: 21.20,
    lon: 110.40,
    bountyCredits: 3200,
    strategicTonnage: 260000,
  },
  {
    id: 'jp_yokosuka',
    name: 'Yokosuka Pacific Fleet Base',
    shortName: 'Yokosuka',
    country: 'Pacific Rim',
    categoryLabel: 'PACIFIC CARRIER CITADEL',
    kind: 'military_base',
    lat: 35.29,
    lon: 139.67,
    bountyCredits: 3750,
    strategicTonnage: 305000,
  },
];

/**
 * Global Ocean Regions ordered from specific coastal choke points (English Channel, Bay of Biscay,
 * Western Approaches, North Sea, GIUK) to broad ocean basins.
 */
export const WORLD_OCEAN_REGIONS: readonly WorldOceanRegion[] = [
  {
    id: 'english_channel',
    name: 'English Channel — Britain & Northern France',
    subtitle: 'Portsmouth, Dover & Cherbourg Shallow Choke Point',
    minLat: 49.35,
    maxLat: 51.35,
    minLon: -4.65,
    maxLon: 2.15,
    defaultSpawnLat: 50.18,
    defaultSpawnLon: -1.45,
    waterDepthMeters: 88,
    thermoclineDepthMeters: 42,
    defaultTimeOfDay: 'dawn',
    shippingDensity: 'warzone',
    description:
      'Narrow shallow-water shipping artery separating southern Britain (Portsmouth & Dover) from northern France (Cherbourg & Calais), packed with tankers and ASW patrols.',
  },
  {
    id: 'bay_of_biscay',
    name: 'Bay of Biscay — French Atlantic Coast',
    subtitle: 'Brest Submarine Pens, St-Nazaire & La Rochelle',
    minLat: 43.30,
    maxLat: 49.35,
    minLon: -9.80,
    maxLon: -1.05,
    defaultSpawnLat: 47.45,
    defaultSpawnLon: -4.85,
    waterDepthMeters: 420,
    thermoclineDepthMeters: 95,
    defaultTimeOfDay: 'sunset',
    shippingDensity: 'warzone',
    description:
      'Deep continental-shelf drop-off off western France where submarine wolfpacks and modern nuclear attack boats prowl approaches to Brest, Lorient, and Saint-Nazaire.',
  },
  {
    id: 'celtic_approaches',
    name: 'Western Approaches — Britain & Celtic Sea',
    subtitle: 'Irish Sea, Plymouth & Clyde Convoy Funnel',
    minLat: 49.35,
    maxLat: 57.50,
    minLon: -13.50,
    maxLon: -4.20,
    defaultSpawnLat: 50.85,
    defaultSpawnLon: -7.40,
    waterDepthMeters: 210,
    thermoclineDepthMeters: 68,
    defaultTimeOfDay: 'day',
    shippingDensity: 'heavy',
    description:
      'Converging transatlantic shipping lanes rounding Ireland and Cornwall toward Liverpool, Plymouth, and the Faslane SSBN bastion.',
  },
  {
    id: 'north_sea',
    name: 'North Sea — Scapa Flow to Norwegian Trench',
    subtitle: 'British East Coast & Bergen Fjord Approaches',
    minLat: 51.35,
    maxLat: 61.60,
    minLon: -3.60,
    maxLon: 9.80,
    defaultSpawnLat: 57.40,
    defaultSpawnLon: 1.40,
    waterDepthMeters: 155,
    thermoclineDepthMeters: 58,
    defaultTimeOfDay: 'storm',
    shippingDensity: 'heavy',
    description:
      'Cold North Sea swells between Scapa Flow in northern Scotland and Bergen’s deep fjord submarine pens along Norway.',
  },
  {
    id: 'giuk_gap',
    name: 'North Atlantic — GIUK Gap',
    subtitle: 'Greenland–Iceland–UK Deep Choke Point',
    minLat: 58.20,
    maxLat: 67.80,
    minLon: -34.00,
    maxLon: -3.60,
    defaultSpawnLat: 63.30,
    defaultSpawnLon: -14.70,
    waterDepthMeters: 440,
    thermoclineDepthMeters: 105,
    defaultTimeOfDay: 'day',
    shippingDensity: 'heavy',
    description:
      'High-volume transatlantic corridors intersecting deep-water submarine transit routes between Greenland, Iceland, and Scotland.',
  },
  {
    id: 'north_atlantic_convoy',
    name: 'Mid-Atlantic — Transatlantic Convoy Lanes',
    subtitle: 'Deep Abyssal Corridor Between America, Britain & France',
    minLat: 35.00,
    maxLat: 58.20,
    minLon: -52.00,
    maxLon: -13.50,
    defaultSpawnLat: 51.40,
    defaultSpawnLon: -24.50,
    waterDepthMeters: 540,
    thermoclineDepthMeters: 115,
    defaultTimeOfDay: 'day',
    shippingDensity: 'heavy',
    description:
      'Vast North Atlantic open ocean where fast merchant convoys steam east from Halifax and Norfolk toward Britain and France.',
  },
  {
    id: 'us_east_seaboard',
    name: 'Western Atlantic — Norfolk & Halifax Seaboard',
    subtitle: 'North American Continental Shelf',
    minLat: 24.00,
    maxLat: 52.00,
    minLon: -81.00,
    maxLon: -52.00,
    defaultSpawnLat: 38.40,
    defaultSpawnLon: -71.20,
    waterDepthMeters: 350,
    thermoclineDepthMeters: 88,
    defaultTimeOfDay: 'dawn',
    shippingDensity: 'heavy',
    description:
      'Busy North American Atlantic approaches off Norfolk Naval Station, New York, and Halifax convoy assembly anchorages.',
  },
  {
    id: 'gibraltar_approaches',
    name: 'Iberian Atlantic & Strait of Gibraltar',
    subtitle: 'Atlantic–Mediterranean Choke Point',
    minLat: 33.50,
    maxLat: 43.30,
    minLon: -14.00,
    maxLon: -5.10,
    defaultSpawnLat: 35.95,
    defaultSpawnLon: -6.75,
    waterDepthMeters: 360,
    thermoclineDepthMeters: 82,
    defaultTimeOfDay: 'sunset',
    shippingDensity: 'warzone',
    description:
      'Strong subsurface currents funneling Atlantic and Mediterranean naval traffic past the Rock of Gibraltar.',
  },
  {
    id: 'mediterranean',
    name: 'Mediterranean Sea — Toulon to Levant Basin',
    subtitle: 'Enclosed Strategic Naval & Tanker Basin',
    minLat: 30.50,
    maxLat: 45.20,
    minLon: -5.10,
    maxLon: 36.50,
    defaultSpawnLat: 34.37,
    defaultSpawnLon: 28.17,
    waterDepthMeters: 510,
    thermoclineDepthMeters: 90,
    defaultTimeOfDay: 'night',
    shippingDensity: 'moderate',
    description:
      'Deep nocturnal Mediterranean waters stretching from Toulon and Sicily to Tartus and the Suez approaches.',
  },
  {
    id: 'barents_arctic',
    name: 'Arctic Circle — Norwegian & Barents Sea',
    subtitle: 'Northern Fleet Strategic Stronghold',
    minLat: 67.80,
    maxLat: 84.00,
    minLon: -12.00,
    maxLon: 68.00,
    defaultSpawnLat: 71.80,
    defaultSpawnLon: 34.50,
    waterDepthMeters: 480,
    thermoclineDepthMeters: 120,
    defaultTimeOfDay: 'storm',
    shippingDensity: 'warzone',
    description:
      'Heavy Arctic swells off Murmansk, Severomorsk, and Novaya Zemlya concealing ballistic missile boomers and nuclear battlecruisers.',
  },
  {
    id: 'hormuz_gulf',
    name: 'Arabian Sea & Gulf of Oman Approaches',
    subtitle: 'Global Supertanker Energy Artery',
    minLat: -15.00,
    maxLat: 30.50,
    minLon: 36.50,
    maxLon: 102.00,
    defaultSpawnLat: 25.20,
    defaultSpawnLon: 57.50,
    waterDepthMeters: 280,
    thermoclineDepthMeters: 72,
    defaultTimeOfDay: 'sunset',
    shippingDensity: 'heavy',
    description:
      'Warm Indian Ocean and Arabian Sea lanes packed with VLCC crude supertankers, LNG carriers, and escort frigates.',
  },
  {
    id: 'taiwan_strait',
    name: 'Western Pacific — Luzon & First Island Chain',
    subtitle: 'High-Density Merchant & Carrier Corridor',
    minLat: -12.00,
    maxLat: 48.00,
    minLon: 102.00,
    maxLon: 152.00,
    defaultSpawnLat: 21.75,
    defaultSpawnLon: 120.83,
    waterDepthMeters: 390,
    thermoclineDepthMeters: 95,
    defaultTimeOfDay: 'dawn',
    shippingDensity: 'warzone',
    description:
      'Ultra-busy ULCS container and LNG corridors patrolled by guided-missile destroyers and carrier strike groups.',
  },
  {
    id: 'south_atlantic',
    name: 'South Atlantic Ocean — Cape & Mid-Ocean Ridge',
    subtitle: 'Southern Hemisphere Tanker & Raider Transit',
    minLat: -62.00,
    maxLat: 24.00,
    minLon: -68.00,
    maxLon: 22.00,
    defaultSpawnLat: -18.50,
    defaultSpawnLon: -14.00,
    waterDepthMeters: 520,
    thermoclineDepthMeters: 102,
    defaultTimeOfDay: 'day',
    shippingDensity: 'moderate',
    description:
      'Long-haul Southern Ocean supertanker routes rounding the Cape of Good Hope toward Europe and the Americas.',
  },
  {
    id: 'central_pacific',
    name: 'Pacific Ocean — Deep Blue Basin',
    subtitle: 'Transpacific Great-Circle Sea Lanes',
    minLat: -62.00,
    maxLat: 62.00,
    minLon: -180.00,
    maxLon: 180.00,
    defaultSpawnLat: 28.00,
    defaultSpawnLon: -156.00,
    waterDepthMeters: 560,
    thermoclineDepthMeters: 112,
    defaultTimeOfDay: 'day',
    shippingDensity: 'moderate',
    description:
      'Deep abyssal Pacific waters crossed by high-speed container liners and strategic submarine patrols.',
  },
];

export const SECTOR_INITIAL_COORDS: Record<string, { lat: number; lon: number }> = {
  giuk_gap: { lat: 63.30, lon: -14.70 },
  english_channel: { lat: 50.18, lon: -1.45 },
  bay_of_biscay: { lat: 47.45, lon: -4.85 },
  celtic_approaches: { lat: 50.85, lon: -7.40 },
  north_sea: { lat: 57.40, lon: 1.40 },
  north_atlantic_convoy: { lat: 51.40, lon: -24.50 },
  taiwan_strait: { lat: 21.75, lon: 120.83 },
  hormuz_gulf: { lat: 25.20, lon: 57.50 },
  barents_arctic: { lat: 71.80, lon: 34.50 },
  mediterranean: { lat: 34.37, lon: 28.17 },
};

/**
 * Formats decimal (lat, lon) into authentic naval Degrees-Minutes notation (e.g. `50°11′N  001°27′W`).
 */
export function formatNavalLatLon(lat: number, lon: number): string {
  const ns = lat >= 0 ? 'N' : 'S';
  const ew = lon >= 0 ? 'E' : 'W';
  const absLat = Math.abs(lat);
  const absLon = Math.abs(lon);
  const latDeg = Math.floor(absLat);
  const latMin = Math.min(59, Math.round((absLat - latDeg) * 60));
  const lonDeg = Math.floor(absLon);
  const lonMin = Math.min(59, Math.round((absLon - lonDeg) * 60));
  return `${String(latDeg).padStart(2, '0')}°${String(latMin).padStart(2, '0')}′${ns}  ${String(lonDeg).padStart(3, '0')}°${String(lonMin).padStart(2, '0')}′${ew}`;
}

/**
 * Great-circle distance in kilometers between two geographic coordinates.
 */
export function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
}

/**
 * Initial compass bearing (0..360 deg, 0=North, 90=East) from (lat1, lon1) to (lat2, lon2).
 */
export function geographicBearingDeg(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  let dLonDeg = lon2 - lon1;
  if (dLonDeg > 180) dLonDeg -= 360;
  if (dLonDeg < -180) dLonDeg += 360;
  const dLambda = (dLonDeg * Math.PI) / 180;
  const y = Math.sin(dLambda) * Math.cos(phi2);
  const x = Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLambda);
  return (((Math.atan2(y, x) * 180) / Math.PI) + 360) % 360;
}

/**
 * 2D Ray-casting point-in-polygon check to determine if (lat, lon) lies inside dry landmass.
 */
export function isCoordinateOnLand(lat: number, lon: number): boolean {
  for (const poly of WORLD_LANDMASS_POLYGONS) {
    const pts = poly.points;
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i]![0];
      const yi = pts[i]![1];
      const xj = pts[j]![0];
      const yj = pts[j]![1];
      const intersect =
        yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-9) + xi;
      if (intersect) inside = !inside;
    }
    if (inside) return true;
  }
  return false;
}

/**
 * Ensures any clicked map coordinate snaps cleanly to navigable sea water just offshore if the player clicked a coastline.
 */
export function snapToNavigableOcean(lat: number, lon: number): { lat: number; lon: number } {
  const clampedLat = Math.max(-68, Math.min(80, lat));
  const wrappedLon = ((((lon + 180) % 360) + 360) % 360) - 180;
  if (!isCoordinateOnLand(clampedLat, wrappedLon)) {
    return { lat: clampedLat, lon: wrappedLon };
  }

  // Spiral radial search outward (0.4° .. 8°) to find nearest offshore ocean water
  const radii = [0.45, 0.9, 1.5, 2.4, 3.6, 5.2, 7.5];
  for (const r of radii) {
    for (let a = 0; a < 16; a++) {
      const rad = (a * Math.PI * 2) / 16;
      const candLat = Math.max(-68, Math.min(80, clampedLat + Math.sin(rad) * r * 0.75));
      const candLon = ((((wrappedLon + Math.cos(rad) * r + 180) % 360) + 360) % 360) - 180;
      if (!isCoordinateOnLand(candLat, candLon)) {
        return { lat: candLat, lon: candLon };
      }
    }
  }
  return { lat: 50.18, lon: -1.45 };
}

/**
 * Resolves the active ocean region at (lat, lon).
 */
export function resolveOceanRegion(lat: number, lon: number): WorldOceanRegion {
  for (const reg of WORLD_OCEAN_REGIONS) {
    if (
      reg.id !== 'central_pacific' &&
      lat >= reg.minLat &&
      lat <= reg.maxLat &&
      lon >= reg.minLon &&
      lon <= reg.maxLon
    ) {
      return reg;
    }
  }
  return WORLD_OCEAN_REGIONS[WORLD_OCEAN_REGIONS.length - 1]!;
}

/**
 * Builds the 3 nearest real-world coastal cities / submarine bases within strike range (`<= 950 km`),
 * or returns `[]` when patrolling far out in deep mid-ocean (>950 km from any coast).
 */
export function resolveRegionalCoastalTargets(params: {
  lat: number;
  lon: number;
  maxCoastalRangeKm?: number;
}): {
  nearestCoastKm: number;
  coastalBearingDeg: number;
  targets: StrategicLandTargetDefinition[];
} {
  const { lat, lon, maxCoastalRangeKm = 950 } = params;
  const ranked = WORLD_COASTAL_PORTS.map((port) => ({
    port,
    distKm: haversineDistanceKm(lat, lon, port.lat, port.lon),
    brgDeg: geographicBearingDeg(lat, lon, port.lat, port.lon),
  })).sort((a, b) => a.distKm - b.distKm);

  const closest = ranked[0]!;
  if (closest.distKm > maxCoastalRangeKm) {
    return {
      nearestCoastKm: Math.round(closest.distKm),
      coastalBearingDeg: Math.round(closest.brgDeg),
      targets: [],
    };
  }

  const slotPositions = [
    { x: 110, y: 30, z: -3960 },
    { x: 1640, y: 34, z: -3820 },
    { x: -1580, y: 26, z: -3780 },
  ];

  const topThree = ranked.slice(0, 3);
  const targets: StrategicLandTargetDefinition[] = topThree.map((entry, idx) => ({
    id: entry.port.id,
    name: entry.port.name,
    categoryLabel: `${entry.port.categoryLabel} (${entry.port.country.toUpperCase()})`,
    kind: entry.port.kind,
    position: { ...slotPositions[idx]! },
    bountyCredits: entry.port.bountyCredits,
    strategicTonnage: entry.port.strategicTonnage,
  }));

  return {
    nearestCoastKm: Math.round(closest.distKm),
    coastalBearingDeg: Math.round(closest.brgDeg),
    targets,
  };
}

/**
 * Synthesizes a dynamic `TheaterSector` matching the submarine's exact real-world `(lat, lon)`.
 */
export function buildDynamicSectorForLatLon(lat: number, lon: number): {
  sector: TheaterSector;
  nearestCoastKm: number;
  coastalBearingDeg: number;
} {
  const reg = resolveOceanRegion(lat, lon);
  const coastal = resolveRegionalCoastalTargets({ lat, lon });
  return {
    sector: {
      id: reg.id,
      domain: 'naval',
      name: reg.name,
      subtitle: reg.subtitle,
      coordinatesLabel: formatNavalLatLon(lat, lon),
      waterDepthMeters: reg.waterDepthMeters,
      thermoclineDepthMeters: reg.thermoclineDepthMeters,
      defaultTimeOfDay: reg.defaultTimeOfDay,
      shippingDensity: reg.shippingDensity,
      description: reg.description,
      strategicTargets: coastal.targets,
    },
    nearestCoastKm: coastal.nearestCoastKm,
    coastalBearingDeg: coastal.coastalBearingDeg,
  };
}

/**
 * Spawns live Crash Dive-style global shipping convoys & naval task groups moving along
 * real North Atlantic, British, English Channel, French (Bay of Biscay), Norwegian, Med, and Pacific sea lanes.
 */
export function createInitialGlobalConvoys(): GlobalConvoyContact[] {
  return [
    {
      id: 'gconvoy-channel-tanker',
      name: 'Channel Energy Convoy EC-14',
      classification: '2x Tankers + Frigate Escort (Portsmouth ↔ Cherbourg)',
      kind: 'tanker_line',
      faction: 'neutral_shipping',
      lat: 50.12,
      lon: -2.15,
      headingDeg: 68,
      speedKnots: 15,
      vesselBlueprints: ['supertanker', 'lng_carrier', 'asw_frigate'],
      intercepted: false,
    },
    {
      id: 'gconvoy-biscay-cargo',
      name: 'Biscay Munitions Transport BX-09',
      classification: 'Contraband Freighters + DDG (Off Brest & St-Nazaire, France)',
      kind: 'convoy',
      faction: 'hostile',
      lat: 47.05,
      lon: -4.65,
      headingDeg: 154,
      speedKnots: 16,
      vesselBlueprints: ['container_ship', 'troop_transport', 'guided_destroyer'],
      intercepted: false,
    },
    {
      id: 'gconvoy-atlantic-hx',
      name: 'Transatlantic Convoy HX-84',
      classification: 'Heavy Atlantic Merchant Line (Halifax → Britain)',
      kind: 'convoy',
      faction: 'neutral_shipping',
      lat: 51.65,
      lon: -20.80,
      headingDeg: 82,
      speedKnots: 17,
      vesselBlueprints: ['container_ship', 'supertanker', 'asw_frigate'],
      intercepted: false,
    },
    {
      id: 'gconvoy-celtic-approach',
      name: 'Western Approaches Task Group',
      classification: 'Amphibious & Escort Squadron (Celtic Sea / SW Britain)',
      kind: 'task_force',
      faction: 'hostile',
      lat: 49.65,
      lon: -7.50,
      headingDeg: 262,
      speedKnots: 19,
      vesselBlueprints: ['troop_transport', 'guided_destroyer', 'asw_frigate'],
      intercepted: false,
    },
    {
      id: 'gconvoy-north-sea',
      name: 'North Sea Patrol Squadron',
      classification: 'Destroyer + LNG Line (Scapa Flow ↔ Bergen)',
      kind: 'task_force',
      faction: 'hostile',
      lat: 57.35,
      lon: 1.35,
      headingDeg: 38,
      speedKnots: 20,
      vesselBlueprints: ['lng_carrier', 'guided_destroyer', 'akula_ssn'],
      intercepted: false,
    },
    {
      id: 'gconvoy-giuk-boomer',
      name: 'GIUK Boomer Bastion Group',
      classification: 'Borei SSBN + Akula Wolfpack (Iceland–UK Gap)',
      kind: 'patrol_sub',
      faction: 'hostile',
      lat: 62.95,
      lon: -13.90,
      headingDeg: 215,
      speedKnots: 14,
      vesselBlueprints: ['borei_ssbn', 'akula_ssn', 'asw_frigate'],
      intercepted: false,
    },
    {
      id: 'gconvoy-barents-kirov',
      name: 'Northern Fleet Strike Group',
      classification: 'Kirov Battlecruiser + DDG (Off Murmansk)',
      kind: 'task_force',
      faction: 'hostile',
      lat: 70.75,
      lon: 33.80,
      headingDeg: 278,
      speedKnots: 20,
      vesselBlueprints: ['kirov_battlecruiser', 'guided_destroyer', 'akula_ssn'],
      intercepted: false,
    },
    {
      id: 'gconvoy-gibraltar',
      name: 'Gibraltar Strait Tanker Line',
      classification: 'VLCC Crude + Escort (Iberia → Mediterranean)',
      kind: 'tanker_line',
      faction: 'neutral_shipping',
      lat: 35.92,
      lon: -6.85,
      headingDeg: 92,
      speedKnots: 15,
      vesselBlueprints: ['supertanker', 'mega_yacht', 'asw_frigate'],
      intercepted: false,
    },
    {
      id: 'gconvoy-med-levant',
      name: 'Mediterranean Strike Flotilla',
      classification: 'Carrier & Escorts (South of Toulon / Crete)',
      kind: 'task_force',
      faction: 'hostile',
      lat: 36.20,
      lon: 18.40,
      headingDeg: 105,
      speedKnots: 19,
      vesselBlueprints: ['aircraft_carrier', 'guided_destroyer', 'asw_frigate'],
      intercepted: false,
    },
    {
      id: 'gconvoy-norfolk-west',
      name: 'Norfolk Fast Sealift Convoy',
      classification: 'ULCS Container + Escort (US East Coast → Europe)',
      kind: 'convoy',
      faction: 'neutral_shipping',
      lat: 39.20,
      lon: -63.50,
      headingDeg: 66,
      speedKnots: 18,
      vesselBlueprints: ['container_ship', 'lng_carrier', 'guided_destroyer'],
      intercepted: false,
    },
    {
      id: 'gconvoy-hormuz-oil',
      name: 'Arabian Supertanker Caravan',
      classification: '2x VLCC Tankers + Frigate (Gulf of Oman)',
      kind: 'tanker_line',
      faction: 'neutral_shipping',
      lat: 24.60,
      lon: 58.80,
      headingDeg: 122,
      speedKnots: 14,
      vesselBlueprints: ['supertanker', 'supertanker', 'asw_frigate'],
      intercepted: false,
    },
    {
      id: 'gconvoy-pacific-csg',
      name: 'First Island Chain Carrier Group',
      classification: 'Fleet Carrier + 2x DDG (Luzon / Taiwan Strait)',
      kind: 'task_force',
      faction: 'hostile',
      lat: 21.40,
      lon: 121.90,
      headingDeg: 42,
      speedKnots: 20,
      vesselBlueprints: ['aircraft_carrier', 'guided_destroyer', 'guided_destroyer'],
      intercepted: false,
    },
  ];
}
