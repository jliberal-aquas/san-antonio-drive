import * as THREE from 'three';

/** Metres covered by one repeat of each scanned surface. */
export const SCANS: Record<string, number> = {
  asphalt: 4.04,
  'asphalt-dark': 3,
  concrete: 3,
  plaster: 2,
  brick: 2.01,
  'clay-tiles': 2.5,
  'sheet-metal': 1.12,
  stone: 2,
  bark: 2.15,
  grass: 2.8,
  pavers: 2.4,
};

type Kind = 'color' | 'detail';
const files = import.meta.glob<string>('../../assets/scans/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
});
const loaded = new Map<string, THREE.Texture>();

/** Fetch every scan. Without them there is no street, so the game waits. */
export async function loadScans() {
  const loader = new THREE.TextureLoader();
  await Promise.all(
    Object.entries(files).map(async ([path, url]) => {
      const texture = await loader.loadAsync(url);
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      loaded.set(path.slice(path.lastIndexOf('/') + 1, -'.webp'.length), texture);
    }),
  );
}

export function scan(name: string, kind: Kind): THREE.Texture {
  const texture = loaded.get(`${name}-${kind}`);
  if (!texture) throw new Error(`Scan not loaded: ${name}-${kind}`);
  texture.colorSpace = kind === 'color' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  return texture;
}

/** Leaves or blades, each one upright in a cell of this many pixels. */
export const CELL = [160, 320] as const;
export const cutout = (name: 'leaves-long' | 'leaves-broad' | 'blades') =>
  loaded.get(name)!.image as HTMLImageElement;

/** The pictures are only needed until the graphics card has its own copy. */
export function forgetScans() {
  for (const texture of loaded.values()) texture.dispose();
  loaded.clear();
}
