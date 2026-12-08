import { MAP_BOUNDS } from '../constants/ble';
import { NavDirection } from '../types/cluster';

export interface GeocodedDestination {
  displayName: string;
  shortName: string;
  lat: number;
  lon: number;
}

export interface OsrmRouteStep {
  direction: NavDirection;
  street: string;
  distanceMeters: number;
  maneuverLat: number;
  maneuverLon: number;
  instruction: string;
}

export interface OsrmRouteResult {
  steps: OsrmRouteStep[];
  geometry: Array<[number, number]>; // [lon, lat]
}

interface NominatimItem {
  display_name: string;
  lat: string;
  lon: string;
}

interface OsrmStepRaw {
  distance: number;
  name?: string;
  maneuver?: {
    type?: string;
    modifier?: string;
    location?: [number, number]; // [lon, lat]
  };
}

interface OsrmResponseRaw {
  code?: string;
  routes?: Array<{
    distance: number;
    duration: number;
    geometry?: {
      type?: string;
      coordinates?: Array<[number, number]>;
    };
    legs: Array<{
      steps: OsrmStepRaw[];
    }>;
  }>;
}

export function mapOsrmManeuverToDirection(
  type?: string,
  modifier?: string
): NavDirection {
  const normType = (type ?? '').toLowerCase();
  const normMod = (modifier ?? '').toLowerCase();

  if (normType === 'arrive' || normMod === 'arrive') {
    return 'ARRIVED';
  }
  if (
    normMod === 'left' ||
    normMod === 'slight left' ||
    normMod === 'sharp left' ||
    normMod === 'uturn'
  ) {
    return 'LEFT';
  }
  if (
    normMod === 'right' ||
    normMod === 'slight right' ||
    normMod === 'sharp right'
  ) {
    return 'RIGHT';
  }
  return 'STRAIGHT';
}

export function formatDistanceLabel(meters: number): string {
  if (!Number.isFinite(meters) || meters <= 0) {
    return '0m';
  }
  if (meters < 1000) {
    return `${Math.round(meters)}m`;
  }
  return `${(meters / 1000).toFixed(1)}km`;
}

export function convertMetersPerSecondToKmh(
  speedMps: number | null | undefined
): number | undefined {
  if (speedMps === null || speedMps === undefined || !Number.isFinite(speedMps)) {
    return undefined;
  }
  const kmh = Math.round(Math.max(0, speedMps) * 3.6);
  return Math.min(MAP_BOUNDS.SPEED_MAX, Math.max(MAP_BOUNDS.SPEED_MIN, kmh));
}

export function calculateDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthRadiusMeters = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return earthRadiusMeters * c;
}

export async function searchDestination(
  query: string
): Promise<GeocodedDestination[]> {
  const trimmed = query.trim();
  if (!trimmed) {
    return [];
  }

  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=5&q=${encodeURIComponent(
    trimmed
  )}`;

  const response = await fetch(url, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'VisteonClusterApp/1.0',
    },
  });

  if (!response.ok) {
    throw new Error(`Destination search failed (${response.status})`);
  }

  const results = (await response.json()) as NominatimItem[];
  return results.map((item) => ({
    displayName: item.display_name,
    shortName: item.display_name.split(',')[0]?.trim() || trimmed,
    lat: parseFloat(item.lat),
    lon: parseFloat(item.lon),
  }));
}

export async function fetchOsrmRoute(
  startLat: number,
  startLon: number,
  endLat: number,
  endLon: number,
  destinationLabel = 'Destination'
): Promise<OsrmRouteResult> {
  const url = `https://router.project-osrm.org/route/v1/driving/${startLon},${startLat};${endLon},${endLat}?steps=true&overview=full&geometries=geojson`;

  const response = await fetch(url, {
    headers: {
      Accept: 'application/json',
    },
  });

  if (!response.ok) {
    throw new Error(`OSRM routing failed (${response.status})`);
  }

  const data = (await response.json()) as OsrmResponseRaw;
  const route = data.routes?.[0];
  if (!route || !route.legs?.length) {
    throw new Error('No driving route found between these coordinates.');
  }

  const rawSteps = route.legs.flatMap((leg) => leg.steps ?? []);
  const steps = rawSteps
    .filter((step) => step.maneuver?.location?.length === 2)
    .map((step) => {
      const direction = mapOsrmManeuverToDirection(
        step.maneuver?.type,
        step.maneuver?.modifier
      );
      const [lon, lat] = step.maneuver!.location!;
      const streetName =
        direction === 'ARRIVED'
          ? destinationLabel
          : step.name?.trim() || 'Continue';

      return {
        direction,
        street: streetName.slice(0, 18),
        distanceMeters: Math.round(step.distance ?? 0),
        maneuverLat: lat,
        maneuverLon: lon,
        instruction: `${direction} onto ${streetName}`,
      };
    });

  const geometry = route.geometry?.coordinates ?? [];
  return { steps, geometry };
}
