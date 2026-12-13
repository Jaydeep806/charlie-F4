import { Buffer } from 'buffer';
import { Platform } from 'react-native';
import {
  BleError,
  BleErrorCode,
  BleManager,
  Characteristic,
  ConnectionPriority,
  Device,
  ScanMode,
  State,
  Subscription,
} from 'react-native-ble-plx';
import { BLE_CONFIG } from '../constants/ble';
import { useClusterStore } from '../store/useClusterStore';
import {
  ClusterDisplayMode,
  ClusterThemeId,
  NavCommand,
  ScannedDevice,
  SpeedSourceMode,
  SpeedUnit,
  TelemetryData,
} from '../types/cluster';
import { formatNavPayload } from './mapUtils';
import { requestBlePermissions } from './permissions';

// Singleton BleManager instantiated once outside React components
const bleManager = new BleManager();

const SCAN_FLUSH_INTERVAL_MS = 300;
const CONNECT_TIMEOUT_MS = 10000;
const MTU_TIMEOUT_MS = 3000;
const SCAN_TO_CONNECT_SETTLE_MS = 180;

let activeDevice: Device | null = null;
let currentNegotiatedMtu = 23;
let telemetrySubscription: Subscription | null = null;
let disconnectSubscription: Subscription | null = null;
let stateSubscription: Subscription | null = null;
let scanTimeoutHandle: ReturnType<typeof setTimeout> | null = null;
let scanFlushHandle: ReturnType<typeof setInterval> | null = null;

let isScanningActive = false;
let scanEpoch = 0;
let connectEpoch = 0;
let navTxEpoch = 0;
let lastRxLogMs = 0;
let writeQueue: Promise<boolean> = Promise.resolve(true);
let scanDirty = false;
const scanBuffer = new Map<string, ScannedDevice>();

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  label: string
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${label} timed out after ${ms}ms`));
    }, ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function clearScanTimers() {
  if (scanTimeoutHandle) {
    clearTimeout(scanTimeoutHandle);
    scanTimeoutHandle = null;
  }
  if (scanFlushHandle) {
    clearInterval(scanFlushHandle);
    scanFlushHandle = null;
  }
}

function flushScanBuffer() {
  if (!scanDirty) {
    return;
  }
  scanDirty = false;
  useClusterStore
    .getState()
    .setScannedDevices(Array.from(scanBuffer.values()));
}

function cleanupSubscriptions() {
  if (telemetrySubscription) {
    telemetrySubscription.remove();
    telemetrySubscription = null;
  }
  if (disconnectSubscription) {
    disconnectSubscription.remove();
    disconnectSubscription = null;
  }
}

function formatScanError(error: BleError): string {
  const msg = error.message ?? '';
  if (
    error.errorCode === BleErrorCode.LocationServicesDisabled ||
    msg.toLowerCase().includes('location services are disabled')
  ) {
    return 'Location (GPS) is turned off. Enable Location in Android Quick Settings to scan for BLE devices.';
  }
  if (error.errorCode === BleErrorCode.BluetoothPoweredOff) {
    return 'Bluetooth is turned off. Enable Bluetooth and tap Rescan.';
  }
  if (error.errorCode === BleErrorCode.BluetoothUnauthorized) {
    return 'Bluetooth scan permission denied. Allow Nearby Devices & Location in App Settings.';
  }
  return `BLE scan error: ${msg}`;
}

function tryParseJsonWithTruncationRecovery(
  cleaned: string
): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(cleaned) as unknown;
    return typeof parsed === 'object' && parsed !== null
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    if (!cleaned.startsWith('{')) {
      return null;
    }
    let candidate = cleaned;
    for (let i = 0; i < 4; i += 1) {
      const lastComma = candidate.lastIndexOf(',');
      if (lastComma <= 1) break;
      candidate = candidate.slice(0, lastComma);
      try {
        const repaired = JSON.parse(`${candidate}}`) as unknown;
        if (typeof repaired === 'object' && repaired !== null) {
          return repaired as Record<string, unknown>;
        }
      } catch {
        // Trim one more trailing field if needed
      }
    }
    return null;
  }
}

function parseTelemetryPayload(
  rawJson: string
): Partial<Omit<TelemetryData, 'lastUpdated'>> | null {
  // Strip trailing NUL bytes often emitted by C/ESP32 char arrays
  const cleaned = rawJson.replace(/\0/g, '').trim();
  if (!cleaned) {
    return null;
  }
  const parsed = tryParseJsonWithTruncationRecovery(cleaned);
  if (!parsed) {
    return null;
  }

  const out: Partial<Omit<TelemetryData, 'lastUpdated'>> = {};

  if (typeof parsed.fuel === 'number' && Number.isFinite(parsed.fuel)) {
    out.fuel = Math.max(0, Math.min(100, Math.round(parsed.fuel)));
  }
  if (typeof parsed.batt === 'number' && Number.isFinite(parsed.batt)) {
    out.batt = Number(parsed.batt.toFixed(2));
  }
  if (typeof parsed.battPct === 'number' && Number.isFinite(parsed.battPct)) {
    out.battPct = Math.max(0, Math.min(100, Math.round(parsed.battPct)));
  }
  if (typeof parsed.lean === 'number' && Number.isFinite(parsed.lean)) {
    out.lean = Math.max(-90, Math.min(90, Math.round(parsed.lean)));
  }
  if (typeof parsed.pitch === 'number' && Number.isFinite(parsed.pitch)) {
    out.pitch = Math.max(-90, Math.min(90, Math.round(parsed.pitch)));
  }
  if (parsed.crash === 0 || parsed.crash === 1) {
    out.crash = parsed.crash;
  }
  if (parsed.charging === 0 || parsed.charging === 1) {
    out.charging = parsed.charging;
  }

  const rawSpeed = parsed.speed ?? parsed.spd ?? parsed.kmh ?? parsed.vel;
  if (typeof rawSpeed === 'number' && Number.isFinite(rawSpeed)) {
    out.speed = Math.max(0, Math.round(rawSpeed));
  } else if (typeof rawSpeed === 'string' && rawSpeed.trim() !== '') {
    const numericSpeed = Number(rawSpeed.trim());
    if (Number.isFinite(numericSpeed)) {
      out.speed = Math.max(0, Math.round(numericSpeed));
    }
  }

  if (
    typeof parsed.theme === 'number' &&
    Number.isInteger(parsed.theme) &&
    parsed.theme >= 0 &&
    parsed.theme <= 3
  ) {
    out.theme = parsed.theme as ClusterThemeId;
  }

  if (typeof parsed.muted === 'number' || typeof parsed.muted === 'boolean') {
    out.muted = parsed.muted === 1 || parsed.muted === true;
  } else if (
    typeof parsed.buzzer === 'number' ||
    typeof parsed.buzzer === 'boolean'
  ) {
    out.muted = parsed.buzzer === 0 || parsed.buzzer === false;
  }

  if (parsed.mode === 0 || parsed.mode === 1 || parsed.mode === 2) {
    out.uiMode = parsed.mode;
  } else if (
    parsed.uiMode === 0 ||
    parsed.uiMode === 1 ||
    parsed.uiMode === 2
  ) {
    out.uiMode = parsed.uiMode;
  }

  if (parsed.speedSource === 'GPS' || parsed.speedSource === 'IMU') {
    out.speedSource = parsed.speedSource;
  }

  if (
    typeof parsed.gpsFresh === 'number' ||
    typeof parsed.gpsFresh === 'boolean'
  ) {
    out.gpsFresh = parsed.gpsFresh === 1 || parsed.gpsFresh === true;
  }

  if (typeof parsed.spdLimit === 'number' && Number.isFinite(parsed.spdLimit)) {
    out.spdLimit = Math.max(0, Math.min(140, Math.round(parsed.spdLimit)));
  }

  if (parsed.overspeed !== undefined) {
    out.overspeed = parsed.overspeed === 1 || parsed.overspeed === true;
  }

  if (
    parsed.crashState === 0 ||
    parsed.crashState === 1 ||
    parsed.crashState === 2 ||
    parsed.crashState === 3
  ) {
    out.crashState = parsed.crashState;
  } else if (out.crash !== undefined) {
    out.crashState = out.crash === 1 ? 2 : 0;
  }

  if (typeof parsed.crashSec === 'number' && Number.isFinite(parsed.crashSec)) {
    out.crashSec = Math.max(0, Math.round(parsed.crashSec));
  }

  const setNum = (
    key:
      | 'odo'
      | 'tripA'
      | 'tripB'
      | 'maxSpd'
      | 'avgSpd'
      | 'rideSec'
      | 'dte'
      | 'maxL'
      | 'maxR'
      | 'slope'
      | 'score'
      | 'svcKm'
      | 'minBatt',
    val: unknown,
    decimals = 0
  ) => {
    if (typeof val === 'number' && Number.isFinite(val)) {
      out[key] = decimals > 0 ? Number(val.toFixed(decimals)) : Math.round(val);
    }
  };

  setNum('odo', parsed.odo, 1);
  setNum('tripA', parsed.tripA, 1);
  setNum('tripB', parsed.tripB, 1);
  setNum('maxSpd', parsed.maxSpd);
  setNum('avgSpd', parsed.avgSpd);
  setNum('rideSec', parsed.rideSec);
  setNum('dte', parsed.dte);
  setNum('maxL', parsed.maxL);
  setNum('maxR', parsed.maxR);
  setNum('slope', parsed.slope);
  setNum('score', parsed.score);
  setNum('svcKm', parsed.svcKm);
  setNum('minBatt', parsed.minBatt, 1);

  if (parsed.battWeak !== undefined) {
    out.battWeak = parsed.battWeak === 1 || parsed.battWeak === true;
  }
  if (parsed.unit === 'MPH' || parsed.unit === 'KMH') {
    out.unit = parsed.unit;
  }
  if (
    typeof parsed.autoNight === 'number' ||
    typeof parsed.autoNight === 'boolean'
  ) {
    out.autoNight = parsed.autoNight === 1 || parsed.autoNight === true;
  }

  return Object.keys(out).length > 0 ? out : null;
}

function handleTelemetryNotification(
  error: BleError | null,
  characteristic: Characteristic | null
) {
  const store = useClusterStore.getState();

  if (error) {
    // Ignore benign cancellation errors triggered during manual disconnect
    if (store.connectionStatus === 'connected') {
      store.appendLog('ERR', `Telemetry notify error: ${error.message}`);
    }
    return;
  }

  if (!characteristic?.value) {
    return;
  }

  let decoded = '';
  try {
    decoded = Buffer.from(characteristic.value, 'base64').toString('utf-8');
  } catch (err) {
    store.appendLog(
      'ERR',
      `Base64 decode failed: ${err instanceof Error ? err.message : String(err)}`
    );
    return;
  }

  const telemetry = parseTelemetryPayload(decoded);
  if (!telemetry) {
    store.appendLog('ERR', `Malformed telemetry JSON: ${decoded}`);
    return;
  }

  store.updateTelemetry(telemetry);
  const nowMs = Date.now();
  if (telemetry.crash === 1 || nowMs - lastRxLogMs >= 900) {
    lastRxLogMs = nowMs;
    store.appendLog('RX', decoded.replace(/\0/g, '').trim());
  }
}

async function verifyClusterCharacteristics(device: Device): Promise<boolean> {
  const services = await device.services();
  const targetService = services.find(
    (s) => s.uuid.toLowerCase() === BLE_CONFIG.SERVICE_UUID.toLowerCase()
  );
  if (!targetService) {
    return false;
  }
  const chars = await targetService.characteristics();
  const hasNav = chars.some(
    (c) => c.uuid.toLowerCase() === BLE_CONFIG.NAV_CHAR_UUID.toLowerCase()
  );
  const hasTelem = chars.some(
    (c) => c.uuid.toLowerCase() === BLE_CONFIG.TELEM_CHAR_UUID.toLowerCase()
  );
  return hasNav && hasTelem;
}

export const bleService = {
  initBluetoothStateListener(): () => void {
    if (stateSubscription) {
      stateSubscription.remove();
    }
    stateSubscription = bleManager.onStateChange((state) => {
      const store = useClusterStore.getState();
      const isPoweredOn = state === State.PoweredOn;
      store.setBluetoothDisabledPrompt(!isPoweredOn);
      if (!isPoweredOn && store.connectionStatus !== 'disconnected') {
        store.appendLog('ERR', `Bluetooth adapter state changed: ${state}`);
        bleService.stopScan();
        cleanupSubscriptions();
        activeDevice = null;
        store.resetOnDisconnect();
      }
    }, true);

    return () => {
      if (stateSubscription) {
        stateSubscription.remove();
        stateSubscription = null;
      }
    };
  },

  async ensureBluetoothReady(): Promise<{ ok: boolean; reason?: string }> {
    const store = useClusterStore.getState();

    const permResult = await requestBlePermissions();
    if (!permResult.granted) {
      const msg = `Missing permissions: ${permResult.deniedPermissions.join(', ')}`;
      store.appendLog('ERR', msg);
      return {
        ok: false,
        reason: 'Bluetooth and Location permissions are required.',
      };
    }

    const adapterState = await bleManager.state();
    if (adapterState !== State.PoweredOn) {
      store.setBluetoothDisabledPrompt(true);
      store.appendLog('ERR', `Bluetooth not powered on (state: ${adapterState})`);
      return { ok: false, reason: 'Please enable Bluetooth on your phone.' };
    }

    store.setBluetoothDisabledPrompt(false);
    return { ok: true };
  },

  async startScan(): Promise<{ ok: boolean; reason?: string }> {
    const store = useClusterStore.getState();
    const myEpoch = ++scanEpoch;

    this.stopScanInternal(false);
    store.setScanError(null);

    const ready = await this.ensureBluetoothReady();
    // Abort if user tapped Stop or Close while permissions/state were resolving
    if (myEpoch !== scanEpoch) {
      return { ok: false };
    }
    if (!ready.ok) {
      store.setScanError(ready.reason ?? 'Bluetooth is not ready.');
      return ready;
    }

    scanBuffer.clear();
    scanDirty = false;
    isScanningActive = true;

    store.clearScannedDevices();
    store.setConnectionStatus('scanning');
    store.appendLog('INFO', 'Scanning for BLE peripherals (10s timeout)...');

    // Batch UI updates every 300ms so high BLE advertisement density never lags the JS thread
    scanFlushHandle = setInterval(() => {
      flushScanBuffer();
    }, SCAN_FLUSH_INTERVAL_MS);

    bleManager.startDeviceScan(
      null,
      {
        allowDuplicates: false,
        scanMode: ScanMode.LowLatency,
      },
      (error, device) => {
        if (!isScanningActive || myEpoch !== scanEpoch) {
          return;
        }

        if (error) {
          const formatted = formatScanError(error);
          const currentStore = useClusterStore.getState();
          currentStore.setScanError(formatted);
          currentStore.appendLog('ERR', formatted);
          this.stopScan();
          return;
        }

        if (!device) {
          return;
        }

        const name = device.name ?? device.localName ?? null;
        const rssi = device.rssi ?? null;
        const prev = scanBuffer.get(device.id);

        if (!prev) {
          scanBuffer.set(device.id, { id: device.id, name, rssi });
          scanDirty = true;
          // Immediately surface VisteonCluster as soon as it is spotted
          if ((name ?? '').toLowerCase().includes('visteon')) {
            flushScanBuffer();
          }
          return;
        }

        const resolvedName = name ?? prev.name;
        const nameDiscovered = resolvedName !== prev.name;
        const rssiShifted =
          rssi !== null &&
          (prev.rssi === null || Math.abs(rssi - prev.rssi) >= 6);

        if (nameDiscovered || rssiShifted) {
          scanBuffer.set(device.id, {
            id: device.id,
            name: resolvedName,
            rssi: rssi ?? prev.rssi,
          });
          scanDirty = true;
          if (
            nameDiscovered &&
            (resolvedName ?? '').toLowerCase().includes('visteon')
          ) {
            flushScanBuffer();
          }
        }
      }
    );

    scanTimeoutHandle = setTimeout(() => {
      if (isScanningActive && myEpoch === scanEpoch) {
        flushScanBuffer();
        this.stopScan();
        useClusterStore
          .getState()
          .appendLog('INFO', 'BLE scan stopped (10s timeout).');
      }
    }, BLE_CONFIG.SCAN_TIMEOUT_MS);

    return { ok: true };
  },

  stopScanInternal(incrementEpoch: boolean) {
    if (incrementEpoch) {
      scanEpoch += 1;
    }
    isScanningActive = false;
    clearScanTimers();
    try {
      bleManager.stopDeviceScan();
    } catch {
      // Ignore stopDeviceScan errors if adapter is off
    }
    flushScanBuffer();

    const store = useClusterStore.getState();
    if (store.connectionStatus === 'scanning') {
      store.setConnectionStatus('disconnected');
    }
  },

  stopScan() {
    const wasScanning =
      isScanningActive ||
      useClusterStore.getState().connectionStatus === 'scanning';
    this.stopScanInternal(true);
    if (wasScanning) {
      useClusterStore.getState().appendLog('INFO', 'BLE scan stopped.');
    }
  },

  cancelPendingConnection() {
    connectEpoch += 1;
    const store = useClusterStore.getState();
    if (store.connectionStatus === 'connecting') {
      if (activeDevice) {
        const target = activeDevice;
        activeDevice = null;
        void target.cancelConnection().catch(() => {});
      }
      cleanupSubscriptions();
      store.resetOnDisconnect();
      store.appendLog('INFO', 'Connection attempt cancelled.');
    }
  },

  async connectToDevice(
    deviceId: string
  ): Promise<{ ok: boolean; error?: string }> {
    const store = useClusterStore.getState();
    const myConnectEpoch = ++connectEpoch;

    const wasScanning = isScanningActive;
    this.stopScanInternal(true);
    cleanupSubscriptions();

    if (activeDevice) {
      try {
        await activeDevice.cancelConnection();
      } catch {
        // Ignore stale disconnect errors
      }
      activeDevice = null;
    }

    store.setConnectionStatus('connecting');
    store.appendLog('INFO', `Connecting to ${deviceId}...`);

    // Allow Android BLE stack to finish tearing down LE scan before GATT connect (prevents GATT 133)
    if (wasScanning) {
      await delay(SCAN_TO_CONNECT_SETTLE_MS);
    }

    if (myConnectEpoch !== connectEpoch) {
      return { ok: false, error: 'Connection cancelled.' };
    }

    let device: Device | null = null;
    let lastError: unknown = null;

    // Try up to 2 times to ride over transient Android GATT 133 errors
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      if (myConnectEpoch !== connectEpoch) {
        return { ok: false, error: 'Connection cancelled.' };
      }

      try {
        device = await bleManager.connectToDevice(deviceId, {
          autoConnect: false,
          timeout: CONNECT_TIMEOUT_MS,
          refreshGatt: Platform.OS === 'android' ? 'OnConnected' : undefined,
        });
        break;
      } catch (err) {
        lastError = err;
        try {
          await bleManager.cancelDeviceConnection(deviceId);
        } catch {
          // Ignore cleanup failure
        }
        if (attempt === 1) {
          store.appendLog('INFO', 'Retrying GATT connection...');
          await delay(350);
        }
      }
    }

    if (!device) {
      if (myConnectEpoch === connectEpoch) {
        store.resetOnDisconnect();
      }
      const message =
        lastError instanceof Error ? lastError.message : String(lastError);
      store.appendLog('ERR', `Connection failed: ${message}`);
      return { ok: false, error: message };
    }

    if (myConnectEpoch !== connectEpoch) {
      void device.cancelConnection().catch(() => {});
      return { ok: false, error: 'Connection cancelled.' };
    }

    activeDevice = device;

    try {
      // Register disconnect listener immediately so hardware power-cycling is handled cleanly
      disconnectSubscription = device.onDisconnected(
        (disconnectError, disconnectedDevice) => {
          const currentStore = useClusterStore.getState();
          cleanupSubscriptions();
          activeDevice = null;
          const name =
            disconnectedDevice?.name ?? disconnectedDevice?.id ?? 'device';
          if (disconnectError) {
            currentStore.appendLog(
              'ERR',
              `Disconnected from ${name}: ${disconnectError.message}`
            );
          } else {
            currentStore.appendLog('INFO', `Disconnected from ${name}.`);
          }
          currentStore.resetOnDisconnect();
        }
      );

      let negotiatedMtu: number | null = null;
      currentNegotiatedMtu = 23;
      if (Platform.OS === 'android') {
        try {
          const mtuDevice = await withTimeout(
            device.requestMTU(BLE_CONFIG.MTU_SIZE),
            MTU_TIMEOUT_MS,
            'MTU request'
          );
          negotiatedMtu = mtuDevice.mtu ?? BLE_CONFIG.MTU_SIZE;
          currentNegotiatedMtu = negotiatedMtu;
          store.appendLog('INFO', `Negotiated MTU: ${negotiatedMtu}`);
        } catch (mtuErr) {
          store.appendLog(
            'ERR',
            `MTU request warning: ${
              mtuErr instanceof Error ? mtuErr.message : String(mtuErr)
            }`
          );
        }
      }

      if (myConnectEpoch !== connectEpoch) {
        void device.cancelConnection().catch(() => {});
        return { ok: false, error: 'Connection cancelled.' };
      }

      const discoveredDevice =
        await device.discoverAllServicesAndCharacteristics();
      activeDevice = discoveredDevice;

      const hasClusterService =
        await verifyClusterCharacteristics(discoveredDevice);
      if (!hasClusterService) {
        const msg =
          'Selected device does not expose the VisteonCluster BLE service/characteristics.';
        store.appendLog('ERR', msg);
        cleanupSubscriptions();
        activeDevice = null;
        await discoveredDevice.cancelConnection().catch(() => {});
        store.resetOnDisconnect();
        return { ok: false, error: msg };
      }

      if (Platform.OS === 'android') {
        try {
          await discoveredDevice.requestConnectionPriority(
            ConnectionPriority.High
          );
        } catch {
          // Non-fatal on devices that ignore connection priority requests
        }
      }

      const deviceName =
        discoveredDevice.name ??
        discoveredDevice.localName ??
        BLE_CONFIG.TARGET_DEVICE_NAME;

      store.setConnectedDevice({
        id: discoveredDevice.id,
        name: deviceName,
        mtu: negotiatedMtu,
      });
      store.setConnectionStatus('connected');
      store.appendLog(
        'INFO',
        `Connected to ${deviceName} (${discoveredDevice.id})`
      );

      telemetrySubscription = discoveredDevice.monitorCharacteristicForService(
        BLE_CONFIG.SERVICE_UUID,
        BLE_CONFIG.TELEM_CHAR_UUID,
        handleTelemetryNotification
      );
      store.appendLog('INFO', 'Subscribed to telemetry notifications (1 Hz).');

      // Sync local clock right after connecting (preserve hardware's active speed source)
      const now = new Date();
      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');
      void this.writeRawPayload(`TIME|${hh}:${mm}`);

      return { ok: true };
    } catch (err) {
      cleanupSubscriptions();
      if (activeDevice) {
        await activeDevice.cancelConnection().catch(() => {});
        activeDevice = null;
      }
      store.resetOnDisconnect();
      const message = err instanceof Error ? err.message : String(err);
      store.appendLog('ERR', `Connection setup failed: ${message}`);
      return { ok: false, error: message };
    }
  },

  async disconnect() {
    connectEpoch += 1;
    const store = useClusterStore.getState();
    this.stopScanInternal(true);
    cleanupSubscriptions();

    if (activeDevice) {
      const target = activeDevice;
      activeDevice = null;
      try {
        await target.cancelConnection();
      } catch (err) {
        store.appendLog(
          'ERR',
          `Disconnect error: ${err instanceof Error ? err.message : String(err)}`
        );
      }
    }

    store.resetOnDisconnect();
    store.appendLog('INFO', 'Disconnected by user.');
  },

  async writeRawPayload(payload: string): Promise<boolean> {
    const runWrite = async (): Promise<boolean> => {
      const store = useClusterStore.getState();

      if (store.connectionStatus !== 'connected' || !activeDevice) {
        store.appendLog('ERR', `Write blocked (not connected): ${payload}`);
        return false;
      }

      const payloadBytes = Buffer.byteLength(payload, 'utf-8');
      const base64Payload = Buffer.from(payload, 'utf-8').toString('base64');
      const needsLongWrite = payloadBytes > Math.max(20, currentNegotiatedMtu - 3);

      try {
        if (needsLongWrite) {
          await activeDevice.writeCharacteristicWithResponseForService(
            BLE_CONFIG.SERVICE_UUID,
            BLE_CONFIG.NAV_CHAR_UUID,
            base64Payload
          );
        } else {
          await activeDevice.writeCharacteristicWithoutResponseForService(
            BLE_CONFIG.SERVICE_UUID,
            BLE_CONFIG.NAV_CHAR_UUID,
            base64Payload
          );
        }
      } catch {
        try {
          if (needsLongWrite) {
            await activeDevice.writeCharacteristicWithoutResponseForService(
              BLE_CONFIG.SERVICE_UUID,
              BLE_CONFIG.NAV_CHAR_UUID,
              base64Payload
            );
          } else {
            await activeDevice.writeCharacteristicWithResponseForService(
              BLE_CONFIG.SERVICE_UUID,
              BLE_CONFIG.NAV_CHAR_UUID,
              base64Payload
            );
          }
        } catch (writeErr) {
          store.appendLog(
            'ERR',
            `BLE write failed: ${
              writeErr instanceof Error ? writeErr.message : String(writeErr)
            }`
          );
          return false;
        }
      }

      store.appendLog('TX', payload);
      return true;
    };

    const next = writeQueue.then(runWrite, runWrite);
    writeQueue = next.catch(() => false);
    return next;
  },

  async sendNavCommand(command: NavCommand): Promise<boolean> {
    const myNavEpoch = navTxEpoch;
    const store = useClusterStore.getState();
    const { payload, normalized } = formatNavPayload(command);

    if (store.connectionStatus !== 'connected' || !activeDevice) {
      store.appendLog('ERR', `Write blocked (not connected): ${payload}`);
      return false;
    }

    const ok = await this.writeRawPayload(payload);
    // Do not let a queued stale nav write overwrite state after clearNavigation()
    if (ok && myNavEpoch === navTxEpoch) {
      store.setActiveNav(normalized);
    }
    return ok;
  },

  async clearNavigation(street = 'Standby'): Promise<boolean> {
    navTxEpoch += 1;
    const store = useClusterStore.getState();
    const cleared: NavCommand = {
      direction: 'READY',
      distance: '--',
      street,
    };
    store.setActiveNav(cleared);
    if (store.connectionStatus !== 'connected' || !activeDevice) {
      return false;
    }
    return this.writeRawPayload(`READY|--|${street}`);
  },

  async setBuzzerMuted(muted: boolean): Promise<boolean> {
    const store = useClusterStore.getState();
    store.setBuzzerMuted(muted);
    const payload = muted ? 'BUZZER|0' : 'BUZZER|1';
    if (store.connectionStatus !== 'connected') {
      store.appendLog(
        'INFO',
        `Phone alerts ${muted ? 'muted' : 'unmuted'} (cluster offline).`
      );
      return false;
    }
    const ok = await this.writeRawPayload(payload);
    if (ok) {
      store.appendLog('INFO', `Buzzer ${muted ? 'MUTED' : 'UNMUTED'}.`);
    }
    return ok;
  },

  async setClusterTheme(themeId: ClusterThemeId): Promise<boolean> {
    const store = useClusterStore.getState();
    const ok = await this.writeRawPayload(`THEME|${themeId}`);
    if (ok) {
      store.setActiveTheme(themeId);
    }
    return ok;
  },

  async setClusterDisplayMode(mode: ClusterDisplayMode): Promise<boolean> {
    const store = useClusterStore.getState();
    const ok = await this.writeRawPayload(`MODE|${mode}`);
    if (ok) {
      store.setClusterDisplayMode(mode);
    }
    return ok;
  },

  async setSpeedSource(source: SpeedSourceMode): Promise<boolean> {
    const store = useClusterStore.getState();
    store.setSpeedSourceMode(source);
    if (store.connectionStatus !== 'connected') {
      return false;
    }
    const ok = await this.writeRawPayload(`SPEEDSRC|${source}`);
    if (ok) {
      store.appendLog('INFO', `Speed source set to ${source}.`);
    }
    return ok;
  },

  async sendSpeed(kmh: number): Promise<boolean> {
    const clamped = Math.max(0, Math.min(140, Math.round(kmh)));
    return this.writeRawPayload(`SPEED|${clamped}`);
  },

  async setSpeedLimit(limitKmh: number): Promise<boolean> {
    const store = useClusterStore.getState();
    const normalized = limitKmh <= 0 ? 0 : Math.max(20, Math.min(140, Math.round(limitKmh)));
    store.setSpeedLimitKmh(normalized);
    if (store.connectionStatus !== 'connected') {
      return false;
    }
    const ok = await this.writeRawPayload(`LIMIT|${normalized}`);
    if (ok) {
      store.appendLog(
        'INFO',
        normalized === 0
          ? 'Overspeed limit disabled.'
          : `Overspeed limit set to ${normalized} km/h.`
      );
    }
    return ok;
  },

  async acknowledgeCrash(): Promise<boolean> {
    const store = useClusterStore.getState();
    store.dismissCrashAlert();
    if (store.connectionStatus !== 'connected') {
      return false;
    }
    const ok = await this.writeRawPayload('CRASH|ACK');
    if (ok) {
      store.appendLog('INFO', 'Crash alert acknowledged (CRASH|ACK).');
    }
    return ok;
  },

  async triggerCrashTest(): Promise<boolean> {
    const store = useClusterStore.getState();
    if (store.connectionStatus !== 'connected') {
      store.triggerCrashTest();
      return true;
    }
    const ok = await this.writeRawPayload('CRASH|TEST');
    if (ok) {
      store.appendLog('INFO', 'Hardware crash countdown test triggered.');
    }
    return ok;
  },

  async resetTrip(trip: 'A' | 'B'): Promise<boolean> {
    const store = useClusterStore.getState();
    if (store.connectionStatus !== 'connected') return false;
    const ok = await this.writeRawPayload(`TRIP|RESET|${trip}`);
    if (ok) {
      store.appendLog('INFO', `Trip ${trip} reset requested.`);
    }
    return ok;
  },

  async resetMaxLean(): Promise<boolean> {
    const store = useClusterStore.getState();
    if (store.connectionStatus !== 'connected') return false;
    const ok = await this.writeRawPayload('LEAN|RESET');
    if (ok) {
      store.appendLog('INFO', 'Max lean peaks reset.');
    }
    return ok;
  },

  async resetServiceReminder(): Promise<boolean> {
    const store = useClusterStore.getState();
    if (store.connectionStatus !== 'connected') return false;
    const ok = await this.writeRawPayload('SVC|RESET');
    if (ok) {
      store.appendLog('INFO', 'Service reminder reset (+1000 km).');
    }
    return ok;
  },

  async setTankFullRange(km: number): Promise<boolean> {
    const store = useClusterStore.getState();
    const clamped = Math.max(50, Math.min(600, Math.round(km)));
    store.setTankFullRangeKm(clamped);
    if (store.connectionStatus !== 'connected') return false;
    const ok = await this.writeRawPayload(`TANK|${clamped}`);
    if (ok) {
      store.appendLog('INFO', `Tank full-range calibrated to ${clamped} km.`);
    }
    return ok;
  },

  async setSpeedUnit(unit: SpeedUnit): Promise<boolean> {
    const store = useClusterStore.getState();
    store.setSpeedUnit(unit);
    if (store.connectionStatus !== 'connected') return false;
    const ok = await this.writeRawPayload(`UNIT|${unit}`);
    if (ok) {
      store.appendLog('INFO', `Cluster units set to ${unit}.`);
    }
    return ok;
  },

  async setAutoNightTheme(enabled: boolean): Promise<boolean> {
    const store = useClusterStore.getState();
    store.setAutoNightTheme(enabled);
    if (store.connectionStatus !== 'connected') return false;
    const ok = await this.writeRawPayload(`AUTONIGHT|${enabled ? 1 : 0}`);
    if (ok) {
      store.appendLog('INFO', `Auto Night theme ${enabled ? 'enabled' : 'disabled'}.`);
    }
    return ok;
  },

  async sendClusterCallAlert(callerName: string): Promise<boolean> {
    const clean = callerName.replace(/\|/g, ' ').trim() || 'Incoming Call';
    return this.writeRawPayload(`CALL|${clean}`);
  },

  async sendClusterMessageAlert(sender: string, text: string): Promise<boolean> {
    const s = sender.replace(/\|/g, ' ').trim() || 'Message';
    const t = text.replace(/\|/g, ' ').trim() || 'New notification';
    return this.writeRawPayload(`MSG|${s}|${t}`);
  },

  async startClusterOtaAp(): Promise<boolean> {
    const store = useClusterStore.getState();
    if (store.connectionStatus !== 'connected') return false;
    const ok = await this.writeRawPayload('OTA|AP');
    if (ok) {
      store.appendLog('INFO', 'Cluster entering WiFi OTA AP mode (CharlieF4-OTA).');
    }
    return ok;
  },

  async startClusterOtaSta(ssid: string, password: string): Promise<boolean> {
    const store = useClusterStore.getState();
    if (store.connectionStatus !== 'connected') return false;
    const cleanSsid = ssid.replace(/\|/g, ' ').trim();
    const cleanPass = password.replace(/\|/g, ' ').trim();
    if (!cleanSsid) return false;
    const ok = await this.writeRawPayload(`OTA|STA|${cleanSsid}|${cleanPass}`);
    if (ok) {
      store.appendLog('INFO', `Cluster entering WiFi OTA STA mode (${cleanSsid}).`);
    }
    return ok;
  },
};
