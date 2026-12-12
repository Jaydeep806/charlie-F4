export const BLE_CONFIG = {
  TARGET_DEVICE_NAME: 'VisteonCluster',
  SERVICE_UUID: '4fafc201-1fb5-459e-8fcc-c5c9c331914b',
  NAV_CHAR_UUID: 'beb5483e-36e1-4688-b7f5-ea07361b26a8',
  TELEM_CHAR_UUID: '1c95d5e3-d8f7-413a-bf3d-7a2e5d7be87e',
  MTU_SIZE: 512,
  SCAN_TIMEOUT_MS: 10000,
  MAX_STREET_LENGTH: 18,
} as const;

export const MAP_BOUNDS = {
  X_MIN: 24,
  X_MAX: 238,
  Y_MIN: 52,
  Y_MAX: 240,
  MAX_POINTS: 24,
  SPEED_MIN: 0,
  SPEED_MAX: 140,
} as const;

export const CLUSTER_THEMES = [
  { id: 0 as const, label: 'CITY', color: '#00FFFF' },
  { id: 1 as const, label: 'SPORT', color: '#FF3C28' },
  { id: 2 as const, label: 'ECO', color: '#50FF78' },
  { id: 3 as const, label: 'NIGHT', color: '#FFAA28' },
] as const;

export const CLUSTER_DISPLAY_MODES = [
  { id: 0 as const, label: 'Bike Gauges' },
  { id: 1 as const, label: 'Route Map' },
  { id: 2 as const, label: 'Insights' },
] as const;
