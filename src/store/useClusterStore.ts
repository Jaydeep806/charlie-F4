import { create } from 'zustand';
import {
  ClusterDisplayMode,
  ClusterThemeId,
  ConnectedDeviceInfo,
  ConnectionStatus,
  GeoCoords,
  LogEntry,
  NavCommand,
  RideSummary,
  ScannedDevice,
  SpeedSourceMode,
  SpeedUnit,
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
  crashState: 0,
  crashSec: null,
  speed: null,
  speedSource: null,
  gpsFresh: null,
  spdLimit: null,
  overspeed: false,
  theme: null,
  muted: null,
  uiMode: null,
  odo: null,
  tripA: null,
  tripB: null,
  maxSpd: null,
  avgSpd: null,
  rideSec: null,
  dte: null,
  maxL: null,
  maxR: null,
  slope: null,
  score: null,
  svcKm: null,
  minBatt: null,
  battWeak: false,
  unit: null,
  autoNight: null,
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
  speedSourceMode: SpeedSourceMode;
  liveGpsSpeedKmh: number | null;
  lastGpsCoords: GeoCoords | null;
  speedLimitKmh: number;
  tankFullRangeKm: number;
  speedUnit: SpeedUnit;
  autoNightTheme: boolean;
  rideHistory: RideSummary[];
  emergencyContactName: string;
  emergencyContactPhone: string;
  emergencyWebhookUrl: string;
  safetyModalOpen: boolean;
  tiltInverted: boolean;
  tiltAxisMode: 'auto' | 'roll' | 'pitch';
  crashDismissedAt: number | null;
  crashSosSentAt: number | null;
  dismissedLowFuel: boolean;
  dismissedLowBatt: boolean;
  bluetoothDisabledPrompt: boolean;
  scanModalOpen: boolean;
  logs: LogEntry[];

  setConnectionStatus: (status: ConnectionStatus) => void;
  setConnectedDevice: (device: ConnectedDeviceInfo | null) => void;
  setDeviceMtu: (mtu: number | null) => void;
  setScannedDevices: (devices: ScannedDevice[]) => void;
  clearScannedDevices: () => void;
  setScanError: (error: string | null) => void;
  updateTelemetry: (data: Partial<Omit<TelemetryData, 'lastUpdated'>>) => void;
  triggerCrashTest: () => void;
  setActiveNav: (nav: NavCommand) => void;
  setDemoRunning: (running: boolean) => void;
  setDemoStepIndex: (index: number) => void;
  setBuzzerMuted: (muted: boolean) => void;
  setActiveTheme: (theme: ClusterThemeId) => void;
  setClusterDisplayMode: (mode: ClusterDisplayMode) => void;
  setSpeedSourceMode: (mode: SpeedSourceMode) => void;
  setLiveGpsSpeedKmh: (kmh: number | null) => void;
  setLastGpsCoords: (coords: GeoCoords | null) => void;
  setSpeedLimitKmh: (limitKmh: number) => void;
  setTankFullRangeKm: (km: number) => void;
  setSpeedUnit: (unit: SpeedUnit) => void;
  setAutoNightTheme: (enabled: boolean) => void;
  saveCurrentRideSnapshot: () => boolean;
  clearRideHistory: () => void;
  setEmergencyContact: (contact: {
    name: string;
    phone: string;
    webhookUrl: string;
  }) => void;
  setSafetyModalOpen: (open: boolean) => void;
  markCrashSosSent: () => void;
  dismissLowFuelAlert: () => void;
  dismissLowBattAlert: () => void;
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
  speedSourceMode: 'IMU',
  liveGpsSpeedKmh: null,
  lastGpsCoords: null,
  speedLimitKmh: 0,
  tankFullRangeKm: 250,
  speedUnit: 'KMH',
  autoNightTheme: true,
  rideHistory: [],
  emergencyContactName: '',
  emergencyContactPhone: '',
  emergencyWebhookUrl: '',
  safetyModalOpen: false,
  tiltInverted: true,
  tiltAxisMode: 'auto',
  crashDismissedAt: null,
  crashSosSentAt: null,
  dismissedLowFuel: false,
  dismissedLowBatt: false,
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
    set((state) => {
      const nextLean = data.lean !== undefined ? data.lean : state.telemetry.lean;
      const nextPitch =
        data.pitch !== undefined ? data.pitch : state.telemetry.pitch;
      const anyAxisAtCrash =
        Math.abs(nextLean) >= 50 ||
        (nextPitch !== null && Math.abs(nextPitch) >= 50);

      return {
        telemetry: {
          ...state.telemetry,
          ...data,
          lastUpdated: Date.now(),
        },
        activeTheme:
          data.theme !== undefined && data.theme !== null
            ? data.theme
            : state.activeTheme,
        buzzerMuted:
          data.muted !== undefined && data.muted !== null
            ? data.muted
            : state.buzzerMuted,
        clusterDisplayMode:
          data.uiMode !== undefined && data.uiMode !== null
            ? data.uiMode
            : state.clusterDisplayMode,
        speedSourceMode:
          data.speedSource !== undefined && data.speedSource !== null
            ? data.speedSource
            : state.speedSourceMode,
        speedLimitKmh:
          data.spdLimit !== undefined && data.spdLimit !== null
            ? data.spdLimit
            : state.speedLimitKmh,
        speedUnit:
          data.unit !== undefined && data.unit !== null
            ? data.unit
            : state.speedUnit,
        autoNightTheme:
          data.autoNight !== undefined && data.autoNight !== null
            ? data.autoNight
            : state.autoNightTheme,
        // Reset crash acknowledgment & SOS flag once hardware clears crash and tilt returns < 50 deg
        crashDismissedAt:
          data.crash === 0 && !anyAxisAtCrash ? null : state.crashDismissedAt,
        crashSosSentAt:
          data.crash === 0 && !anyAxisAtCrash ? null : state.crashSosSentAt,
        dismissedLowFuel:
          data.fuel !== undefined && data.fuel >= 20
            ? false
            : state.dismissedLowFuel,
        dismissedLowBatt:
          (data.battPct !== undefined && data.battPct >= 25) ||
          data.charging === 1
            ? false
            : state.dismissedLowBatt,
      };
    }),

  triggerCrashTest: () =>
    set((state) => ({
      telemetry: {
        ...state.telemetry,
        crash: 1,
        crashState: 2,
        crashSec: 15,
        lean: Math.abs(state.telemetry.lean) < 46 ? 54 : state.telemetry.lean,
        lastUpdated: Date.now(),
      },
      crashDismissedAt: null,
      crashSosSentAt: null,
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

  setSpeedSourceMode: (speedSourceMode) => set({ speedSourceMode }),

  setLiveGpsSpeedKmh: (liveGpsSpeedKmh) => set({ liveGpsSpeedKmh }),

  setLastGpsCoords: (lastGpsCoords) => set({ lastGpsCoords }),

  setSpeedLimitKmh: (speedLimitKmh) => set({ speedLimitKmh }),

  setTankFullRangeKm: (tankFullRangeKm) => set({ tankFullRangeKm }),

  setSpeedUnit: (speedUnit) => set({ speedUnit }),

  setAutoNightTheme: (autoNightTheme) => set({ autoNightTheme }),

  saveCurrentRideSnapshot: () => {
    let saved = false;
    set((state) => {
      const t = state.telemetry;
      const dist = t.tripA ?? 0;
      if (dist < 0.05 && (t.rideSec ?? 0) < 10) {
        return state;
      }
      const entry: RideSummary = {
        id: createLogId(),
        endedAt: Date.now(),
        distanceKm: Number(dist.toFixed(1)),
        durationSec: t.rideSec ?? 0,
        maxSpeedKmh: t.maxSpd ?? 0,
        avgSpeedKmh: t.avgSpd ?? 0,
        maxLeanL: t.maxL ?? 0,
        maxLeanR: t.maxR ?? 0,
        score: t.score ?? 100,
      };
      saved = true;
      return {
        rideHistory: [entry, ...state.rideHistory].slice(0, 20),
      };
    });
    return saved;
  },

  clearRideHistory: () => set({ rideHistory: [] }),

  setEmergencyContact: ({ name, phone, webhookUrl }) =>
    set({
      emergencyContactName: name,
      emergencyContactPhone: phone,
      emergencyWebhookUrl: webhookUrl,
    }),

  setSafetyModalOpen: (safetyModalOpen) => set({ safetyModalOpen }),

  markCrashSosSent: () => set({ crashSosSentAt: Date.now() }),

  dismissLowFuelAlert: () => set({ dismissedLowFuel: true }),

  dismissLowBattAlert: () => set({ dismissedLowBatt: true }),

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
      crashSosSentAt: null,
      telemetry: {
        ...state.telemetry,
        crash: 0,
        crashState: 0,
        crashSec: 0,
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
    set((state) => {
      const t = state.telemetry;
      const shouldArchive = (t.tripA ?? 0) >= 0.1;
      const nextHistory = shouldArchive
        ? [
            {
              id: createLogId(),
              endedAt: Date.now(),
              distanceKm: Number((t.tripA ?? 0).toFixed(1)),
              durationSec: t.rideSec ?? 0,
              maxSpeedKmh: t.maxSpd ?? 0,
              avgSpeedKmh: t.avgSpd ?? 0,
              maxLeanL: t.maxL ?? 0,
              maxLeanR: t.maxR ?? 0,
              score: t.score ?? 100,
            },
            ...state.rideHistory,
          ].slice(0, 20)
        : state.rideHistory;

      return {
        connectionStatus: 'disconnected',
        connectedDevice: null,
        telemetry: INITIAL_TELEMETRY,
        activeNav: INITIAL_NAV,
        isDemoRunning: false,
        demoStepIndex: -1,
        liveGpsSpeedKmh: null,
        crashDismissedAt: null,
        crashSosSentAt: null,
        dismissedLowFuel: false,
        dismissedLowBatt: false,
        rideHistory: nextHistory,
      };
    }),
}));
