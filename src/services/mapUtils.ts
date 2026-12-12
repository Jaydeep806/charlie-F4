import { BLE_CONFIG, MAP_BOUNDS } from '../constants/ble';
import { MapPoint, NavCommand, SpeedUnit } from '../types/cluster';

const KM_TO_MI = 0.621371;

export function convertSpeedForUnit(kmh: number, unit: SpeedUnit): number {
  return unit === 'MPH' ? Math.round(kmh * KM_TO_MI) : Math.round(kmh);
}

export function convertDistanceForUnit(km: number, unit: SpeedUnit): number {
  return unit === 'MPH' ? km * KM_TO_MI : km;
}

export function getSpeedUnitLabel(unit: SpeedUnit): string {
  return unit === 'MPH' ? 'mph' : 'km/h';
}

export function getDistanceUnitLabel(unit: SpeedUnit): string {
  return unit === 'MPH' ? 'mi' : 'km';
}

export function parseNavDistanceMeters(distanceLabel: string): number | null {
  const cleaned = distanceLabel.trim().toLowerCase();
  if (!cleaned || cleaned === '--') return null;
  const val = parseFloat(cleaned);
  if (!Number.isFinite(val) || val <= 0) return null;
  if (cleaned.includes('km')) return Math.round(val * 1000);
  if (cleaned.includes('mi')) return Math.round(val * 1609.34);
  return Math.round(val);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function clampMapPoint(point: MapPoint): MapPoint {
  return {
    x: Math.round(clamp(point.x, MAP_BOUNDS.X_MIN, MAP_BOUNDS.X_MAX)),
    y: Math.round(clamp(point.y, MAP_BOUNDS.Y_MIN, MAP_BOUNDS.Y_MAX)),
  };
}

export function clampSpeed(speed: number | undefined): number | undefined {
  if (speed === undefined || !Number.isFinite(speed)) {
    return undefined;
  }
  return Math.round(clamp(speed, MAP_BOUNDS.SPEED_MIN, MAP_BOUNDS.SPEED_MAX));
}

export function normalizeMapPoints(points?: MapPoint[]): MapPoint[] {
  if (!points || points.length === 0) {
    return [];
  }

  const clamped = points.map(clampMapPoint);
  // Deduplicate adjacent identical coordinates
  const deduped: MapPoint[] = [];
  for (const pt of clamped) {
    const prev = deduped[deduped.length - 1];
    if (!prev || prev.x !== pt.x || prev.y !== pt.y) {
      deduped.push(pt);
    }
  }

  if (deduped.length <= MAP_BOUNDS.MAX_POINTS) {
    return deduped;
  }

  // Uniformly downsample while strictly preserving first and last point
  const sampled: MapPoint[] = [];
  const lastIdx = deduped.length - 1;
  for (let i = 0; i < MAP_BOUNDS.MAX_POINTS; i += 1) {
    const idx = Math.round((i * lastIdx) / (MAP_BOUNDS.MAX_POINTS - 1));
    sampled.push(deduped[idx]);
  }
  return sampled;
}

export function serializeMapPoints(points: MapPoint[]): string {
  return normalizeMapPoints(points)
    .map((pt) => `${pt.x},${pt.y}`)
    .join(';');
}

export function parseMapPointsString(input: string): MapPoint[] {
  const tokens = input
    .split(';')
    .map((t) => t.trim())
    .filter(Boolean);

  const parsed: MapPoint[] = [];
  for (const token of tokens) {
    const parts = token.split(',').map((p) => Number(p.trim()));
    if (
      parts.length === 2 &&
      Number.isFinite(parts[0]) &&
      Number.isFinite(parts[1])
    ) {
      parsed.push(clampMapPoint({ x: parts[0], y: parts[1] }));
    }
  }
  return normalizeMapPoints(parsed);
}

export function sanitizeStreet(street: string): string {
  return street
    .replace(/\|/g, ' ')
    .trim()
    .slice(0, BLE_CONFIG.MAX_STREET_LENGTH);
}

export function sanitizeDistance(distance: string): string {
  const cleaned = distance.replace(/\|/g, ' ').trim();
  return cleaned.length > 0 ? cleaned : '--';
}

export function formatNavPayload(command: NavCommand): {
  payload: string;
  normalized: NavCommand;
} {
  const street = sanitizeStreet(command.street) || 'Route';
  const distance = sanitizeDistance(command.distance);
  const speed = clampSpeed(command.speed);
  const points = normalizeMapPoints(command.points);

  const normalized: NavCommand = {
    direction: command.direction,
    distance,
    street,
    ...(speed !== undefined ? { speed } : {}),
    ...(points.length > 0 ? { points } : {}),
  };

  const baseFields = [normalized.direction, normalized.distance, normalized.street];
  if (speed !== undefined) {
    baseFields.push(String(speed));
  }

  if (points.length > 0) {
    const polyline = serializeMapPoints(points);
    return {
      payload: `MAP|${polyline}|${baseFields.join('|')}`,
      normalized,
    };
  }

  return {
    payload: baseFields.join('|'),
    normalized,
  };
}

/**
 * Projects [lon, lat] route coordinates onto the ESP32-S3 TFT map rectangle
 * X in [24, 238], Y in [52, 240] (max 24 points).
 */
export function projectGeoRouteToClusterMap(
  routeGeoCoords: Array<[number, number]>,
  currentLocation?: { lat: number; lon: number }
): MapPoint[] {
  if (routeGeoCoords.length === 0) {
    return [];
  }

  let activeSlice = routeGeoCoords;

  // Trim route ahead of current GPS location so (x0,y0) stays the live marker
  if (currentLocation && routeGeoCoords.length > 2) {
    let nearestIdx = 0;
    let bestDistSq = Number.POSITIVE_INFINITY;
    for (let i = 0; i < routeGeoCoords.length; i += 1) {
      const [lon, lat] = routeGeoCoords[i];
      const dLat = lat - currentLocation.lat;
      const dLon = lon - currentLocation.lon;
      const distSq = dLat * dLat + dLon * dLon;
      if (distSq < bestDistSq) {
        bestDistSq = distSq;
        nearestIdx = i;
      }
    }
    activeSlice = [
      [currentLocation.lon, currentLocation.lat],
      ...routeGeoCoords.slice(nearestIdx + 1),
    ];
    if (activeSlice.length === 1) {
      activeSlice = [
        [currentLocation.lon, currentLocation.lat],
        routeGeoCoords[routeGeoCoords.length - 1],
      ];
    }
  }

  // Downsample geo coords before projection so we keep curve fidelity <= 24 pts
  const sampledGeo: Array<[number, number]> = [];
  if (activeSlice.length <= MAP_BOUNDS.MAX_POINTS) {
    sampledGeo.push(...activeSlice);
  } else {
    const lastIdx = activeSlice.length - 1;
    for (let i = 0; i < MAP_BOUNDS.MAX_POINTS; i += 1) {
      const idx = Math.round((i * lastIdx) / (MAP_BOUNDS.MAX_POINTS - 1));
      sampledGeo.push(activeSlice[idx]);
    }
  }

  const avgLat =
    sampledGeo.reduce((acc, [, lat]) => acc + lat, 0) / sampledGeo.length;
  const lonScale = Math.cos((avgLat * Math.PI) / 180) || 1;

  const projectedRaw = sampledGeo.map(([lon, lat]) => ({
    px: lon * lonScale,
    py: lat,
  }));

  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  for (const pt of projectedRaw) {
    if (pt.px < minX) minX = pt.px;
    if (pt.px > maxX) maxX = pt.px;
    if (pt.py < minY) minY = pt.py;
    if (pt.py > maxY) maxY = pt.py;
  }

  const padding = 8;
  const boxMinX = MAP_BOUNDS.X_MIN + padding;
  const boxMaxX = MAP_BOUNDS.X_MAX - padding;
  const boxMinY = MAP_BOUNDS.Y_MIN + padding;
  const boxMaxY = MAP_BOUNDS.Y_MAX - padding;
  const boxWidth = boxMaxX - boxMinX;
  const boxHeight = boxMaxY - boxMinY;

  const spanX = Math.max(maxX - minX, 1e-6);
  const spanY = Math.max(maxY - minY, 1e-6);
  const scale = Math.min(boxWidth / spanX, boxHeight / spanY);

  const scaledWidth = spanX * scale;
  const scaledHeight = spanY * scale;
  const offsetX = boxMinX + (boxWidth - scaledWidth) / 2;
  const offsetY = boxMinY + (boxHeight - scaledHeight) / 2;

  const points: MapPoint[] = projectedRaw.map(({ px, py }) => ({
    x: Math.round(offsetX + (px - minX) * scale),
    // Invert Y because latitude increases north while TFT Y increases downward
    y: Math.round(offsetY + (maxY - py) * scale),
  }));

  return normalizeMapPoints(points);
}
