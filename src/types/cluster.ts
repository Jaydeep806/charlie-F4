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

export interface MapPoint {
  x: number;
  y: number;
}

export interface TelemetryData {
  fuel: number;
  batt: number;
  battPct: number;
  lean: number;
  crash: 0 | 1;
  speed: number | null;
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
