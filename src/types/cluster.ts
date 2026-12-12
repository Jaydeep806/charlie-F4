export type ConnectionStatus =
  | 'disconnected'
  | 'scanning'
  | 'connecting'
  | 'connected';

export type NavDirection =
  | 'LEFT'
  | 'RIGHT'
  | 'STRAIGHT'
  | 'ARRIVED'
  | 'INFO'
  | 'READY';

export type ClusterThemeId = 0 | 1 | 2 | 3;
export type ClusterDisplayMode = 0 | 1 | 2;
export type SpeedSourceMode = 'GPS' | 'IMU';
export type SpeedUnit = 'KMH' | 'MPH';
export type CrashState = 0 | 1 | 2 | 3; // 0: none, 1: verifying 5s, 2: countdown 15s, 3: SOS

export interface RideSummary {
  id: string;
  endedAt: number;
  distanceKm: number;
  durationSec: number;
  maxSpeedKmh: number;
  avgSpeedKmh: number;
  maxLeanL: number;
  maxLeanR: number;
  score: number;
}

export interface GeoCoords {
  lat: number;
  lon: number;
  updatedAt: number;
}

export interface MapPoint {
  x: number;
  y: number;
}

export interface TelemetryData {
  fuel: number;
  batt: number;
  battPct: number;
  charging: 0 | 1;
  lean: number;
  pitch: number | null;
  crash: 0 | 1;
  crashState: CrashState;
  crashSec: number | null;
  speed: number | null;
  speedSource: SpeedSourceMode | null;
  gpsFresh: boolean | null;
  spdLimit: number | null;
  overspeed: boolean;
  theme: ClusterThemeId | null;
  muted: boolean | null;
  uiMode: ClusterDisplayMode | null;
  odo: number | null;
  tripA: number | null;
  tripB: number | null;
  maxSpd: number | null;
  avgSpd: number | null;
  rideSec: number | null;
  dte: number | null;
  maxL: number | null;
  maxR: number | null;
  slope: number | null;
  score: number | null;
  svcKm: number | null;
  minBatt: number | null;
  battWeak: boolean;
  unit: SpeedUnit | null;
  autoNight: boolean | null;
  lastUpdated: number | null;
}

export interface NavCommand {
  direction: NavDirection;
  distance: string;
  street: string;
  speed?: number;
  points?: MapPoint[];
}

export interface LogEntry {
  id: string;
  timestamp: string;
  type: 'TX' | 'RX' | 'INFO' | 'ERR';
  message: string;
}

export interface ScannedDevice {
  id: string;
  name: string | null;
  rssi: number | null;
}

export interface ConnectedDeviceInfo {
  id: string;
  name: string;
  mtu?: number | null;
}
