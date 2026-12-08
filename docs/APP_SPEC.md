# Technical Specification & Implementation Guide for AI Agent (Antigravity)

This document defines the exact architecture, BLE GATT contract, UI layout, state management, and acceptance criteria required to implement the **Visteon Digital Cluster Companion App**. Follow every UUID, payload format, and permission rule strictly so the app integrates seamlessly with the existing ESP32-S3 firmware.

---

## 1. System Architecture

```text
+-----------------------------------+          BLE 5.0 GATT          +------------------------------------+
|   React Native Android App        |                                |   ESP32-S3 N16R8 Digital Cluster   |
|                                   |  Write (UTF-8 -> Base64)       |                                    |
|  - Dashboard (Fuel/Batt/Lean)     | -----------------------------> |  - 3.5" Touch TFT (TFT_eSPI)       |
|  - Navigation (Demo / OSRM / Man) |   UUID: beb5483e...            |  - ADC1 Fuel Pot (0-100%)          |
|  - Crash Alert Modal + Vibration  |                                |  - ADC1 3S Battery (9.0V-12.6V)    |
|  - BLE Packet Diagnostics Log     |  Notify (Base64 -> JSON)       |  - MPU6050 Lean Angle & Impact     |
|                                   | <----------------------------- |  - Buzzer & Tactile Mode Button    |
+-----------------------------------+   UUID: 1c95d5e3... (1 Hz)     +------------------------------------+
```

---

## 2. BLE GATT Protocol Specification (Strict Contract)

Define these constants in `src/constants/ble.ts`. Do **not** change any UUID or device name.

* **Target Peripheral Name:** `VisteonCluster`
* **Primary Service UUID:** `4fafc201-1fb5-459e-8fcc-c5c9c331914b`
* **Navigation Characteristic UUID (Write / WriteWithoutResponse):** `beb5483e-36e1-4688-b7f5-ea07361b26a8`
* **Telemetry Characteristic UUID (Read / Notify):** `1c95d5e3-d8f7-413a-bf3d-7a2e5d7be87e`

### 2.1 Encoding Rules (`react-native-ble-plx`)

`react-native-ble-plx` requires all characteristic reads, writes, and notifications to be **Base64-encoded strings**.

* Use `Buffer.from(utf8String, 'utf-8').toString('base64')` before writing.
* Use `Buffer.from(base64Value, 'base64').toString('utf-8')` when decoding notifications.
* After connecting to the device, request an MTU of `185` (`device.requestMTU(185)`) on Android before discovering services and subscribing to notifications, so JSON telemetry packets are never truncated at the default 20-byte BLE limit.

### 2.2 Outgoing Payload: Phone → ESP32 (Navigation)

Pipe-delimited plain UTF-8 string:

```text
DIRECTION|DISTANCE|STREET
```

**Allowed `DIRECTION` values (uppercase):**

* `LEFT` — renders Left Arrow on TFT
* `RIGHT` — renders Right Arrow on TFT
* `STRAIGHT` — renders Straight/Up Arrow on TFT
* `ARRIVED` — renders Green Arrival Circle on TFT
* `READY` — clears navigation to idle state

**Constraints:**

* Truncate `STREET` to max 18 characters before sending so it fits cleanly on the cluster UI.
* Examples:
  * `STRAIGHT|400m|NH116 Highway`
  * `LEFT|120m|College Road`
  * `RIGHT|50m|Visteon Gate 2`
  * `ARRIVED|0m|Visteon Office`

### 2.3 Incoming Payload: ESP32 → Phone (Telemetry)

JSON object notified every `1000ms` via `TELEM_CHAR_UUID`:

```json
{
  "fuel": 72,
  "batt": 11.8,
  "battPct": 78,
  "lean": 4,
  "crash": 0
}
```

**Field Definitions:**

* `fuel` (`number`, 0–100): Fuel level percentage. Warning state if `< 15`.
* `batt` (`number`, float): Battery pack voltage (e.g., `11.8` V).
* `battPct` (`number`, 0–100): Battery state-of-charge percentage. Warning state if `< 20`.
* `lean` (`number`, integer degrees, -90 to +90): Roll/lean angle from MPU6050.
* `crash` (`0 | 1`): `1` indicates tilt > 55 deg or impact > 2.5G detected on hardware.

Wrap `JSON.parse()` in a `try/catch` block so partial or malformed packets never crash the app; log parse errors to the diagnostics buffer instead.

---

## 3. Native Android Configuration & Permissions

Configure `app.json` for Expo Prebuild with `@config-plugins/react-native-ble-plx`:

```json
{
  "expo": {
    "name": "Visteon Cluster",
    "slug": "visteon-cluster-app",
    "android": {
      "package": "com.visteon.digitalcluster",
      "permissions": [
        "android.permission.BLUETOOTH",
        "android.permission.BLUETOOTH_ADMIN",
        "android.permission.BLUETOOTH_SCAN",
        "android.permission.BLUETOOTH_CONNECT",
        "android.permission.ACCESS_FINE_LOCATION",
        "android.permission.ACCESS_COARSE_LOCATION",
        "android.permission.VIBRATE"
      ]
    },
    "plugins": [
      [
        "@config-plugins/react-native-ble-plx",
        {
          "isBackgroundEnabled": false,
          "modes": ["central"],
          "bluetoothAlwaysPermission": "Allow Visteon Cluster to connect to your instrument cluster via Bluetooth."
        }
      ]
    ]
  }
}
```

### Runtime Permission Logic (`src/services/permissions.ts`)

* Check `Platform.Version`:
  * If Android API `>= 31` (Android 12+): request `BLUETOOTH_SCAN`, `BLUETOOTH_CONNECT`, and `ACCESS_FINE_LOCATION` using `PermissionsAndroid.requestMultiple()`.
  * If Android API `< 31`: request `ACCESS_FINE_LOCATION`.
* Verify Bluetooth adapter state (`bleManager.state() === State.PoweredOn`). If powered off, show an inline prompt asking the user to enable Bluetooth.

---

## 4. State Management (`src/store/useClusterStore.ts`)

Use a single **Zustand** store containing:

```ts
export type ConnectionStatus = 'disconnected' | 'scanning' | 'connecting' | 'connected';
export type NavDirection = 'LEFT' | 'RIGHT' | 'STRAIGHT' | 'ARRIVED' | 'READY';

export interface TelemetryData {
  fuel: number;
  batt: number;
  battPct: number;
  lean: number;
  crash: 0 | 1;
  lastUpdated: number | null;
}

export interface NavCommand {
  direction: NavDirection;
  distance: string;
  street: string;
}

export interface LogEntry {
  id: string;
  timestamp: string;
  type: 'TX' | 'RX' | 'INFO' | 'ERR';
  message: string;
}
```

Store state & actions:

* `connectionStatus: ConnectionStatus`
* `connectedDevice: { id: string; name: string } | null`
* `scannedDevices: Array<{ id: string; name: string | null; rssi: number | null }>`
* `telemetry: TelemetryData`
* `activeNav: NavCommand`
* `isDemoRunning: boolean`
* `crashDismissedAt: number | null`
* `logs: LogEntry[]` (capped at last 50 entries)
* Actions to update connection state, telemetry, active nav, append logs, and reset on disconnect.

---

## 5. UI/UX & Screen Specifications

### Theme (Automotive Cockpit Dark Mode)

* Background: `#0B0F14`
* Surface / Card: `#141B24` with `#1F2A38` 1px border, `16px` border radius
* Primary Accent: `#00E5FF` (Cyan)
* Healthy / Connected: `#00E676` (Green)
* Warning: `#FFB300` (Amber)
* Critical / Crash / Low Fuel: `#FF3B30` (Red)
* Text Primary: `#F4F7FA`, Text Secondary: `#8B9BB4`

### Top Persistent Status Header (All Screens)

* App title: **VISTEON CLUSTER**
* Interactive connection pill button:
  * Disconnected: Orange dot + `Connect` (opens `DeviceScanModal`)
  * Connected: Green dot + `VisteonCluster` (tap to disconnect or view info)

### Screen 1: Dashboard (`DashboardScreen.tsx`)

1. **Active Navigation Banner Card:** Shows current `NavArrow` SVG, `direction`, `distance`, and `street` synced with the cluster.
2. **Primary Gauges Row (2-column grid):**
   * **Fuel Gauge Card:** SVG circular arc or segmented bar (`0–100%`), turns Red with `LOW FUEL` badge if `< 15%`.
   * **Battery Card:** Shows `11.8 V` prominently, battery progress bar (`0–100%`), turns Red with `LOW BATT` badge if `< 20%`.
3. **Vehicle Dynamics Card (MPU6050):**
   * Visual horizon/tilt bar rotating dynamically according to `telemetry.lean` degrees.
   * Numeric readout: `Lean: +12°` and status pill (`NORMAL` vs `TILT ALERT`).
4. **Crash Alert Modal (`CrashAlertModal.tsx`):**
   * Automatically triggers when `telemetry.crash === 1`.
   * Triggers `Vibration.vibrate([0, 400, 200, 400])`.
   * Full-screen red warning with `TILT / IMPACT DETECTED` and an `Acknowledge` button (Note: hardware alert is dismissed via physical cluster button; acknowledging on phone silences the modal until `crash` returns to `0` and triggers again).

### Screen 2: Navigation (`NavigationScreen.tsx`)

Divide into 3 clean sections (or segmented mode switcher):

1. **Auto-Simulation Demo Mode (Default / Top Card):**
   * Single primary toggle button: **Start Demo Route** / **Stop Demo**.
   * Sends a step every `4000ms` from `src/constants/demoRoute.ts`:
     1. `STRAIGHT|500m|Haldia Link Rd`
     2. `LEFT|200m|Durgachak More`
     3. `STRAIGHT|350m|NH116 Highway`
     4. `RIGHT|100m|City Centre Rd`
     5. `LEFT|40m|Visteon Campus`
     6. `ARRIVED|0m|Visteon Office`
   * Highlights the active step in a vertical timeline list.
2. **Live GPS + OSRM Route Mode:**
   * Destination input field (text search via Nominatim `https://nominatim.openstreetmap.org/search?format=json&q=...` or preset destination buttons).
   * Fetches route steps from OSRM:
     `https://router.project-osrm.org/route/v1/driving/{startLon},{startLat};{endLon},{endLat}?steps=true&overview=false`
   * Maps OSRM `maneuver.modifier` (`left`, `slight left`, `sharp left` → `LEFT`; `right`, `slight right`, `sharp right` → `RIGHT`; `arrive` → `ARRIVED`; default → `STRAIGHT`).
   * Uses `expo-location` `watchPositionAsync` to calculate distance to the upcoming maneuver waypoint and automatically push updated `DIRECTION|DISTANCE|STREET` packets every 3 seconds or whenever the distance changes by > 20m.
3. **Manual Quick-Send Controls:**
   * Four large tap buttons: `LEFT`, `STRAIGHT`, `RIGHT`, `ARRIVED`.
   * Two compact inputs for `Distance` (e.g., `120m`) and `Street` (e.g., `MG Road`) + **Send Now** button.

### Screen 3: Diagnostics (`DiagnosticsScreen.tsx`)

* Connection metadata card (Device ID, MTU status, last telemetry timestamp).
* Action buttons: **Clear Logs**, **Send Test Beep (`READY|--|Connected`)**.
* Scrollable monospace terminal list showing color-coded `TX` (cyan), `RX` (green), `INFO` (grey), and `ERR` (red) packets with `HH:MM:SS` timestamps.

---

## 6. Error Handling & Resilience Requirements

* **Singleton BLE Manager:** Instantiate `new BleManager()` once in `bleService.ts`—never inside a React component.
* **Disconnect Listener:** Register `device.onDisconnected()` immediately upon connection so power-cycling the ESP32 cleanly updates UI status to `disconnected`, stops active demo timers, and clears stale subscriptions.
* **Write Safety:** Prevent writing if `connectionStatus !== 'connected'`. Use `writeCharacteristicWithoutResponseForService` first, falling back to `writeCharacteristicWithResponseForService` if needed.
* **Scan Timeout:** Automatically stop BLE scanning after `10 seconds` to preserve phone battery. Prioritize displaying devices whose name includes `Visteon` at the top of `DeviceScanModal`.

---

## 7. Implementation Order & Acceptance Criteria

Build in this exact order:

1. Initialize Expo TypeScript project, install dependencies, configure `app.json` plugins.
2. Implement `constants/ble.ts`, `types/cluster.ts`, `store/useClusterStore.ts`.
3. Implement `services/permissions.ts`, `services/bleService.ts`, `services/osrmService.ts`.
4. Build reusable SVG components (`GaugeCard`, `LeanIndicator`, `NavArrow`, `CrashAlertModal`, `DeviceScanModal`).
5. Build all 3 screens and wire up bottom tab navigation in `App.tsx`.
6. Verify TypeScript compilation (`npx tsc --noEmit`) with zero errors.

**Done Definition:**

* Zero TypeScript errors.
* Clean `npx expo prebuild --platform android` execution.
* App scans, requests MTU 185, connects to `VisteonCluster`, receives and parses 1 Hz JSON telemetry without crashes, and writes pipe-delimited navigation commands that update the ESP32-S3 display immediately.
