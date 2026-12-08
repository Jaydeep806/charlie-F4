# Visteon Digital Cluster — BLE Companion App

A React Native (TypeScript) Android companion application that connects to an **ESP32-S3 Digital Instrument Cluster** over Bluetooth Low Energy (BLE GATT). The app streams turn-by-turn navigation instructions to the cluster and displays real-time vehicle telemetry (fuel level, battery voltage/percentage, lean angle, and tilt/crash alerts) received from the hardware.

---

## Key Features

- **BLE GATT Auto-Discovery & Connection:** Scans and connects specifically to the `VisteonCluster` BLE peripheral with live connection state tracking.
- **Turn-by-Turn Navigation (Phone → ESP32):**
  - **Auto-Simulation Demo Mode:** Built-in indoor route simulator that cycles through realistic turn-by-turn maneuvers every 4 seconds for offline/indoor demonstrations.
  - **Live GPS + OSRM Route Mode:** Uses device GPS and the free public OSRM routing API (no API key or billing required) to fetch real turn-by-turn maneuvers and stream them to the cluster.
  - **Manual Quick-Control Panel:** Instant one-tap buttons (`LEFT`, `RIGHT`, `STRAIGHT`, `ARRIVED`) and custom street/distance input for hardware testing.
- **Real-Time Telemetry Dashboard (ESP32 → Phone):**
  - Live Fuel Level (%) with low-fuel visual warning (`< 15%`).
  - Live 3S Battery Pack Voltage (`9.0V – 12.6V`) and percentage with low-battery alert (`< 20%`).
  - Live MPU6050 Lean Angle (degrees) gauge.
  - High-priority Tilt / Crash Alert overlay with haptic vibration when `crash: 1` is received.
- **Diagnostics & BLE Packet Monitor:** Live log view showing raw incoming JSON telemetry and outgoing navigation commands for debugging and demo verification.

---

## Tech Stack

- **Framework:** React Native with TypeScript (Expo Prebuild / Native Android Build — **do NOT use Expo Go**)
- **BLE Communication:** `react-native-ble-plx` + `@config-plugins/react-native-ble-plx`
- **Base64 Encoding:** `buffer`
- **State Management:** `zustand`
- **Navigation:** `@react-navigation/native` + `@react-navigation/bottom-tabs`
- **Graphics / Gauges:** `react-native-svg`
- **Location Services:** `expo-location`
- **Routing API:** OSRM Public API (`https://router.project-osrm.org`)

---

## Project Structure

```text
visteon-cluster-app/
├── app.json
├── package.json
├── tsconfig.json
├── README.md
├── docs/
│   └── APP_SPEC.md
└── src/
    ├── constants/
    │   ├── ble.ts               # Device name, Service & Characteristic UUIDs
    │   └── demoRoute.ts         # Predefined indoor turn-by-turn demo waypoints
    ├── types/
    │   └── cluster.ts           # Telemetry, NavCommand, ConnectionState types
    ├── store/
    │   └── useClusterStore.ts   # Zustand global state (BLE, telemetry, nav, logs)
    ├── services/
    │   ├── bleService.ts        # BleManager singleton, scan, connect, notify, write
    │   ├── permissions.ts       # Android 12+ runtime BLE & Location permission flow
    │   └── osrmService.ts       # Free OSRM route & maneuver fetcher
    ├── components/
    │   ├── GaugeCard.tsx        # Circular/linear SVG gauge for Fuel & Battery
    │   ├── LeanIndicator.tsx    # Live MPU6050 tilt/lean visual indicator
    │   ├── NavArrow.tsx         # Turn direction SVG arrows
    │   ├── CrashAlertModal.tsx  # Full-screen red alert modal + Vibration
    │   └── DeviceScanModal.tsx  # BLE device scanner & connection sheet
    └── screens/
        ├── DashboardScreen.tsx  # Live telemetry + current active navigation banner
        ├── NavigationScreen.tsx # Demo Mode, Live GPS/OSRM Mode, Manual Controls
        └── DiagnosticsScreen.tsx# Raw BLE RX/TX logs, connection stats, quick tests
```

---

## Prerequisites

* Node.js `>= 18`
* Android Studio with Android SDK (API 34 recommended) & JDK 17
* Physical Android device (Android 10+ / API 29+) with USB Debugging enabled *(Android Emulator does not support BLE hardware)*

---

## Setup & Installation

```bash
# 1. Install dependencies
npm install

# 2. Generate native Android project (Required for react-native-ble-plx)
npx expo prebuild --platform android

# 3. Connect physical Android phone via USB and run
npx expo run:android
```

### Building a Standalone Demo APK (Release)

```bash
cd android
./gradlew assembleRelease
```

The signed/unsigned APK will be generated at:
`android/app/build/outputs/apk/release/app-release.apk`

---

## Quick Verification Checklist

1. Power on the ESP32-S3 cluster and confirm `BLE WAIT` appears on the TFT header.
2. Open the app, grant Bluetooth and Location permissions, and tap **Connect Cluster**.
3. Select `VisteonCluster` from the scan list — TFT header changes to `BLE ON`.
4. Rotate the hardware fuel potentiometer and verify the Fuel % updates live on the phone within 1 second.
5. Open the **Navigation** tab and tap **Start Demo Route** — verify arrows and street names update on the ESP32 TFT with a confirmation beep.
