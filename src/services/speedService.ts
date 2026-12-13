import * as Location from 'expo-location';
import { useClusterStore } from '../store/useClusterStore';
import { GeoCoords } from '../types/cluster';
import { bleService } from './bleService';
import {
  calculateDistanceMeters,
  convertMetersPerSecondToKmh,
} from './osrmService';

const KEEPALIVE_INTERVAL_MS = 2500;
const MIN_SPEED_TX_INTERVAL_MS = 900;

let watchSub: Location.LocationSubscription | null = null;
let keepaliveTimer: ReturnType<typeof setInterval> | null = null;
let streamEpoch = 0;
let lastSpeedSent: number | null = null;
let lastSpeedTxMs = 0;
let permissionPromptedForSession = false;
let prevFix: { lat: number; lon: number; ts: number } | null = null;

function stopStreaming() {
  streamEpoch += 1;
  if (watchSub) {
    watchSub.remove();
    watchSub = null;
  }
  if (keepaliveTimer) {
    clearInterval(keepaliveTimer);
    keepaliveTimer = null;
  }
  lastSpeedSent = null;
  lastSpeedTxMs = 0;
  prevFix = null;
}

function maybeSendSpeed(kmh: number, force = false) {
  const store = useClusterStore.getState();
  if (
    store.connectionStatus !== 'connected' ||
    store.speedSourceMode !== 'GPS' ||
    store.isDemoRunning
  ) {
    return;
  }

  const clamped = Math.max(0, Math.min(140, Math.round(kmh)));
  const now = Date.now();
  const changed = lastSpeedSent === null || Math.abs(clamped - lastSpeedSent) >= 1;
  const keepaliveDue = now - lastSpeedTxMs >= KEEPALIVE_INTERVAL_MS;

  if (!force && !changed && !keepaliveDue) {
    return;
  }
  if (!force && now - lastSpeedTxMs < MIN_SPEED_TX_INTERVAL_MS) {
    return;
  }

  lastSpeedSent = clamped;
  lastSpeedTxMs = now;
  void bleService.sendSpeed(clamped);
}

function resolveGpsSpeedKmh(loc: Location.LocationObject): number {
  const nativeKmh = convertMetersPerSecondToKmh(loc.coords.speed);
  const nowMs = loc.timestamp || Date.now();
  const curLat = loc.coords.latitude;
  const curLon = loc.coords.longitude;

  let resolved = nativeKmh;

  if (resolved === null && prevFix) {
    const dtSec = (nowMs - prevFix.ts) / 1000;
    if (dtSec >= 0.4 && dtSec <= 10) {
      const distM = calculateDistanceMeters(
        prevFix.lat,
        prevFix.lon,
        curLat,
        curLon
      );
      if (distM >= 1.5) {
        const estKmh = Math.round((distM / dtSec) * 3.6);
        if (estKmh <= 140) {
          resolved = estKmh;
        }
      } else {
        resolved = 0;
      }
    }
  }

  prevFix = { lat: curLat, lon: curLon, ts: nowMs };
  return resolved ?? 0;
}

async function startStreaming() {
  const myEpoch = ++streamEpoch;

  try {
    let { status } = await Location.getForegroundPermissionsAsync();
    if (status !== 'granted' && !permissionPromptedForSession) {
      permissionPromptedForSession = true;
      const req = await Location.requestForegroundPermissionsAsync();
      status = req.status;
    }

    if (myEpoch !== streamEpoch) {
      return;
    }

    if (status !== 'granted') {
      useClusterStore
        .getState()
        .appendLog('ERR', 'Location permission denied; GPS speed stream inactive.');
      return;
    }

    try {
      const initial = await Location.getLastKnownPositionAsync();
      if (initial && myEpoch === streamEpoch) {
        const kmh = convertMetersPerSecondToKmh(initial.coords.speed) ?? 0;
        prevFix = {
          lat: initial.coords.latitude,
          lon: initial.coords.longitude,
          ts: initial.timestamp || Date.now(),
        };
        const store = useClusterStore.getState();
        store.setLiveGpsSpeedKmh(kmh);
        store.setLastGpsCoords({
          lat: initial.coords.latitude,
          lon: initial.coords.longitude,
          updatedAt: Date.now(),
        });
        maybeSendSpeed(kmh, true);
      }
    } catch {
      // Non-fatal if no cached fix exists yet
    }

    if (myEpoch !== streamEpoch) {
      return;
    }

    const sub = await Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.BestForNavigation,
        timeInterval: 1000,
        distanceInterval: 1,
      },
      (loc) => {
        if (myEpoch !== streamEpoch) {
          return;
        }
        const kmh = resolveGpsSpeedKmh(loc);
        const store = useClusterStore.getState();
        store.setLiveGpsSpeedKmh(kmh);
        store.setLastGpsCoords({
          lat: loc.coords.latitude,
          lon: loc.coords.longitude,
          updatedAt: Date.now(),
        });
        maybeSendSpeed(kmh, false);
      }
    );

    if (myEpoch !== streamEpoch) {
      sub.remove();
      return;
    }

    watchSub = sub;
    keepaliveTimer = setInterval(() => {
      if (myEpoch !== streamEpoch) {
        return;
      }
      const speed = useClusterStore.getState().liveGpsSpeedKmh ?? 0;
      maybeSendSpeed(speed, false);
    }, KEEPALIVE_INTERVAL_MS);

    useClusterStore
      .getState()
      .appendLog('INFO', 'GPS live speed stream started (1 Hz + keepalive).');
  } catch (err) {
    if (myEpoch === streamEpoch) {
      useClusterStore
        .getState()
        .appendLog(
          'ERR',
          `GPS speed stream error: ${err instanceof Error ? err.message : String(err)}`
        );
    }
  }
}

export function initSpeedStreamer(): () => void {
  let prevShouldRun = false;

  const syncState = () => {
    const state = useClusterStore.getState();
    const shouldRun =
      state.connectionStatus === 'connected' && state.speedSourceMode === 'GPS';

    if (state.connectionStatus === 'disconnected') {
      permissionPromptedForSession = false;
    }

    if (shouldRun === prevShouldRun) {
      return;
    }
    prevShouldRun = shouldRun;

    stopStreaming();
    if (shouldRun) {
      void startStreaming();
    } else {
      useClusterStore.getState().setLiveGpsSpeedKmh(null);
    }
  };

  syncState();
  const unsubscribe = useClusterStore.subscribe(syncState);

  return () => {
    unsubscribe();
    stopStreaming();
  };
}

export async function getLatestEmergencyCoords(): Promise<GeoCoords | null> {
  const cached = useClusterStore.getState().lastGpsCoords;
  if (cached && Date.now() - cached.updatedAt < 30_000) {
    return cached;
  }

  try {
    const { status } = await Location.getForegroundPermissionsAsync();
    if (status !== 'granted') {
      return cached;
    }
    const pos = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });
    const fresh: GeoCoords = {
      lat: pos.coords.latitude,
      lon: pos.coords.longitude,
      updatedAt: Date.now(),
    };
    useClusterStore.getState().setLastGpsCoords(fresh);
    return fresh;
  } catch {
    return cached;
  }
}
