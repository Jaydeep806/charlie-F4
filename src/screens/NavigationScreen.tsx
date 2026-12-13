import * as Location from 'expo-location';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Svg, { Circle, Line } from 'react-native-svg';
import { ClusterMapPreview } from '../components/ClusterMapPreview';
import { MAP_BOUNDS } from '../constants/ble';
import {
  DEMO_INTERVAL_MS,
  DEMO_ROUTE_STEPS,
  SAMPLE_MAP_POINTS,
} from '../constants/demoRoute';
import { THEME } from '../constants/theme';
import { bleService } from '../services/bleService';
import {
  clampSpeed,
  formatNavPayload,
  parseMapPointsString,
  projectGeoRouteToClusterMap,
  serializeMapPoints,
} from '../services/mapUtils';
import {
  calculateDistanceMeters,
  convertMetersPerSecondToKmh,
  fetchOsrmRoute,
  formatDistanceLabel,
  GeocodedDestination,
  OsrmRouteStep,
  searchDestination,
} from '../services/osrmService';
import { useClusterStore } from '../store/useClusterStore';
import { MapPoint, NavDirection } from '../types/cluster';

type NavSubMode = 'demo' | 'gps' | 'builder';

const PRESET_DESTINATIONS: GeocodedDestination[] = [
  {
    displayName: 'Club Town Gardens, MM Feeder Road, Kolkata',
    shortName: 'Club Town Gardens',
    lat: 22.6562,
    lon: 88.3821,
  },
  {
    displayName: 'Salt Lake Sector V, Kolkata',
    shortName: 'Salt Lake Sec V',
    lat: 22.5735,
    lon: 88.4331,
  },
  {
    displayName: 'Park Street, Kolkata',
    shortName: 'Park Street',
    lat: 22.5514,
    lon: 88.3533,
  },
  {
    displayName: 'Haldia Institute of Technology, Haldia',
    shortName: 'Haldia Inst Tech',
    lat: 22.0505,
    lon: 88.0725,
  },
];

const MANUAL_DIRECTIONS: NavDirection[] = [
  'LEFT',
  'RIGHT',
  'STRAIGHT',
  'ARRIVED',
  'INFO',
  'READY',
];

export const NavigationScreen: React.FC = () => {
  const connectionStatus = useClusterStore((s) => s.connectionStatus);
  const isDemoRunning = useClusterStore((s) => s.isDemoRunning);
  const demoStepIndex = useClusterStore((s) => s.demoStepIndex);
  const setDemoRunning = useClusterStore((s) => s.setDemoRunning);
  const setDemoStepIndex = useClusterStore((s) => s.setDemoStepIndex);
  const appendLog = useClusterStore((s) => s.appendLog);

  const isConnected = connectionStatus === 'connected';

  const [subMode, setSubMode] = useState<NavSubMode>('demo');

  // Demo Mode refs
  const demoTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const demoIndexRef = useRef<number>(0);

  // Live GPS + OSRM state
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<GeocodedDestination[]>([]);
  const [selectedDest, setSelectedDest] = useState<GeocodedDestination>(
    PRESET_DESTINATIONS[0]
  );
  const [osrmSteps, setOsrmSteps] = useState<OsrmRouteStep[]>([]);
  const [osrmStepIndex, setOsrmStepIndex] = useState(0);
  const [isGpsNavActive, setIsGpsNavActive] = useState(false);
  const [isAcquiringGps, setIsAcquiringGps] = useState(false);
  const [gpsStatusText, setGpsStatusText] = useState<string>(
    'Ready to project OSRM route'
  );
  const [gpsLiveSpeed, setGpsLiveSpeed] = useState<number | null>(null);

  const locationSubRef = useRef<Location.LocationSubscription | null>(null);
  const gpsIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const latestCoordsRef = useRef<{
    lat: number;
    lon: number;
    speedKmh?: number;
  } | null>(null);
  const lastTxTimeRef = useRef<number>(0);
  const lastTxDistRef = useRef<number | null>(null);
  const lastTxStepRef = useRef<number>(-1);
  const lastTxPayloadRef = useRef<string | null>(null);
  const osrmStepsRef = useRef<OsrmRouteStep[]>([]);
  const osrmGeometryRef = useRef<Array<[number, number]>>([]);
  const osrmIndexRef = useRef<number>(0);
  const gpsNavEpochRef = useRef<number>(0);
  const isGpsNavActiveRef = useRef<boolean>(false);

  // Manual & MAP Builder state
  const [manualDirection, setManualDirection] =
    useState<NavDirection>('RIGHT');
  const [manualDistance, setManualDistance] = useState('600m');
  const [manualStreet, setManualStreet] = useState('MG Road');
  const [manualSpeed, setManualSpeed] = useState('57');
  const [manualPoints, setManualPoints] = useState<MapPoint[]>(
    SAMPLE_MAP_POINTS
  );

  const parsedManualSpeed = useMemo(() => {
    const trimmed = manualSpeed.trim();
    if (!trimmed) {
      return undefined;
    }
    return clampSpeed(Number(trimmed));
  }, [manualSpeed]);

  const manualPayloadPreview = useMemo(() => {
    return formatNavPayload({
      direction: manualDirection,
      distance: manualDistance || '--',
      street: manualStreet || 'Route',
      speed: parsedManualSpeed,
      points: manualPoints.length > 0 ? manualPoints : undefined,
    }).payload;
  }, [
    manualDirection,
    manualDistance,
    manualStreet,
    parsedManualSpeed,
    manualPoints,
  ]);

  const stopDemo = useCallback(
    (clearCluster = false) => {
      if (demoTimerRef.current) {
        clearInterval(demoTimerRef.current);
        demoTimerRef.current = null;
      }
      setDemoRunning(false);
      if (clearCluster) {
        void bleService.clearNavigation('Standby');
      }
    },
    [setDemoRunning]
  );

  const stopGpsNav = useCallback(
    (clearCluster = false) => {
      gpsNavEpochRef.current += 1;
      isGpsNavActiveRef.current = false;

      if (locationSubRef.current) {
        locationSubRef.current.remove();
        locationSubRef.current = null;
      }
      if (gpsIntervalRef.current) {
        clearInterval(gpsIntervalRef.current);
        gpsIntervalRef.current = null;
      }

      osrmStepsRef.current = [];
      osrmGeometryRef.current = [];
      osrmIndexRef.current = 0;
      latestCoordsRef.current = null;
      lastTxTimeRef.current = 0;
      lastTxDistRef.current = null;
      lastTxStepRef.current = -1;
      lastTxPayloadRef.current = null;

      setIsGpsNavActive(false);
      setIsAcquiringGps(false);
      setOsrmSteps([]);
      setOsrmStepIndex(0);
      setGpsLiveSpeed(null);

      if (clearCluster) {
        setGpsStatusText('Stopped • Sent READY|--|Standby');
        appendLog('INFO', 'GPS navigation stopped by user.');
        void bleService.clearNavigation('Standby');
      }
    },
    [appendLog]
  );

  useEffect(() => {
    if (!isConnected) {
      stopDemo(false);
      stopGpsNav(false);
    }
  }, [isConnected, stopDemo, stopGpsNav]);

  useEffect(() => {
    return () => {
      gpsNavEpochRef.current += 1;
      isGpsNavActiveRef.current = false;
      if (demoTimerRef.current) {
        clearInterval(demoTimerRef.current);
      }
      if (locationSubRef.current) {
        locationSubRef.current.remove();
      }
      if (gpsIntervalRef.current) {
        clearInterval(gpsIntervalRef.current);
      }
    };
  }, []);

  const handleToggleDemo = async () => {
    if (isDemoRunning) {
      stopDemo(true);
      appendLog('INFO', 'Demo route stopped.');
      return;
    }

    if (!isConnected) {
      Alert.alert(
        'Cluster Disconnected',
        'Connect to VisteonCluster first before starting the demo route.'
      );
      return;
    }

    stopGpsNav(false);
    demoIndexRef.current = 0;
    setDemoStepIndex(0);
    setDemoRunning(true);
    appendLog('INFO', 'Demo route started (4s interval with MAP polyline).');

    await bleService.sendNavCommand(DEMO_ROUTE_STEPS[0]);

    demoTimerRef.current = setInterval(() => {
      const nextIndex = (demoIndexRef.current + 1) % DEMO_ROUTE_STEPS.length;
      demoIndexRef.current = nextIndex;
      setDemoStepIndex(nextIndex);
      void bleService.sendNavCommand(DEMO_ROUTE_STEPS[nextIndex]);
    }, DEMO_INTERVAL_MS);
  };

  const handleSearchDestination = async () => {
    if (!searchQuery.trim()) {
      return;
    }
    setSubMode('gps');
    setIsSearching(true);
    try {
      const results = await searchDestination(searchQuery);
      setSearchResults(results);
      if (results.length === 0) {
        setGpsStatusText('No matching destinations found.');
      }
    } catch (err) {
      setGpsStatusText(
        err instanceof Error ? err.message : 'Destination lookup failed.'
      );
    } finally {
      setIsSearching(false);
    }
  };

  const pushCurrentGpsManeuver = useCallback(
    (force = false) => {
      if (
        !isGpsNavActiveRef.current ||
        useClusterStore.getState().connectionStatus !== 'connected'
      ) {
        return;
      }
      const coords = latestCoordsRef.current;
      const steps = osrmStepsRef.current;
      let idx = osrmIndexRef.current;

      if (!coords || steps.length === 0 || idx >= steps.length) {
        return;
      }

      let currentStep = steps[idx];
      let distanceMeters = calculateDistanceMeters(
        coords.lat,
        coords.lon,
        currentStep.maneuverLat,
        currentStep.maneuverLon
      );

      if (distanceMeters < 25 && idx < steps.length - 1) {
        idx += 1;
        osrmIndexRef.current = idx;
        setOsrmStepIndex(idx);
        currentStep = steps[idx];
        distanceMeters = calculateDistanceMeters(
          coords.lat,
          coords.lon,
          currentStep.maneuverLat,
          currentStep.maneuverLon
        );
        force = true;
      }

      const now = Date.now();
      const spd = coords.speedKmh ?? 0;
      const stepChanged = idx !== lastTxStepRef.current;
      const distDelta =
        lastTxDistRef.current === null
          ? 999
          : Math.abs(lastTxDistRef.current - distanceMeters);
      const movedEnough = distDelta >= 25 && now - lastTxTimeRef.current >= 2500;
      const movingPeriodic = spd >= 3 && now - lastTxTimeRef.current >= 5000;

      if (!force && !stepChanged && !movedEnough && !movingPeriodic) {
        return;
      }

      const distanceLabel =
        currentStep.direction === 'ARRIVED' && distanceMeters < 25
          ? '0m'
          : formatDistanceLabel(distanceMeters);

      const mapPoints = projectGeoRouteToClusterMap(
        osrmGeometryRef.current,
        { lat: coords.lat, lon: coords.lon }
      );

      const cmd = {
        direction: currentStep.direction,
        distance: distanceLabel,
        street: currentStep.street,
        speed: spd,
        points: mapPoints.length > 0 ? mapPoints : undefined,
      };
      const candidatePayload = formatNavPayload(cmd).payload;

      // Never re-send identical payload when stationary
      if (!force && !stepChanged && candidatePayload === lastTxPayloadRef.current) {
        return;
      }

      lastTxTimeRef.current = now;
      lastTxDistRef.current = distanceMeters;
      lastTxStepRef.current = idx;
      lastTxPayloadRef.current = candidatePayload;
      setGpsLiveSpeed(spd);

      void bleService.sendNavCommand(cmd);

      setGpsStatusText(
        `Step ${idx + 1}/${steps.length} • ${currentStep.direction} ${distanceLabel} (${currentStep.street})`
      );

      if (currentStep.direction === 'ARRIVED' && distanceMeters < 25) {
        stopGpsNav(false);
      }
    },
    [stopGpsNav]
  );

  const handleStartGpsRoute = async (dest: GeocodedDestination) => {
    setSelectedDest(dest);
    setSubMode('gps');

    if (!isConnected) {
      Alert.alert(
        'Cluster Disconnected',
        'Connect to VisteonCluster first to stream live GPS navigation.'
      );
      return;
    }

    stopDemo(false);
    stopGpsNav(false);
    void bleService.setSpeedSource('GPS');
    const myEpoch = ++gpsNavEpochRef.current;
    setIsAcquiringGps(true);
    setGpsStatusText(`Acquiring GPS & route to ${dest.shortName}...`);

    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (myEpoch !== gpsNavEpochRef.current) {
        return;
      }
      if (status !== 'granted') {
        setIsAcquiringGps(false);
        setGpsStatusText('Location permission denied.');
        return;
      }

      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      if (myEpoch !== gpsNavEpochRef.current) {
        return;
      }

      const startLat = position.coords.latitude;
      const startLon = position.coords.longitude;
      const initSpeed = convertMetersPerSecondToKmh(position.coords.speed) ?? 0;
      latestCoordsRef.current = {
        lat: startLat,
        lon: startLon,
        speedKmh: initSpeed,
      };
      setGpsLiveSpeed(initSpeed);

      const routeResult = await fetchOsrmRoute(
        startLat,
        startLon,
        dest.lat,
        dest.lon,
        dest.shortName
      );
      if (myEpoch !== gpsNavEpochRef.current) {
        return;
      }

      if (routeResult.steps.length === 0) {
        setIsAcquiringGps(false);
        setGpsStatusText('OSRM returned an empty route.');
        return;
      }

      osrmStepsRef.current = routeResult.steps;
      osrmGeometryRef.current = routeResult.geometry;
      osrmIndexRef.current = 0;
      lastTxTimeRef.current = 0;
      lastTxDistRef.current = null;
      lastTxStepRef.current = -1;
      lastTxPayloadRef.current = null;
      isGpsNavActiveRef.current = true;
      setOsrmSteps(routeResult.steps);
      setOsrmStepIndex(0);
      setIsAcquiringGps(false);
      setIsGpsNavActive(true);
      appendLog(
        'INFO',
        `OSRM route loaded: ${routeResult.steps.length} steps, ${routeResult.geometry.length} geo pts to ${dest.shortName}`
      );

      pushCurrentGpsManeuver(true);

      const sub = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.BestForNavigation,
          timeInterval: 1500,
          distanceInterval: 10,
        },
        (loc) => {
          if (myEpoch !== gpsNavEpochRef.current || !isGpsNavActiveRef.current) {
            return;
          }
          const spd = convertMetersPerSecondToKmh(loc.coords.speed) ?? 0;
          latestCoordsRef.current = {
            lat: loc.coords.latitude,
            lon: loc.coords.longitude,
            speedKmh: spd,
          };
          setGpsLiveSpeed(spd);
          pushCurrentGpsManeuver(false);
        }
      );

      if (myEpoch !== gpsNavEpochRef.current) {
        sub.remove();
        return;
      }
      locationSubRef.current = sub;

      gpsIntervalRef.current = setInterval(() => {
        if (myEpoch !== gpsNavEpochRef.current || !isGpsNavActiveRef.current) {
          return;
        }
        pushCurrentGpsManeuver(false);
      }, 5000);
    } catch (err) {
      if (myEpoch !== gpsNavEpochRef.current) {
        return;
      }
      const msg = err instanceof Error ? err.message : 'GPS/OSRM error';
      setGpsStatusText(msg);
      appendLog('ERR', `OSRM navigation error: ${msg}`);
      stopGpsNav(false);
    }
  };

  const handleAddBuilderPoint = (pt: MapPoint) => {
    if (manualPoints.length >= MAP_BOUNDS.MAX_POINTS) {
      Alert.alert(
        'Max Points Reached',
        `ESP32 cluster supports up to ${MAP_BOUNDS.MAX_POINTS} route points.`
      );
      return;
    }
    setManualPoints((prev) => [...prev, pt]);
  };

  const handleManualSend = async () => {
    if (!isConnected) {
      Alert.alert(
        'Cluster Disconnected',
        'Connect to VisteonCluster before sending navigation commands.'
      );
      return;
    }

    await bleService.sendNavCommand({
      direction: manualDirection,
      distance: manualDistance || '--',
      street: manualStreet || 'Route',
      speed: parsedManualSpeed,
      points: manualPoints.length > 0 ? manualPoints : undefined,
    });
  };

  const gpsActive = isGpsNavActive || isAcquiringGps;

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {/* 1. Dark Search Pill */}
      <View style={styles.searchPill}>
        <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
          <Circle
            cx="11"
            cy="11"
            r="7"
            stroke={THEME.colors.textSecondary}
            strokeWidth={2.2}
          />
          <Line
            x1="21"
            y1="21"
            x2="16.65"
            y2="16.65"
            stroke={THEME.colors.textSecondary}
            strokeWidth={2.2}
            strokeLinecap="round"
          />
        </Svg>
        <TextInput
          style={styles.searchInput}
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search destination..."
          placeholderTextColor={THEME.colors.textSecondary}
          returnKeyType="search"
          onSubmitEditing={handleSearchDestination}
        />
        <Pressable
          style={styles.searchGoBtn}
          hitSlop={8}
          onPress={handleSearchDestination}
          disabled={isSearching}
        >
          {isSearching ? (
            <ActivityIndicator size="small" color={THEME.colors.accent} />
          ) : (
            <Text style={styles.searchGoText}>Go</Text>
          )}
        </Pressable>
      </View>

      {/* 2. Quick Preset Destination Chips */}
      <View style={styles.presetRow}>
        {PRESET_DESTINATIONS.map((preset) => {
          const isSelected = selectedDest.shortName === preset.shortName;
          return (
            <Pressable
              key={preset.shortName}
              style={[
                styles.presetChip,
                isSelected && styles.presetChipActive,
              ]}
              onPress={() => {
                setSelectedDest(preset);
                setSearchQuery(preset.shortName);
                setSubMode('gps');
              }}
            >
              <Text
                style={[
                  styles.presetChipText,
                  isSelected && { color: THEME.colors.accent },
                ]}
              >
                {preset.shortName}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* 3. 3-Way Segmented Mode Pill */}
      <View style={styles.segmentedBar}>
        {(
          [
            { key: 'demo', label: 'Demo Mode' },
            { key: 'gps', label: 'Live GPS' },
            { key: 'builder', label: 'MAP Builder' },
          ] as Array<{ key: NavSubMode; label: string }>
        ).map((seg) => {
          const active = subMode === seg.key;
          return (
            <Pressable
              key={seg.key}
              style={[styles.segBtn, active && styles.segBtnActive]}
              onPress={() => setSubMode(seg.key)}
            >
              <Text
                style={[styles.segText, active && styles.segTextActive]}
              >
                {seg.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* SUB-PANEL A: DEMO MODE */}
      {subMode === 'demo' && (
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View>
              <Text style={styles.cardTitle}>Auto-Simulation Route</Text>
              <Text style={styles.cardSubtitle}>
                6-step DEMO_ROUTE_STEPS (4s interval)
              </Text>
            </View>

            <Pressable
              style={({ pressed }) => [
                styles.pillActionBtn,
                isDemoRunning && styles.pillStopBtn,
                pressed && styles.pressed,
              ]}
              hitSlop={8}
              onPress={handleToggleDemo}
            >
              <Text
                style={[
                  styles.pillActionText,
                  isDemoRunning && { color: '#FFFFFF' },
                ]}
              >
                {isDemoRunning ? 'Stop Demo' : 'Start Demo'}
              </Text>
            </Pressable>
          </View>

          <View style={styles.timeline}>
            {DEMO_ROUTE_STEPS.map((step, index) => {
              const isActive = isDemoRunning && demoStepIndex === index;
              return (
                <View
                  key={`${step.direction}-${step.street}-${index}`}
                  style={[
                    styles.timelineRow,
                    isActive && styles.timelineRowActive,
                  ]}
                >
                  <View
                    style={[
                      styles.timelineBar,
                      isActive && styles.timelineBarActive,
                    ]}
                  />
                  <View style={styles.timelineBody}>
                    <View style={styles.timelineTop}>
                      <Text
                        style={[
                          styles.timelineStreet,
                          !isActive && { color: 'rgba(255,255,255,0.80)' },
                        ]}
                        numberOfLines={1}
                      >
                        {step.street}
                      </Text>
                      <Text
                        style={[
                          styles.timelineDirDist,
                          isActive && {
                            color: THEME.colors.accent,
                            fontWeight: '800',
                          },
                        ]}
                      >
                        {step.direction} • {step.distance}
                      </Text>
                    </View>
                    <Text style={styles.timelineMeta}>
                      Step {index + 1} • {step.speed ?? 0} km/h
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>
        </View>
      )}

      {/* SUB-PANEL B: LIVE GPS + OSRM */}
      {subMode === 'gps' && (
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View>
              <Text style={styles.cardTitle}>Live GPS + OSRM Routing</Text>
              <Text style={styles.cardSubtitle}>
                Nominatim &amp; TFT coordinate projection
              </Text>
            </View>
            {gpsActive && (
              <View style={styles.liveBadge}>
                <Text style={styles.liveBadgeText}>LIVE</Text>
              </View>
            )}
          </View>

          <View style={styles.gpsDestBox}>
            <View style={styles.gpsDestLeft}>
              <Text style={styles.gpsSmallLabel}>Selected Destination</Text>
              <Text style={styles.gpsDestName} numberOfLines={1}>
                {selectedDest.shortName}
              </Text>
              <Text style={styles.gpsStatusLine} numberOfLines={2}>
                {gpsStatusText}
              </Text>
            </View>

            <View style={styles.gpsSpeedRight}>
              <Text style={styles.gpsSmallLabel}>GPS Speed</Text>
              <Text style={styles.gpsSpeedNum}>
                {gpsLiveSpeed !== null ? `${gpsLiveSpeed}` : '--'}
              </Text>
            </View>
          </View>

          {searchResults.length > 0 && (
            <View style={styles.resultsList}>
              {searchResults.map((item, idx) => (
                <Pressable
                  key={`${item.lat}-${item.lon}-${idx}`}
                  style={styles.resultRow}
                  onPress={() => {
                    setSearchResults([]);
                    void handleStartGpsRoute(item);
                  }}
                >
                  <Text style={styles.resultTitle} numberOfLines={1}>
                    {item.shortName}
                  </Text>
                  <Text style={styles.resultSub} numberOfLines={1}>
                    {item.displayName}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}

          {osrmSteps.length > 0 && (
            <Text style={styles.osrmMeta}>
              Loaded {osrmSteps.length} OSRM maneuvers • Active step:{' '}
              {osrmStepIndex + 1}
            </Text>
          )}

          <Pressable
            style={({ pressed }) => [
              styles.fullPillBtn,
              gpsActive && styles.fullPillStopBtn,
              pressed && styles.pressed,
            ]}
            hitSlop={8}
            onPress={() => {
              if (gpsActive) {
                stopGpsNav(true);
              } else {
                void handleStartGpsRoute(selectedDest);
              }
            }}
          >
            <Text
              style={[
                styles.fullPillBtnText,
                gpsActive && { color: '#FFFFFF' },
              ]}
            >
              {gpsActive ? 'Stop GPS Tracking' : 'Start GPS Tracking'}
            </Text>
          </Pressable>
        </View>
      )}

      {/* SUB-PANEL C: INTERACTIVE TFT MAP BUILDER */}
      {subMode === 'builder' && (
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View>
              <Text style={styles.cardTitle}>Interactive TFT MAP Builder</Text>
              <Text style={styles.cardSubtitle}>
                Tap canvas to plot (24..238 × 52..240)
              </Text>
            </View>
            <View style={styles.ptCountPill}>
              <Text style={styles.ptCountText}>
                {manualPoints.length} / {MAP_BOUNDS.MAX_POINTS} pts
              </Text>
            </View>
          </View>

          <View style={styles.builderCanvasWrap}>
            <ClusterMapPreview
              points={manualPoints}
              height={160}
              interactive
              variant="builder"
              onAddPoint={handleAddBuilderPoint}
            />
            <View style={styles.canvasActions}>
              <Pressable
                style={styles.canvasActionChip}
                onPress={() =>
                  setManualPoints(
                    parseMapPointsString(serializeMapPoints(SAMPLE_MAP_POINTS))
                  )
                }
              >
                <Text style={styles.canvasActionText}>Sample</Text>
              </Pressable>
              <Pressable
                style={styles.canvasActionChip}
                onPress={() => setManualPoints((prev) => prev.slice(0, -1))}
              >
                <Text style={styles.canvasActionText}>Undo</Text>
              </Pressable>
              <Pressable
                style={styles.canvasClearChip}
                onPress={() => setManualPoints([])}
              >
                <Text style={styles.canvasClearText}>Clear</Text>
              </Pressable>
            </View>
          </View>

          {/* Direction Chips */}
          <View style={styles.dirChipsRow}>
            {MANUAL_DIRECTIONS.map((dir) => {
              const selected = manualDirection === dir;
              return (
                <Pressable
                  key={dir}
                  style={[styles.dirChip, selected && styles.dirChipActive]}
                  onPress={() => setManualDirection(dir)}
                >
                  <Text
                    style={[
                      styles.dirChipText,
                      selected && styles.dirChipTextActive,
                    ]}
                  >
                    {dir}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* 3-Column Inputs */}
          <View style={styles.inputsGrid}>
            <View style={styles.inputCol}>
              <Text style={styles.inputLabel}>Distance</Text>
              <TextInput
                style={styles.input}
                value={manualDistance}
                onChangeText={setManualDistance}
                placeholder="600m"
                placeholderTextColor={THEME.colors.textMuted}
              />
            </View>
            <View style={styles.inputCol}>
              <Text style={styles.inputLabel}>Street (≤18)</Text>
              <TextInput
                style={styles.input}
                value={manualStreet}
                onChangeText={setManualStreet}
                maxLength={18}
                placeholder="MG Road"
                placeholderTextColor={THEME.colors.textMuted}
              />
            </View>
            <View style={styles.inputCol}>
              <Text style={styles.inputLabel}>Speed</Text>
              <TextInput
                style={styles.input}
                value={manualSpeed}
                onChangeText={setManualSpeed}
                keyboardType="numeric"
                maxLength={3}
                placeholder="57"
                placeholderTextColor={THEME.colors.textMuted}
              />
            </View>
          </View>

          {/* Live MAP Payload Preview */}
          <View style={styles.previewBox}>
            <Text style={styles.previewText} selectable>
              {manualPayloadPreview}
            </Text>
          </View>

          <Pressable
            style={({ pressed }) => [
              styles.fullPillBtn,
              pressed && styles.pressed,
            ]}
            onPress={handleManualSend}
          >
            <Text style={styles.fullPillBtnText}>Send to Cluster</Text>
          </Pressable>
        </View>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: THEME.colors.background,
  },
  content: {
    padding: 14,
    gap: 12,
    paddingBottom: 28,
  },
  searchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderWidth: 1,
    borderRadius: THEME.radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  searchInput: {
    flex: 1,
    color: THEME.colors.textPrimary,
    fontSize: 13,
    paddingVertical: 6,
  },
  searchGoBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  searchGoText: {
    color: THEME.colors.accent,
    fontSize: 12.5,
    fontWeight: '800',
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  presetChip: {
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderWidth: 1,
    borderRadius: THEME.radius.pill,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  presetChipActive: {
    borderColor: THEME.colors.accentBorder,
    backgroundColor: THEME.colors.accentSurface,
  },
  presetChipText: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: 11,
    fontWeight: '600',
  },
  segmentedBar: {
    flexDirection: 'row',
    gap: 4,
    padding: 4,
    borderRadius: 16,
    backgroundColor: THEME.colors.surfaceDark,
    borderWidth: 1,
    borderColor: '#262626',
  },
  segBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 12,
    alignItems: 'center',
  },
  segBtnActive: {
    backgroundColor: THEME.colors.accent,
  },
  segText: {
    color: THEME.colors.textSecondary,
    fontSize: 11.5,
    fontWeight: '600',
  },
  segTextActive: {
    color: '#0E0E0E',
    fontWeight: '800',
  },
  card: {
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderTopColor: 'rgba(255, 255, 255, 0.11)',
    borderWidth: 1,
    borderRadius: THEME.radius.card,
    padding: 14,
    gap: 12,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.5,
    shadowRadius: 16,
    elevation: 9,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  cardTitle: {
    color: THEME.colors.textPrimary,
    fontSize: 13.5,
    fontWeight: '800',
  },
  cardSubtitle: {
    color: THEME.colors.textSecondary,
    fontSize: 11,
    marginTop: 2,
  },
  pillActionBtn: {
    backgroundColor: THEME.colors.accent,
    borderRadius: THEME.radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  pillStopBtn: {
    backgroundColor: THEME.colors.critical,
  },
  pillActionText: {
    color: '#0E0E0E',
    fontSize: 12,
    fontWeight: '800',
  },
  pressed: {
    opacity: 0.78,
  },
  timeline: {
    gap: 8,
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    padding: 10,
    borderRadius: 16,
    backgroundColor: '#141414',
    borderWidth: 1,
    borderColor: THEME.colors.borderSubtle,
  },
  timelineRowActive: {
    backgroundColor: '#252525',
    borderColor: '#383838',
  },
  timelineBar: {
    width: 4,
    height: 32,
    borderRadius: 2,
    backgroundColor: '#2C2C2E',
  },
  timelineBarActive: {
    backgroundColor: THEME.colors.accent,
  },
  timelineBody: {
    flex: 1,
    gap: 2,
  },
  timelineTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  timelineStreet: {
    color: THEME.colors.textPrimary,
    fontSize: 12.5,
    fontWeight: '700',
    flex: 1,
  },
  timelineDirDist: {
    color: THEME.colors.textSecondary,
    fontSize: 10.5,
    fontVariant: ['tabular-nums'],
  },
  timelineMeta: {
    color: THEME.colors.textSecondary,
    fontSize: 10.5,
    fontVariant: ['tabular-nums'],
  },
  liveBadge: {
    backgroundColor: THEME.colors.accent,
    borderRadius: THEME.radius.pill,
    paddingHorizontal: 9,
    paddingVertical: 2,
  },
  liveBadgeText: {
    color: '#0E0E0E',
    fontSize: 9.5,
    fontWeight: '900',
  },
  gpsDestBox: {
    borderRadius: 16,
    backgroundColor: '#121212',
    borderWidth: 1,
    borderColor: '#262626',
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  gpsDestLeft: {
    flex: 1,
    gap: 2,
  },
  gpsSmallLabel: {
    color: THEME.colors.textSecondary,
    fontSize: 10,
  },
  gpsDestName: {
    color: THEME.colors.textPrimary,
    fontSize: 14,
    fontWeight: '800',
  },
  gpsStatusLine: {
    color: THEME.colors.textSecondary,
    fontSize: 11,
    marginTop: 3,
  },
  gpsSpeedRight: {
    alignItems: 'flex-end',
  },
  gpsSpeedNum: {
    color: THEME.colors.accent,
    fontSize: 20,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  resultsList: {
    gap: 6,
  },
  resultRow: {
    backgroundColor: '#121212',
    borderColor: '#262626',
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
  },
  resultTitle: {
    color: THEME.colors.textPrimary,
    fontSize: 12.5,
    fontWeight: '700',
  },
  resultSub: {
    color: THEME.colors.textSecondary,
    fontSize: 10.5,
    marginTop: 2,
  },
  osrmMeta: {
    color: THEME.colors.textSecondary,
    fontSize: 11,
  },
  fullPillBtn: {
    backgroundColor: THEME.colors.accent,
    borderRadius: THEME.radius.pill,
    paddingVertical: 12,
    alignItems: 'center',
  },
  fullPillStopBtn: {
    backgroundColor: THEME.colors.critical,
  },
  fullPillBtnText: {
    color: '#0E0E0E',
    fontSize: 13,
    fontWeight: '900',
  },
  ptCountPill: {
    backgroundColor: THEME.colors.accentSurface,
    borderRadius: THEME.radius.pill,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  ptCountText: {
    color: THEME.colors.accent,
    fontSize: 10.5,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  builderCanvasWrap: {
    borderRadius: 16,
    backgroundColor: '#101010',
    borderWidth: 1,
    borderColor: THEME.colors.border,
    padding: 8,
    gap: 8,
  },
  canvasActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  canvasActionChip: {
    backgroundColor: '#242426',
    borderRadius: THEME.radius.pill,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  canvasActionText: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 10.5,
    fontWeight: '600',
  },
  canvasClearChip: {
    backgroundColor: THEME.colors.criticalDim,
    borderColor: 'rgba(255,59,48,0.35)',
    borderWidth: 1,
    borderRadius: THEME.radius.pill,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  canvasClearText: {
    color: THEME.colors.critical,
    fontSize: 10.5,
    fontWeight: '700',
  },
  dirChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  dirChip: {
    backgroundColor: '#121212',
    borderColor: THEME.colors.border,
    borderWidth: 1,
    borderRadius: THEME.radius.pill,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  dirChipActive: {
    backgroundColor: THEME.colors.accent,
    borderColor: THEME.colors.accent,
  },
  dirChipText: {
    color: THEME.colors.textSecondary,
    fontSize: 10.5,
    fontWeight: '700',
  },
  dirChipTextActive: {
    color: '#0E0E0E',
    fontWeight: '900',
  },
  inputsGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  inputCol: {
    flex: 1,
    gap: 4,
  },
  inputLabel: {
    color: THEME.colors.textSecondary,
    fontSize: 10.5,
    fontWeight: '600',
  },
  input: {
    backgroundColor: '#121212',
    borderColor: THEME.colors.border,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    color: THEME.colors.textPrimary,
    fontSize: 12.5,
  },
  previewBox: {
    backgroundColor: THEME.colors.background,
    borderColor: '#262626',
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
  },
  previewText: {
    color: THEME.colors.accent,
    fontSize: 10.5,
  },
});
