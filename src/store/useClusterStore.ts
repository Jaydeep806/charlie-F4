import { create } from 'zustand';
import {
  ClusterDisplayMode,
  ClusterThemeId,
  ConnectedDeviceInfo,
  ConnectionStatus,
  LogEntry,
  NavCommand,
  ScannedDevice,
  TelemetryData,
} from '../types/cluster';

const MAX_LOG_ENTRIES = 50;

const INITIAL_TELEMETRY: TelemetryData = {
  fuel: 0,
  batt: 0,
  battPct: 0,
  charging: 0,
  lean: 0,
  pitch: null,
  crash: 0,
  speed: null,
  theme: null,
  muted: null,
  uiMode: null,
  lastUpdated: null,
};

const INITIAL_NAV: NavCommand = {
  direction: 'READY',
  distance: '--',
  street: 'Standby',
};

function formatTimeHHMMSS(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function createLogId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function sortScannedDevices(devices: ScannedDevice[]): ScannedDevice[] {
  return [...devices].sort((a, b) => {
    const aIsVisteon = (a.name ?? '').toLowerCase().includes('visteon');
    const bIsVisteon = (b.name ?? '').toLowerCase().includes('visteon');
    if (aIsVisteon !== bIsVisteon) {
      return aIsVisteon ? -1 : 1;
    }
    const aNamed = Boolean(a.name);
    const bNamed = Boolean(b.name);
    if (aNamed !== bNamed) {
      return aNamed ? -1 : 1;
    }
    const rssiA = a.rssi ?? -999;
    const rssiB = b.rssi ?? -999;
    return rssiB - rssiA;
  });
}

interface ClusterState {
  connectionStatus: ConnectionStatus;
  connectedDevice: ConnectedDeviceInfo | null;
  scannedDevices: ScannedDevice[];
  scanError: string | null;
  telemetry: TelemetryData;
  activeNav: NavCommand;
  isDemoRunning: boolean;
  demoStepIndex: number;
  buzzerMuted: boolean;
  activeTheme: ClusterThemeId;
  clusterDisplayMode: ClusterDisplayMode;
  tiltInverted: boolean;
  tiltAxisMode: 'auto' | 'roll' | 'pitch';
  crashDismissedAt: number | null;
  bluetoothDisabledPrompt: boolean;
  scanModalOpen: boolean;
  logs: LogEntry[];

  setConnectionStatus: (status: ConnectionStatus) => void;
  setConnectedDevice: (device: ConnectedDeviceInfo | null) => void;
  setDeviceMtu: (mtu: number | null) => void;
  setScannedDevices: (devices: ScannedDevice[]) => void;
  clearScannedDevices: () => void;
  setScanError: (error: string | null) => void;
  updateTelemetry: (data: Omit<TelemetryData, 'lastUpdated'>) => void;
  triggerCrashTest: () => void;
  setActiveNav: (nav: NavCommand) => void;
  setDemoRunning: (running: boolean) => void;
  setDemoStepIndex: (index: number) => void;
  setBuzzerMuted: (muted: boolean) => void;
  setActiveTheme: (theme: ClusterThemeId) => void;
  setClusterDisplayMode: (mode: ClusterDisplayMode) => void;
  toggleTiltInverted: () => void;
  cycleTiltAxisMode: () => void;
  dismissCrashAlert: () => void;
  setBluetoothDisabledPrompt: (show: boolean) => void;
  setScanModalOpen: (open: boolean) => void;
  appendLog: (type: LogEntry['type'], message: string) => void;
  clearLogs: () => void;
  resetOnDisconnect: () => void;
}

export const useClusterStore = create<ClusterState>((set) => ({
  connectionStatus: 'disconnected',
  connectedDevice: null,
  scannedDevices: [],
  scanError: null,
  telemetry: INITIAL_TELEMETRY,
  activeNav: INITIAL_NAV,
  isDemoRunning: false,
  demoStepIndex: -1,
  buzzerMuted: false,
  activeTheme: 0,
  clusterDisplayMode: 0,
  tiltInverted: true,
  tiltAxisMode: 'auto',
  crashDismissedAt: null,
  bluetoothDisabledPrompt: false,
  scanModalOpen: false,
  logs: [],

  setConnectionStatus: (connectionStatus) => set({ connectionStatus }),

  setConnectedDevice: (connectedDevice) => set({ connectedDevice }),

  setDeviceMtu: (mtu) =>
    set((state) => ({
      connectedDevice: state.connectedDevice
        ? { ...state.connectedDevice, mtu }
        : null,
    })),

  setScannedDevices: (devices) =>
    set({ scannedDevices: sortScannedDevices(devices) }),

  clearScannedDevices: () => set({ scannedDevices: [] }),

  setScanError: (scanError) => set({ scanError }),

  updateTelemetry: (data) =>
    set((state) => ({
      telemetry: {
        ...data,
        lastUpdated: Date.now(),
      },
      activeTheme: data.theme !== null ? data.theme : state.activeTheme,
      buzzerMuted: data.muted !== null ? data.muted : state.buzzerMuted,
      clusterDisplayMode:
        data.uiMode !== null ? data.uiMode : state.clusterDisplayMode,
      // Reset crash acknowledgment once hardware clears crash back to 0
      crashDismissedAt: data.crash === 0 ? null : state.crashDismissedAt,
    })),

  triggerCrashTest: () =>
    set((state) => ({
      telemetry: {
        ...state.telemetry,
        crash: 1,
        lean: Math.abs(state.telemetry.lean) < 46 ? 54 : state.telemetry.lean,
        lastUpdated: Date.now(),
      },
      crashDismissedAt: null,
    })),

  setActiveNav: (activeNav) => set({ activeNav }),

  setDemoRunning: (isDemoRunning) =>
    set((state) => ({
      isDemoRunning,
      demoStepIndex: isDemoRunning ? state.demoStepIndex : -1,
    })),

  setDemoStepIndex: (demoStepIndex) => set({ demoStepIndex }),

  setBuzzerMuted: (buzzerMuted) => set({ buzzerMuted }),

  setActiveTheme: (activeTheme) => set({ activeTheme }),

  setClusterDisplayMode: (clusterDisplayMode) => set({ clusterDisplayMode }),

  toggleTiltInverted: () =>
    set((state) => ({ tiltInverted: !state.tiltInverted })),

  cycleTiltAxisMode: () =>
    set((state) => ({
      tiltAxisMode:
        state.tiltAxisMode === 'auto'
          ? 'pitch'
          : state.tiltAxisMode === 'pitch'
          ? 'roll'
          : 'auto',
    })),

  dismissCrashAlert: () =>
    set((state) => ({
      crashDismissedAt: Date.now(),
      telemetry: {
        ...state.telemetry,
        crash: 0,
      },
    })),

  setBluetoothDisabledPrompt: (bluetoothDisabledPrompt) =>
    set({ bluetoothDisabledPrompt }),

  setScanModalOpen: (scanModalOpen) => set({ scanModalOpen }),

  appendLog: (type, message) =>
    set((state) => {
      const entry: LogEntry = {
        id: createLogId(),
        timestamp: formatTimeHHMMSS(),
        type,
        message,
      };
      const nextLogs = [entry, ...state.logs].slice(0, MAX_LOG_ENTRIES);
      return { logs: nextLogs };
    }),

  clearLogs: () => set({ logs: [] }),

  resetOnDisconnect: () =>
    set({
      connectionStatus: 'disconnected',
      connectedDevice: null,
      telemetry: INITIAL_TELEMETRY,
      activeNav: INITIAL_NAV,
      isDemoRunning: false,
      demoStepIndex: -1,
      crashDismissedAt: null,
    }),
}));
