# Charlie F4 (`VisteonCluster`) — Complete Project Architecture & Mapping Documentation

**App Name:** `Charlie F4` (`com.visteon.digitalcluster`)  
**Target Hardware:** ESP32-S3 N16R8 Digital Instrument Cluster (`VisteonCluster`)  
**Platform:** Android (Expo SDK 58 Prebuild / Native Android Build — React Native `0.88.1`, TypeScript)

---

## 1. System Architecture Diagram

```mermaid
flowchart LR
    subgraph Phone["Android Phone — Charlie F4 App"]
        UI["UI Layer (Screens & Modals)"]
        Store["Zustand Store (useClusterStore)"]
        BLE["BLE Service (bleService.ts)"]
        Map["Map Projection (mapUtils.ts)"]
        OSRM["Routing Client (osrmService.ts)"]
        Perm["Permissions (permissions.ts)"]
    end

    subgraph Cloud["Public Routing APIs (Optional Live GPS Mode)"]
        Nom["Nominatim Geocoding API"]
        OsrmAPI["OSRM Driving Route API"]
    end

    subgraph Hardware["ESP32-S3 Digital Cluster"]
        Gatt["BLE 5.0 GATT Server (VisteonCluster)"]
        TFT["3.5 inch TFT Display (TFT_eSPI)"]
        Sensors["ADC1 Fuel / 3S Batt / MPU6050 / Speed"]
        Buzzer["Buzzer & Mode Button"]
    end

    UI <--> Store
    UI --> BLE
    UI --> OSRM
    OSRM <--> Nom
    OSRM <--> OsrmAPI
    OSRM --> Map
    Map --> BLE
    Perm --> BLE
    BLE -- "TX Write UTF-8 Base64 (NAV_CHAR_UUID)" --> Gatt
    Gatt -- "RX Notify 1 Hz JSON Base64 (TELEM_CHAR_UUID)" --> BLE
    BLE --> Store
    Gatt --> TFT
    Sensors --> Gatt
    Gatt --> Buzzer
```

---

## 2. Complete Project Structure

```text
Charlie F4/
├── App.tsx                                 # Root layout, SafeAreaInsets bottom tabs, modals, BT listener
├── index.ts                                # Expo app entry point
├── app.json                                # Expo config: Charlie F4 name, Android permissions, plugins
├── package.json                            # Dependencies & scripts (visteon-cluster-app)
├── tsconfig.json                           # TypeScript strict configuration
├── AGENTS.md                               # Expo/React Native agent guidelines
├── README.md                               # Project overview & setup instructions
├── docs/
│   ├── APP_SPEC.md                         # Original technical & BLE GATT specification
│   └── PROJECT_ARCHITECTURE.md             # This complete architecture & mapping document
├── plugins/
│   └── withWindowsCmakePath.js             # Expo CNG plugin fixing Windows 260-char CMake MAX_PATH
├── assets/
│   ├── icon.png                            # 1024x1024 full-bleed Charlie F4 launcher icon
│   ├── android-icon-foreground.png         # 1024x1024 adaptive icon foreground (68% safe zone)
│   ├── android-icon-background.png         # 1024x1024 solid #091016 adaptive icon background
│   ├── android-icon-monochrome.png         # 1024x1024 monochrome adaptive icon
│   ├── splash-icon.png                     # 512x512 splash emblem
│   ├── header-logo.png                     # 128x128 logo rendered in StatusHeader
│   └── favicon.png                         # 48x48 web favicon
├── android/                                # Generated native Android project (via expo prebuild)
│   └── app/build/outputs/apk/release/
│       └── app-release.apk                 # Standalone signed Release APK (arm64-v8a)
└── src/
    ├── constants/
    │   ├── ble.ts                          # BLE_CONFIG UUIDs, MTU 512, MAP_BOUNDS (X/Y/points/speed)
    │   ├── demoRoute.ts                    # 6-step DEMO_ROUTE_STEPS + SAMPLE_MAP_POINTS
    │   └── theme.ts                        # Automotive Cockpit Dark Mode palette & radii
    ├── types/
    │   └── cluster.ts                      # TelemetryData, NavCommand, MapPoint, LogEntry, ConnectionStatus
    ├── store/
    │   └── useClusterStore.ts              # Global Zustand state & actions (50-entry log ring)
    ├── services/
    │   ├── bleService.ts                   # Singleton BleManager, LowLatency scan, MTU, RX/TX, retry
    │   ├── mapUtils.ts                     # GPS-to-TFT coordinate projection, clamping, MAP formatter
    │   ├── osrmService.ts                  # Nominatim destination search & OSRM GeoJSON route fetcher
    │   └── permissions.ts                  # Android 12+ (API >= 31) & legacy runtime BLE permissions
    ├── components/
    │   ├── StatusHeader.tsx                # Top persistent header (Charlie F4 logo + BLE status pill)
    │   ├── DeviceScanModal.tsx             # BLE scan sheet (Visteon priority, unnamed toggle, errors)
    │   ├── CrashAlertModal.tsx             # Full-screen red impact/tilt modal + Vibration pattern
    │   ├── NavArrow.tsx                    # SVG arrows (LEFT, RIGHT, STRAIGHT, ARRIVED, INFO, READY)
    │   ├── ClusterMapPreview.tsx           # SVG TFT route canvas (24..238 x 52..240) + tap-to-plot
    │   ├── GaugeCard.tsx                   # SVG 270-deg Fuel arc & 3S Battery voltage/SOC card
    │   └── LeanIndicator.tsx               # SVG rotating MPU6050 roll/lean horizon & alert badge
    └── screens/
        ├── DashboardScreen.tsx             # Active Nav + Map preview, Speed card, Fuel/Batt, Lean
        ├── NavigationScreen.tsx            # Demo Mode, Live GPS + OSRM Mode, Manual & MAP Builder
        └── DiagnosticsScreen.tsx           # BLE metadata, Test Beep, Clear Logs, RX/TX terminal
```

---

## 3. Module Dependency & File Mapping

```mermaid
flowchart TD
    App["App.tsx (SafeAreaProvider + MainLayout + BottomTabs)"]
    Header["StatusHeader.tsx"]
    ScanModal["DeviceScanModal.tsx"]
    CrashModal["CrashAlertModal.tsx"]

    Dash["DashboardScreen.tsx"]
    Nav["NavigationScreen.tsx"]
    Diag["DiagnosticsScreen.tsx"]

    MapPrev["ClusterMapPreview.tsx"]
    NavArrow["NavArrow.tsx"]
    Gauge["GaugeCard.tsx"]
    Lean["LeanIndicator.tsx"]

    Store["useClusterStore.ts"]
    BleSvc["bleService.ts"]
    MapUtil["mapUtils.ts"]
    OsrmSvc["osrmService.ts"]
    PermSvc["permissions.ts"]
    BleConst["constants/ble.ts"]
    DemoConst["constants/demoRoute.ts"]
    Types["types/cluster.ts"]

    App --> Header
    App --> ScanModal
    App --> CrashModal
    App --> Dash
    App --> Nav
    App --> Diag

    Dash --> NavArrow
    Dash --> MapPrev
    Dash --> Gauge
    Dash --> Lean

    Nav --> NavArrow
    Nav --> MapPrev
    Nav --> DemoConst
    Nav --> OsrmSvc
    Nav --> MapUtil
    Nav --> BleSvc

    Diag --> BleSvc
    Header --> BleSvc
    ScanModal --> BleSvc

    BleSvc --> PermSvc
    BleSvc --> MapUtil
    BleSvc --> BleConst
    BleSvc --> Store

    MapUtil --> BleConst
    MapUtil --> Types
    Store --> Types
```

### File-to-Responsibility Table

| Layer | File | Key Exports / Responsibilities |
| :--- | :--- | :--- |
| **Root** | `App.tsx` | Initializes `bleService.initBluetoothStateListener()`, wraps app in `SafeAreaProvider`, computes `bottomInset` via `useSafeAreaInsets()` so bottom tabs clear Android gesture/nav bars, renders `StatusHeader`, `NavigationContainer`, `DeviceScanModal`, and `CrashAlertModal`. |
| **Config** | `app.json` | Defines `Charlie F4` metadata, `com.visteon.digitalcluster`, adaptive icon assets, Android BLE/Location/Vibrate permissions, and Expo plugins (`react-native-ble-plx`, `expo-location`, `./plugins/withWindowsCmakePath`). |
| **Build Plugin** | `plugins/withWindowsCmakePath.js` | Injects `buildStagingDirectory file("C:/visteon_cxx")` and `-DCMAKE_OBJECT_PATH_MAX=200` into `android/app/build.gradle` on Windows (`win32`) to prevent Ninja 260-char `MAX_PATH` failures. |
| **Constants** | `src/constants/ble.ts` | `BLE_CONFIG` (`TARGET_DEVICE_NAME`, UUIDs, `MTU_SIZE = 512`, `SCAN_TIMEOUT_MS = 10000`, `MAX_STREET_LENGTH = 18`) and `MAP_BOUNDS` (`X: 24–238`, `Y: 52–240`, `MAX_POINTS = 24`, `SPEED: 0–140`). |
| **Constants** | `src/constants/demoRoute.ts` | `DEMO_INTERVAL_MS = 4000`, `SAMPLE_MAP_POINTS`, and 6-step `DEMO_ROUTE_STEPS` with coordinates and speed. |
| **Constants** | `src/constants/theme.ts` | `THEME` colors (`#0B0F14` background, `#141B24` surface, `#00E5FF` cyan accent, `#00E676` green, `#FFB300` amber, `#FF3B30` red). |
| **Types** | `src/types/cluster.ts` | `ConnectionStatus`, `NavDirection`, `MapPoint`, `TelemetryData`, `NavCommand`, `LogEntry`, `ScannedDevice`, `ConnectedDeviceInfo`. |
| **State** | `src/store/useClusterStore.ts` | `useClusterStore` managing connection status, `Visteon`-prioritized `scannedDevices`, `telemetry`, `activeNav`, `isDemoRunning`, `crashDismissedAt`, `bluetoothDisabledPrompt`, and 50-entry `logs`. |
| **BLE** | `src/services/bleService.ts` | Singleton `BleManager`, `LowLatency` scanning with `300ms` buffered UI updates, `180ms` scan-stop settle, GATT retry, `requestMTU(512)` with `3s` timeout, service verification, `1 Hz` telemetry JSON parser, and smart short/long BLE writes. |
| **Projection** | `src/services/mapUtils.ts` | `clampMapPoint`, `normalizeMapPoints`, `projectGeoRouteToClusterMap`, `parseMapPointsString`, `serializeMapPoints`, and `formatNavPayload`. |
| **Routing** | `src/services/osrmService.ts` | `searchDestination` (Nominatim), `fetchOsrmRoute` (OSRM GeoJSON + steps), `mapOsrmManeuverToDirection`, `calculateDistanceMeters`, `formatDistanceLabel`, `convertMetersPerSecondToKmh`. |
| **Permissions** | `src/services/permissions.ts` | `requestBlePermissions` checking `PermissionsAndroid.check()` before requesting `BLUETOOTH_SCAN`, `BLUETOOTH_CONNECT`, `ACCESS_FINE_LOCATION` (API >= 31) or `ACCESS_FINE_LOCATION` (API < 31). |

---

## 4. BLE GATT Protocol & Connection Lifecycle

### 4.1 GATT Contract (`src/constants/ble.ts`)

| Parameter | Value |
| :--- | :--- |
| **Peripheral Name** | `VisteonCluster` |
| **Primary Service UUID** | `4fafc201-1fb5-459e-8fcc-c5c9c331914b` |
| **Navigation Characteristic (TX)** | `beb5483e-36e1-4688-b7f5-ea07361b26a8` (Write / WriteWithoutResponse) |
| **Telemetry Characteristic (RX)** | `1c95d5e3-d8f7-413a-bf3d-7a2e5d7be87e` (Read / Notify, `1 Hz`) |
| **Requested MTU (Android)** | `512` bytes (accommodates 24-point `MAP` payloads) |
| **Encoding** | UTF-8 converted to/from Base64 via `buffer` |

### 4.2 BLE Connection State Machine

```mermaid
stateDiagram-v2
    [*] --> disconnected
    disconnected --> scanning : "startScan() / LowLatency + 10s timer"
    scanning --> disconnected : "stopScan() / 10s timeout / scan error"
    scanning --> connecting : "User taps peripheral (180ms settle)"
    connecting --> connected : "MTU(512) + discover + verify UUIDs + monitor"
    connecting --> disconnected : "10s timeout / retry failed / user cancelled"
    connected --> disconnected : "disconnect() / onDisconnected() / BT off"
```

### 4.3 BLE Connection & Telemetry Sequence

```mermaid
sequenceDiagram
    participant User
    participant Modal as DeviceScanModal
    participant BLE as bleService
    participant ESP as ESP32-S3 (VisteonCluster)

    User->>Modal: Tap "Connect"
    Modal->>BLE: startScan() [ScanMode.LowLatency]
    loop Every 300ms (or instant on "Visteon")
        ESP-->>BLE: Advertisement Packet
        BLE-->>Modal: Flush sorted ScannedDevice[]
    end
    User->>Modal: Tap "VisteonCluster"
    BLE->>BLE: stopScan() + 180ms settle delay
    BLE->>ESP: connectToDevice(timeout=10s, refreshGatt=OnConnected)
    BLE->>ESP: requestMTU(512) [3s timeout guard]
    BLE->>ESP: discoverAllServicesAndCharacteristics()
    BLE->>BLE: Verify SERVICE_UUID + NAV_CHAR + TELEM_CHAR
    BLE->>ESP: requestConnectionPriority(High)
    BLE->>ESP: monitorCharacteristicForService(TELEM_CHAR_UUID)
    loop Every 1000ms (1 Hz)
        ESP-->>BLE: Base64 JSON {fuel, batt, battPct, lean, crash, speed?}
        BLE->>BLE: Strip NUL bytes + JSON.parse() try/catch
    end
```

### 4.4 Incoming Telemetry JSON (`TELEM_CHAR_UUID`)

```json
{
  "fuel": 72,
  "batt": 11.8,
  "battPct": 78,
  "lean": 4,
  "crash": 0,
  "speed": 36
}
```

- `fuel`: `0–100` % (`< 15` triggers `LOW FUEL` badge).
- `batt` / `battPct`: 3S pack voltage (`9.0V–12.6V`) and `0–100` % (`< 20` triggers `LOW BATT` badge).
- `lean`: `-90` to `+90` degrees (`|lean| > 45` or `crash === 1` triggers `TILT ALERT`).
- `crash`: `0 | 1` (`1` opens `CrashAlertModal` with `Vibration.vibrate([0, 400, 200, 400])` until acknowledged and hardware returns to `0`).
- `speed` *(optional)*: Parsed from `speed`, `spd`, `kmh`, or `vel` (`number` or numeric `string`) and displayed on the **VEHICLE SPEED** card on `DashboardScreen`.

---

## 5. GPS-to-TFT Map Coordinate Projection (`src/services/mapUtils.ts`)

The ESP32-S3 TFT map widget renders route polylines inside a fixed pixel box: `X ∈ [24, 238]` and `Y ∈ [52, 240]` with at most `24` points.

### 5.1 Projection Pipeline Diagram

```mermaid
flowchart LR
    Geo["OSRM GeoJSON [lon, lat][]"] --> Slice["Trim Route Ahead of Live GPS (x0,y0)"]
    Slice --> Sample["Uniformly Downsample <= 24 Points"]
    Sample --> Aspect["Scale Longitude by cos(avgLat)"]
    Aspect --> Fit["Aspect-Preserving Fit into Box (32..230 x 60..232)"]
    Fit --> InvertY["Invert Y Axis (North -> Smaller Y)"]
    InvertY --> Clamp["Round & Clamp X [24..238], Y [52..240]"]
    Clamp --> Dedup["Deduplicate Adjacent Equal Pixels"]
    Dedup --> Format["Format UTF-8 Payload -> BLE Write"]
```

### 5.2 Outgoing Payload Formats (`NAV_CHAR_UUID`)

1. **With Route Polyline (`MAP`):**
   ```text
   MAP|x0,y0;x1,y1;x2,y2...|DIRECTION|DISTANCE|STREET|SPEED
   ```
   Example:
   ```text
   MAP|40,210;85,175;135,140;175,95;215,65|LEFT|320m|City Link|36
   ```
2. **Without Route Points (with optional speed):**
   ```text
   DIRECTION|DISTANCE|STREET|SPEED
   ```
3. **Idle / Clear Cluster State (on Stop GPS, Stop Demo, or Test Beep):**
   ```text
   READY|--|Standby
   READY|--|Connected
   ```

- **Allowed `DIRECTION` values:** `LEFT`, `RIGHT`, `STRAIGHT`, `ARRIVED`, `INFO`, `READY`.
- **Street constraint:** Truncated to max `18` characters (`|` stripped).
- **Speed constraint:** Clamped to integer `0–140` `km/h` when present.
- **Long Write protection:** If UTF-8 payload byte length `> negotiatedMtu - 3`, `bleService.sendNavCommand()` automatically uses `writeCharacteristicWithResponseForService` (Android BLE Long Write).

---

## 6. Navigation Modes Architecture (`NavigationScreen.tsx`)

```mermaid
flowchart TD
    NavScreen["NavigationScreen.tsx"]
    Demo["1. Auto-Simulation Demo Mode"]
    GPS["2. Live GPS + OSRM Mode"]
    Manual["3. Manual Quick-Send & MAP Builder"]

    NavScreen --> Demo
    NavScreen --> GPS
    NavScreen --> Manual

    Demo -- "4000ms Interval" --> DemoSteps["DEMO_ROUTE_STEPS (6 steps + MAP + speed)"]
    Demo -- "Stop Demo" --> ClearCluster["Send READY|--|Standby"]

    GPS -- "Search" --> Nom["Nominatim Geocoder"]
    Nom -- "Select Dest" --> Route["OSRM Route (steps + GeoJSON)"]
    Route --> Watch["expo-location watchPositionAsync (1s / 5m)"]
    Watch -- "3s timer or >20m delta" --> Proj["projectGeoRouteToClusterMap + GPS Speed"]
    GPS -- "Stop GPS (epoch guard)" --> ClearCluster

    Manual -- "Tap Canvas / Edit" --> Builder["ClusterMapPreview (max 24 pts)"]
    Manual -- "Direction / Send Now" --> BLE["bleService.sendNavCommand()"]
    DemoSteps --> BLE
    Proj --> BLE
    ClearCluster --> BLE
```

### Stop GPS Race & Clear Protection
- `gpsNavEpochRef` increments on every `stopGpsNav()` or new route start, cancelling any pending `requestForegroundPermissionsAsync()`, `getCurrentPositionAsync()`, `fetchOsrmRoute()`, or `watchPositionAsync()` callbacks.
- `stopGpsNav(true)` removes the location subscription, clears the `3s` interval, clears cached OSRM steps/geometry, and transmits `READY|--|Standby` to clear the last location from the ESP32-S3 TFT.

---

## 7. UI & Screen Architecture

```mermaid
flowchart TB
    Root["SafeAreaProvider + MainLayout"]
    Status["StatusHeader (Charlie F4 Logo + BLE Status Pill + BT Off Banner)"]
    Tabs["Bottom Tab Navigator (height: 58 + safeBottomInset)"]

    Tab1["DashboardScreen"]
    Tab2["NavigationScreen"]
    Tab3["DiagnosticsScreen"]

    Modals["Global Modals: DeviceScanModal + CrashAlertModal"]

    Root --> Status
    Root --> Tabs
    Root --> Modals
    Tabs --> Tab1
    Tabs --> Tab2
    Tabs --> Tab3

    Tab1 --> D1["Active Nav Banner + ClusterMapPreview"]
    Tab1 --> D2["Vehicle Speed Card (HARDWARE RX / NAV SYNC)"]
    Tab1 --> D3["Fuel GaugeCard (<15% Alert) + Battery Card (<20% Alert)"]
    Tab1 --> D4["LeanIndicator (MPU6050 Roll Horizon)"]

    Tab2 --> N1["Demo Route Card + Timeline"]
    Tab2 --> N2["Live GPS + OSRM Card"]
    Tab2 --> N3["Manual Quick-Send + Interactive MAP Builder"]

    Tab3 --> G1["BLE Metadata (State, ID, MTU, Last RX)"]
    Tab3 --> G2["Send Test Beep + Clear Logs"]
    Tab3 --> G3["Monospace TX/RX/INFO/ERR Log (Last 50)"]
```

---

## 8. Android Permissions & Build Pipeline

### 8.1 Runtime & Manifest Permissions
- **Android 12+ (`API >= 31`):** `BLUETOOTH_SCAN`, `BLUETOOTH_CONNECT`, `ACCESS_FINE_LOCATION`
- **Android <= 11 (`API < 31`):** `ACCESS_FINE_LOCATION`
- **Manifest (`AndroidManifest.xml`):** `BLUETOOTH`, `BLUETOOTH_ADMIN`, `BLUETOOTH_SCAN`, `BLUETOOTH_CONNECT`, `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`, `VIBRATE`, `INTERNET`

### 8.2 Windows Build & Release Commands
- **TypeScript Verification:** `npx tsc --noEmit`
- **Native Sync (CNG):** `npx expo prebuild --platform android` (runs `withWindowsCmakePath` to keep CMake staging in `C:/visteon_cxx`)
- **Debug Run (Physical Phone via USB):** `npx expo run:android`
- **Standalone Release APK (No Metro/USB needed):**
  ```powershell
  .\android\gradlew.bat -p android app:assembleRelease --configure-on-demand --build-cache --max-workers=2 -PreactNativeArchitectures=arm64-v8a
  ```
- **Output APK:** `android/app/build/outputs/apk/release/app-release.apk`
- **Install via ADB:** `adb install -r "android\app\build\outputs\apk\release\app-release.apk"`
