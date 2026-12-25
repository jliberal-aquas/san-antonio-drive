import raw from '../../data/site-geometry.json';
import type { Point } from './geometry';

export type OsmRoad = {
  id: number;
  name: string | null;
  highway: string;
  oneway: string | null;
  lanes: string | number | null;
  bridge: string | null;
  layer: string | number | null;
  points: Point[];
  ops?: boolean;
};

export type OsmBuilding = {
  id: number;
  name: string | null;
  levels: string | number | null;
  outline: Point[];
};

export type OsmArea = { id: number; type: string; name: string | null; points: Point[] };

type AvenueLine = { way_ids: number[]; points: Point[] };

export type SiteData = {
  buildings: OsmBuilding[];
  roads: OsmRoad[];
  areas: OsmArea[];
  avenue: Record<
    | 'eastbound_via_overpass'
    | 'eastbound_at_grade'
    | 'westbound_via_overpass'
    | 'westbound_at_grade'
    | 'overpass_eastbound'
    | 'overpass_westbound'
    | 'ring_san_antonio'
    | 'ring_rosalito',
    AvenueLine
  >;
  terrain: {
    x0: number;
    z0: number;
    step: number;
    columns: number;
    rows: number;
    heights: number[];
  };
};

/** Measured data: OpenStreetMap outlines and Copernicus heights. See docs/adr/0001. */
export const siteData = raw as unknown as SiteData;
