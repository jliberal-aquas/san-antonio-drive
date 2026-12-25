import type { Building } from '../../site/buildings';
import { area } from '../../site/geometry';
import type { RoofColor } from '../../site/roofs';
import { variation, type Base, type Look } from './facade';
import type { Paint } from './wall';

export type Style = {
  /** Opens on a street of the town. */
  shop?: boolean;
  look: Look;
  /** Storeys above the ground floor. */
  floors: number;
  base: Base;
  baseHeight: number;
  /** Bays of the walls that look at the avenue, and of the others. */
  front: string;
  side: string;
  /** Different paint for the walls that do not look at the avenue. */
  sideWall?: Paint;
  roof: 'flat' | 'tiles' | 'sheet';
  roofPaint?: Paint;
  rise?: number;
  rooms?: number;
};

const FLAT: readonly Look['windows'][number][] = ['sliding', 'barred', 'curtain', 'dark', 'blinds'];

const tower = (
  floors: number,
  wall: Paint,
  accent: Paint,
  front: string,
  side: string,
  more: Partial<Omit<Style, 'look'>> & { look?: Partial<Look> } = {},
): Style => ({
  floors,
  base: 'plain',
  baseHeight: 3.2,
  front,
  side,
  roof: 'flat',
  rooms: 2,
  ...more,
  look: { wall, accent, windows: FLAT, floor: 2.75, ...more.look },
});

/** The tan and brown slabs of Conjunto San Antonio. */
const conjunto = (floors: number) =>
  tower(floors, ['plaster', 0xdcc9a8], ['plaster', 0x6b5748], 'wKbwKw', '_wKw_', {
    look: { parapet: ['plaster', 0xe8d9be] },
  });
/** Washed aggregate towers beside each other: Inon, Alfredo and Bosmat. */
const aggregate = (floors: number) =>
  tower(floors, ['concrete', 0xd6cfbf], ['concrete', 0x87837a], '_nsPPsk', '_L_ns', {
    look: { shade: ['plaster', 0x2c2d2d], floor: 2.8, windows: ['sliding', 'grille', 'curtain'] },
  });
/** Smooth cream tower with one column of burgundy balconies: Inon. */
const inon = tower(13, ['plaster', 0xe6d7a2], ['plaster', 0x5a3538], 'n_LL_n', 'w__w', {
  look: {
    shade: ['plaster', 0x5a3538],
    recess: ['plaster', 0x7a4448],
    parapet: ['plaster', 0x5a3538],
    windows: ['curtain', 'dark'],
  },
});
const lomaAlta = tower(15, ['brick', 0xd2a184], ['brick', 0xb98468], '_nL_nL', '_sLn_', {
  base: 'parking',
  baseHeight: 6,
  look: { shade: ['plaster', 0x4a4440], parapet: ['plaster', 0xd8c7b2] },
});
/** Its base is a car park with several levels behind peeling concrete parapets. */
const tamanaco = tower(12, ['plaster', 0xa48f73], ['plaster', 0x6c706d], '_K_K_', '_n_n', {
  base: 'parking',
  baseHeight: 6,
  look: { windows: ['sliding', 'barred', 'curtain'], band: 0x978369 },
});
const losAltosFlats = tower(7, ['plaster', 0xeceae3], ['plaster', 0xc9c6bd], 'wwLww', 'w_w');
const castores = (floors: number): Style => ({
  look: {
    wall: ['plaster', 0xe9e6dd],
    // Red painted panels between the windows, as in the 2007 photos.
    accent: ['plaster', 0xbf5548],
    windows: ['dark', 'dark', 'barred', 'curtain'],
    floor: 2.8,
    parapet: ['plaster', 0xbdbab1],
  },
  floors,
  base: 'shops',
  baseHeight: 3.6,
  front: '_wkwkw_L',
  side: '_wkw_',
  roof: 'flat',
  rooms: 1,
});
const school = (wall: number): Style => ({
  look: {
    wall: ['plaster', wall],
    accent: ['brick', 0xc48b74],
    windows: ['grille', 'louvre', 'grille'],
    floor: 3.2,
    band: 0xb8b2a2,
  },
  floors: 1,
  base: 'plain',
  baseHeight: 3.3,
  front: 'WkWk',
  side: 'W_',
  roof: 'flat',
  rooms: 0,
});

/** Behind El Picacho, by estate. Sources: docs/research/picacho.md. */
const ESTATES: Record<string, (building: Building) => Style> = {
  // Raw grey concrete, blind shafts and dark sunken balconies.
  'trebol-country': () =>
    tower(10, ['concrete', 0xdad6cc], ['concrete', 0xc2bdb3], '_LLRn', '_n_L', {
      look: {
        shade: ['plaster', 0x26282a],
        recess: ['plaster', 0x5c5a57],
        parapet: ['concrete', 0xbab5ab],
        windows: ['dark', 'curtain', 'sliding'],
        floor: 2.85,
      },
    }),
  // Red brick with long balconies, over a car park.
  'trebol-hill': () =>
    tower(8, ['brick', 0xd98a68], ['brick', 0xc57a5b], '_LLL_', '_nL_', {
      base: 'parking',
      baseHeight: 4,
      look: {
        shade: ['plaster', 0x3a2a25],
        recess: ['plaster', 0xcfc4b6],
        parapet: ['brick', 0xc57a5b],
        windows: ['dark', 'sliding', 'curtain'],
        floor: 2.8,
      },
    }),
  school: ({ name, levels, roof }) => ({
    look: {
      wall: ['brick', 0xd08a6c],
      accent: ['plaster', 0x5f86b4],
      parapet: ['concrete', 0xbab4a8],
      windows: ['louvre', 'pane', 'louvre'],
      floor: 3.2,
      band: 0xbab4a8,
    },
    floors: levels! - 1,
    base: 'plain',
    baseHeight: /salón/.test(name!) ? 5 : 3.3,
    front: 'RWkWk',
    side: 'W_',
    roof: COVERS[roof!].pitched ? 'tiles' : 'flat',
    roofPaint: COVERS[roof!].paint,
    rise: 2.2,
    rooms: 1,
  }),
};

/** Pale towers of La Morita: beige or pink walls, flat roofs. Their number of floors is mapped. */
const morita = (floors: number, wall: number) =>
  tower(floors, ['plaster', wall], ['concrete', 0xb3a698], 'wLwLw', '_nLn_', {
    look: { shade: ['plaster', 0x4c4843], windows: ['sliding', 'curtain', 'barred', 'dark'] },
  });
/** Small malls beside the road: shops below, offices behind a gallery above. */
const gallery = (wall: Paint, accent: Paint): Style => ({
  look: { wall, accent, parapet: wall, windows: ['shop', 'dark', 'blinds'], floor: 3.4 },
  floors: 1,
  base: 'shops',
  baseHeight: 3.8,
  front: 'L',
  side: '_w_',
  roof: 'flat',
  rooms: 1,
});
/** Colegio Mater Dei: brick and cream under sheets of bright red. */
const materDei = (floors: number): Style => ({
  look: {
    wall: ['brick', 0xc88468],
    accent: ['plaster', 0xe9dcbb],
    windows: ['louvre', 'pane', 'louvre'],
    floor: 3.2,
    band: 0xb9b6ae,
  },
  floors,
  base: 'plain',
  baseHeight: 3.3,
  front: 'WkWk',
  side: 'W_',
  roof: 'sheet',
  roofPaint: ['sheet', 0xd2362a],
  rise: 2,
});

/** What the photos show, by OpenStreetMap id. Sources: docs/research/facades-*.md. */
const SEEN: Record<number, Style> = {
  // Oficentro El Picacho: dark office slab with terracotta end walls.
  525928368: {
    look: {
      wall: ['plaster', 0x47484d],
      accent: ['plaster', 0x5b5a5c],
      parapet: ['plaster', 0x47474b],
      windows: ['dark', 'dark', 'blinds', 'dark'],
      floor: 3.1,
      band: 0x8d8780,
    },
    floors: 8,
    base: 'shops',
    baseHeight: 5.5,
    front: 'w',
    side: '_',
    sideWall: ['brick', 0xc78468],
    roof: 'flat',
    rooms: 1,
  },
  525910974: tamanaco,
  525910975: tamanaco,
  494109011: tower(11, ['brick', 0xf2ab96], ['plaster', 0xf0e3c0], 'wwKww', 'wnwK'),
  341475072: aggregate(14),
  341475073: aggregate(14),
  341475493: inon,
  525966950: lomaAlta,
  525966951: lomaAlta,
  525966948: tower(10, ['plaster', 0xeeebdf], ['plaster', 0x9cab70], 'wkbkw', '_kwK'),
  671183347: tower(10, ['plaster', 0xe3d9c4], ['brick', 0xc48b74], 'wLwK', 'w_w'),
  525920888: tower(12, ['plaster', 0xe6ddca], ['plaster', 0xa7836a], 'wLKLw', 'w_K'),
  525920889: castores(3),
  525876694: conjunto(16),
  525876695: conjunto(16),
  525876696: conjunto(16),
  525911001: conjunto(18),
  525911004: conjunto(18),
  525920880: conjunto(16),
  525920881: conjunto(16),
  525920882: conjunto(16),
  525920883: conjunto(16),
  525920884: conjunto(16),
  732463719: losAltosFlats,
  732463720: losAltosFlats,
  732463721: losAltosFlats,
  382677827: castores(3),
  382677864: castores(4),
  429958870: castores(4),
  // Don Silverio Zabala: salmon brick, three storeys.
  382677848: {
    ...castores(2),
    look: {
      ...castores(2).look,
      wall: ['brick', 0xd0907a],
      accent: ['concrete', 0xb4b2ac],
      parapet: ['concrete', 0xb4b2ac],
      windows: ['barred', 'dark'],
    },
    front: 'wnw',
    side: 'w_',
  },
  // Don Blas, from west to east.
  382677838: {
    look: {
      wall: ['brick', 0xd09078],
      accent: ['stone', 0xe0c9a2],
      windows: ['shop', 'dark'],
      floor: 3,
    },
    floors: 0,
    base: 'shops',
    baseHeight: 4.2,
    front: '_',
    side: '_',
    roof: 'sheet',
    roofPaint: ['tiles', 0xffffff],
    rise: 2.2,
  },
  352614334: {
    look: {
      wall: ['plaster', 0xe6cf8c],
      accent: ['plaster', 0xf1e6c4],
      windows: ['dark', 'dark', 'curtain'],
      floor: 3,
    },
    floors: 1,
    base: 'shops',
    baseHeight: 4,
    front: 'wwbw',
    side: 'w_',
    roof: 'tiles',
    rise: 2.4,
  },
  382677858: {
    look: {
      wall: ['plaster', 0xb9b5a8],
      accent: ['plaster', 0x24489a],
      windows: ['dark', 'sliding'],
      floor: 3.2,
    },
    floors: 1,
    base: 'shops',
    baseHeight: 3.9,
    front: 'Ww',
    side: 'w_',
    roof: 'sheet',
    roofPaint: ['sheet', 0x8ca0ba],
    rise: 2,
  },
  // Bank at the corner: glazed floor over brick.
  341476707: {
    look: {
      wall: ['brick', 0xd99a78],
      accent: ['plaster', 0xd8d4c9],
      parapet: ['plaster', 0xe8e6df],
      windows: ['pane'],
      floor: 3.6,
    },
    floors: 1,
    base: 'plain',
    baseHeight: 3.4,
    front: 'g',
    side: '_g',
    roof: 'flat',
    rooms: 0,
  },
  // Pavilion with a pyramid roof behind the junction.
  279561882: {
    look: { wall: ['plaster', 0xeee7d6], accent: ['brick', 0xc48b74], windows: ['dark'], floor: 3 },
    floors: 1,
    base: 'plain',
    baseHeight: 3.2,
    front: 'gk',
    side: 'gk',
    roof: 'tiles',
    roofPaint: ['tiles', 0xffd9b8],
    rise: 6,
  },
  // Sports and culture centre.
  384320733: {
    look: {
      wall: ['plaster', 0xf0efea],
      accent: ['plaster', 0x274a92],
      windows: ['dark', 'louvre'],
      floor: 3.4,
    },
    floors: 1,
    base: 'plain',
    baseHeight: 3.8,
    front: 'W_Wk',
    side: 'n_',
    roof: 'sheet',
    roofPaint: ['plaster', 0xdfe2e4],
    rise: 2.6,
  },
  469207173: {
    look: {
      wall: ['plaster', 0xf1eee6],
      accent: ['brick', 0xc48b74],
      windows: ['dark'],
      floor: 3.5,
    },
    floors: 1,
    base: 'plain',
    baseHeight: 3.5,
    front: 'nkn',
    side: 'n_',
    roof: 'tiles',
    rise: 4.5,
  },
  // Car wash: long white shed.
  819808170: {
    look: {
      wall: ['plaster', 0xe8e8e4],
      accent: ['plaster', 0x2b62a8],
      windows: ['shutter'],
      floor: 3,
    },
    floors: 0,
    base: 'parking',
    baseHeight: 4.4,
    front: '_',
    side: '_',
    roof: 'sheet',
    roofPaint: ['plaster', 0xf2f3f3],
    rise: 1.8,
  },
  // Clinic: royal blue panels under a thin concrete canopy.
  1: {
    look: {
      wall: ['plaster', 0x24357c],
      accent: ['brick', 0xd09a86],
      windows: ['louvre'],
      floor: 3,
    },
    floors: 0,
    base: 'shops',
    baseHeight: 3.3,
    front: '_',
    side: '_',
    roof: 'flat',
    roofPaint: ['concrete', 0xb5b2aa],
    rooms: 0,
  },
  // School: lime walls, blue posts and blue roofs over a stone wall.
  2: {
    look: {
      wall: ['plaster', 0xc3d36c],
      accent: ['plaster', 0x1c3f9a],
      windows: ['grille', 'barred'],
      floor: 3,
    },
    floors: 1,
    base: 'plain',
    baseHeight: 2.9,
    front: 'Wkbk',
    side: 'w_',
    roof: 'sheet',
    roofPaint: ['sheet', 0x3a6cf0],
    rise: 1.6,
  },
  // Tax office: speckled tiles with a grey line at each floor.
  3: {
    look: {
      wall: ['plaster', 0xd6d5d0],
      accent: ['plaster', 0x9a5a30],
      windows: ['grille', 'dark'],
      floor: 3,
      band: 0x86857f,
    },
    floors: 3,
    base: 'plain',
    baseHeight: 3.1,
    front: 'LWnW',
    side: 'w_',
    roof: 'flat',
    rooms: 1,
  },
  // Nursing home: only its roofs were seen, from above. The walls are a guess.
  4: {
    look: {
      wall: ['plaster', 0xece8dc],
      accent: ['brick', 0xc48b74],
      windows: ['barred'],
      floor: 3,
    },
    floors: 1,
    base: 'plain',
    baseHeight: 3,
    front: 'w_w',
    side: 'w_',
    roof: 'sheet',
    roofPaint: ['sheet', 0x7fa184],
    rise: 1.8,
  },
  // Warehouse with a dark roof.
  5: {
    look: {
      wall: ['plaster', 0x4a4b4d],
      accent: ['plaster', 0xa5482f],
      windows: ['shutter'],
      floor: 3,
    },
    floors: 0,
    base: 'shops',
    baseHeight: 6,
    front: '_',
    side: '_',
    roof: 'sheet',
    roofPaint: ['sheet', 0x55585a],
    rise: 2,
  },
  // Fruit shop: brick and clay tiles.
  6: {
    look: { wall: ['brick', 0xc98d76], accent: ['brick', 0xc98d76], windows: ['shop'], floor: 3 },
    floors: 0,
    base: 'shops',
    baseHeight: 3.4,
    front: '_',
    side: '_',
    roof: 'tiles',
    rise: 1.6,
  },
  // La Gonzalera: long and low, white tiles and blue window frames.
  276533040: gallery(['plaster', 0xe9ebe9], ['plaster', 0x2f62ad]),
  382677860: castores(2),
  // Parish of La Sagrada Familia: brick between a concrete frame, over an open ground floor.
  800803731: {
    look: {
      wall: ['brick', 0xc07a5c],
      accent: ['concrete', 0xb9b4a9],
      windows: ['louvre', 'dark'],
      floor: 3.6,
      band: 0xb9b4a9,
    },
    floors: 2,
    base: 'parking',
    baseHeight: 3.2,
    front: 'WkWk',
    side: 'kWk',
    roof: 'tiles',
    roofPaint: ['tiles', 0xe08a5a],
    rise: 3.6,
  },
  // Malls of Las Polonias: raw grey concrete.
  526897387: gallery(['concrete', 0xb7b6b1], ['plaster', 0xd4793a]),
  526897386: gallery(['plaster', 0xd9d2c0], ['concrete', 0xa9a59b]),
  526897388: gallery(['plaster', 0xcfc9bb], ['plaster', 0x7f8f9c]),
  60020: gallery(['concrete', 0xb4b1a9], ['plaster', 0xc9825a]),
  526893416: morita(11, 0xe3d6c0),
  526893417: morita(13, 0xe0cdbd),
  526893418: morita(13, 0xe6dbc6),
  526893419: morita(13, 0xdfc9bb),
  526893420: morita(13, 0xe5d8c3),
  526893425: morita(13, 0xdccdb6),
  526893426: morita(15, 0xe4d9c8),
  526893427: morita(15, 0xdecabb),
  526893428: morita(15, 0xe4d9c8),
  526893429: morita(15, 0xdecabb),
  526893430: morita(15, 0xe4d9c8),
  526893431: morita(15, 0xdecabb),
  526893434: morita(15, 0xe0d5c1),
  526893435: morita(15, 0xe0d5c1),
  526897376: materDei(2),
  526897377: materDei(1),
  820001646: school(0xece4cc),
  1034439203: school(0xe6e2c8),
};

/** Walls around the square: grey, pink, aqua, ochre and white. */
const TOWN_WALLS = [0xb9b6b0, 0xc4a39a, 0x7fb3a6, 0xd9b45c, 0xe8e4da, 0xcfc7b8, 0xa9b9c4, 0xd7a184];
const HOUSE_WALLS = [
  0xf0ece2, 0xe9dcc0, 0xe3c890, 0xdfb79b, 0xf1efe9, 0xc9d6c6, 0xe7c7b0, 0xd9d6cc,
];
const BLOCK_WALLS = [0xe2dccd, 0xcfc4ae, 0xd9c3a8, 0xc7c8c4, 0xe8e2d2];

/** What covers a roof of each colour, as seen from above. */
export const COVERS: Record<RoofColor, { pitched: boolean; paint: Paint }> = {
  clay: { pitched: true, paint: ['tiles', 0xc7a893] },
  brown: { pitched: true, paint: ['tiles', 0x94796d] },
  red: { pitched: true, paint: ['sheet', 0xb5523f] },
  green: { pitched: true, paint: ['sheet', 0x6d8a74] },
  blue: { pitched: true, paint: ['sheet', 0x3e63b4] },
  gray: { pitched: false, paint: ['concrete', 0xaeaba3] },
  white: { pitched: false, paint: ['concrete', 0xe9e7e1] },
  dark: { pitched: false, paint: ['concrete', 0x62605e] },
};

/** A building known by its roof only: its walls are plausible for its size and its use. */
function roofed({ id, use, levels }: Building, color: RoofColor): Style {
  const next = variation(id);
  const pick = <T>(list: readonly T[]) => list[Math.floor(next() * list.length)];
  const { pitched, paint } = COVERS[color];
  const cover = {
    roof: pitched ? (paint[0] === 'tiles' ? 'tiles' : 'sheet') : 'flat',
    roofPaint: paint,
  } as const;
  if (use === 'tower' || use === 'block') {
    const floors = levels ?? (use === 'tower' ? 12 : 4);
    const walls: Paint = ['plaster', pick(BLOCK_WALLS)];
    return {
      ...tower(
        floors - 1,
        walls,
        ['brick', 0xc48b74],
        pick(['wLKw', 'wwbKw', 'w_LwK']),
        pick(['w_w', '_nw']),
      ),
      ...(pitched ? { ...cover, rise: 2 } : { roofPaint: paint }),
    };
  }
  const wide = use === 'shed' || use === 'shop' || use === 'school' || use === 'church';
  return {
    look: {
      wall: ['plaster', pick(wide ? BLOCK_WALLS : HOUSE_WALLS)],
      accent: wide ? ['plaster', 0x8a867d] : ['stone', 0xffffff],
      windows: use === 'school' ? ['louvre', 'pane'] : ['grille', 'dark', 'curtain'],
      floor: wide ? 3.1 : 2.8,
    },
    floors: (levels ?? (use === 'house' || use === 'school' ? 2 : 1)) - 1,
    base: use === 'shop' || use === 'shed' ? 'shops' : 'plain',
    baseHeight: use === 'shed' ? 5 : use === 'church' ? 6 : wide ? 3.6 : use === 'hut' ? 2.4 : 2.9,
    front: pick(['wbw', 'ww', 'w_w']),
    side: pick(['w_', '_n']),
    ...cover,
    rise: 1.4 + next() * 0.7,
    rooms: 0,
  };
}

/** In the centre of the town every ground floor is a shop, as in the photos of its square. */
export function townStyle(building: Building): Style {
  const style = styleOf(building);
  if (building.use === 'hut' || style.base === 'shops') return style;
  const next = variation(building.id + 7);
  return {
    ...style,
    look: { ...style.look, wall: ['plaster', TOWN_WALLS[Math.floor(next() * TOWN_WALLS.length)]] },
    shop: true,
    base: 'shops',
    baseHeight: 3.5,
    front: next() < 0.5 ? 'wLw' : 'wbw',
  };
}

/** Style of a building: seen in photos, or a plausible one for its size when no photo was found. */
export function styleOf(building: Building): Style {
  const estate = ESTATES[building.group ?? ''];
  if (estate) return estate(building);
  const seen = SEEN[building.id];
  if (seen) return seen;
  if (building.roof) return roofed(building, building.roof);
  const next = variation(building.id);
  const pick = <T>(list: readonly T[]) => list[Math.floor(next() * list.length)];
  const size = area(building.outline);
  if ((building.levels ?? 0) >= 6) {
    return tower(
      building.levels! - 1,
      ['plaster', pick(BLOCK_WALLS)],
      ['brick', 0xc48b74],
      pick(['wLKw', 'wwbKw', 'w_LwK']),
      pick(['w_w', '_nw']),
    );
  }
  if (size < 420) {
    // Houses of Los Castores and La Arboleda: white walls and clay roofs.
    return {
      look: {
        wall: ['plaster', pick(HOUSE_WALLS)],
        accent: ['stone', 0xffffff],
        windows: ['grille', 'dark', 'curtain'],
        floor: 2.8,
      },
      floors: next() < 0.72 ? 1 : 0,
      base: 'plain',
      baseHeight: 2.9,
      front: pick(['wbw', 'ww', 'w_w']),
      side: pick(['w_', '_n']),
      roof: 'tiles',
      roofPaint: ['tiles', pick([0xffffff, 0xe6d6cc, 0xffe2d2])],
      rise: 1.7 + next() * 0.8,
    };
  }
  return {
    look: {
      wall: ['plaster', pick(BLOCK_WALLS)],
      accent: ['brick', 0xc48b74],
      windows: ['sliding', 'barred', 'dark'],
      floor: 3,
    },
    floors: Math.max(1, (building.levels ?? 2) - 1),
    base: next() < 0.6 ? 'shops' : 'plain',
    baseHeight: 3.8,
    front: pick(['Ww', 'wkw', 'W_']),
    side: pick(['w_', 'w_n']),
    roof: next() < 0.55 ? 'flat' : 'sheet',
    roofPaint: ['sheet', pick([0xffffff, 0xb9c4cc, 0xd8b9a4])],
    rise: 1.6,
    rooms: 1,
  };
}
