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
export type ClusterDisplayMode = 0 | 1;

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
  speed: number | null;
  theme: ClusterThemeId | null;
  muted: boolean | null;
  uiMode: ClusterDisplayMode | null;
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
