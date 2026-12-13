import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  Line,
  Path,
  Polygon,
  RadialGradient,
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';
import { MAP_BOUNDS } from '../constants/ble';
import { THEME } from '../constants/theme';
import {
  convertDistanceForUnit,
  convertSpeedForUnit,
  getDistanceUnitLabel,
  getSpeedUnitLabel,
} from '../services/mapUtils';
import { SpeedUnit } from '../types/cluster';

const AnimatedPath = Animated.createAnimatedComponent(Path);

interface RadialClusterCardProps {
  speed: number;
  speedSourceLabel: string;
  onToggleSpeedSource?: () => void;
  unit?: SpeedUnit;
  speedLimit?: number;
  overspeed?: boolean;
  fuel: number;
  dte?: number | null;
  batt: number;
  battPct: number;
  charging?: 0 | 1;
  isConnected: boolean;
}

const DIAL_SIZE = 176;
const CX = 110;
const CY = 110;
const R = 84;
const START_DEG = -215;
const END_DEG = 35;
const SWEEP_DEG = END_DEG - START_DEG; // 250 deg
const SPEEDO_ARC_LEN = 2 * Math.PI * R * (SWEEP_DEG / 360);
const MINI_ARC_LEN = Math.PI * 30; // ~94.25

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

export const RadialClusterCard: React.FC<RadialClusterCardProps> = ({
  speed,
  speedSourceLabel,
  onToggleSpeedSource,
  unit = 'KMH',
  speedLimit = 0,
  overspeed = false,
  fuel,
  dte = null,
  batt,
  battPct,
  charging = 0,
  isConnected,
}) => {
  const clampedSpeed = Math.max(0, Math.min(MAP_BOUNDS.SPEED_MAX, speed));
  const clampedFuel = Math.max(0, Math.min(100, fuel));
  const clampedBattPct = Math.max(0, Math.min(100, battPct));

  const isLowFuel = clampedFuel < 15;
  const isLowBatt = clampedBattPct < 20;

  const speedAnim = useRef(new Animated.Value(0)).current;
  const needleAnim = useRef(new Animated.Value(0)).current;
  const fuelAnim = useRef(new Animated.Value(clampedFuel)).current;
  const battAnim = useRef(new Animated.Value(clampedBattPct)).current;

  const [displaySpeed, setDisplaySpeed] = useState(Math.round(clampedSpeed));
  const shownSpeedVal = convertSpeedForUnit(displaySpeed, unit);
  const shownLimit = speedLimit > 0 ? convertSpeedForUnit(speedLimit, unit) : 0;
  const shownDte =
    dte !== null ? Math.round(convertDistanceForUnit(dte, unit)) : null;
  const speedUnitLbl = getSpeedUnitLabel(unit);
  const distUnitLbl = getDistanceUnitLabel(unit);
  const prevConnectedRef = useRef(false);
  const hasSweptRef = useRef(false);

  // Sync smooth numeric km/h readout during sweeps & live updates
  useEffect(() => {
    const id = speedAnim.addListener(({ value }) => {
      setDisplaySpeed(Math.round(value));
    });
    return () => speedAnim.removeListener(id);
  }, [speedAnim]);

  // Ignition self-test sweep (0 -> 140 -> liveSpeed) on mount & BLE connect
  useEffect(() => {
    const justConnected = !prevConnectedRef.current && isConnected;
    prevConnectedRef.current = isConnected;

    if (!hasSweptRef.current || justConnected) {
      hasSweptRef.current = true;
      speedAnim.setValue(0);
      needleAnim.setValue(0);

      Animated.parallel([
        Animated.sequence([
          Animated.timing(speedAnim, {
            toValue: MAP_BOUNDS.SPEED_MAX,
            duration: 380,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: false,
          }),
          Animated.timing(speedAnim, {
            toValue: clampedSpeed,
            duration: 420,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: false,
          }),
        ]),
        Animated.sequence([
          Animated.timing(needleAnim, {
            toValue: MAP_BOUNDS.SPEED_MAX,
            duration: 380,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(needleAnim, {
            toValue: clampedSpeed,
            duration: 420,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ]),
      ]).start();
      return;
    }

    Animated.parallel([
      Animated.timing(speedAnim, {
        toValue: clampedSpeed,
        duration: 280,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }),
      Animated.timing(needleAnim, {
        toValue: clampedSpeed,
        duration: 280,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [clampedSpeed, isConnected, speedAnim, needleAnim]);

  useEffect(() => {
    Animated.timing(fuelAnim, {
      toValue: clampedFuel,
      duration: 320,
      easing: Easing.out(Easing.quad),
      useNativeDriver: false,
    }).start();
  }, [clampedFuel, fuelAnim]);

  useEffect(() => {
    Animated.timing(battAnim, {
      toValue: clampedBattPct,
      duration: 320,
      easing: Easing.out(Easing.quad),
      useNativeDriver: false,
    }).start();
  }, [clampedBattPct, battAnim]);

  const speedOffset = speedAnim.interpolate({
    inputRange: [0, MAP_BOUNDS.SPEED_MAX],
    outputRange: [SPEEDO_ARC_LEN, 0],
    extrapolate: 'clamp',
  });

  const needleRotation = needleAnim.interpolate({
    inputRange: [0, MAP_BOUNDS.SPEED_MAX],
    outputRange: [`${START_DEG}deg`, `${END_DEG}deg`],
    extrapolate: 'clamp',
  });

  const fuelOffset = fuelAnim.interpolate({
    inputRange: [0, 100],
    outputRange: [MINI_ARC_LEN, 0],
    extrapolate: 'clamp',
  });

  const battOffset = battAnim.interpolate({
    inputRange: [0, 100],
    outputRange: [MINI_ARC_LEN, 0],
    extrapolate: 'clamp',
  });

  const { arcPath, ticks } = useMemo(() => {
    const startPt = polarToCartesian(CX, CY, R, START_DEG);
    const endPt = polarToCartesian(CX, CY, R, END_DEG);
    const d = `M ${startPt.x.toFixed(1)} ${startPt.y.toFixed(1)} A ${R} ${R} 0 1 1 ${endPt.x.toFixed(1)} ${endPt.y.toFixed(1)}`;

    const totalTicks = 28;
    const generated: Array<{
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      lx?: number;
      ly?: number;
      label?: string;
      isMajor: boolean;
    }> = [];

    for (let i = 0; i <= totalTicks; i += 1) {
      const kmh = i * 5;
      const angleDeg = START_DEG + (i / totalTicks) * SWEEP_DEG;
      const isMajor = kmh % 20 === 0;
      const pOut = polarToCartesian(CX, CY, 80, angleDeg);
      const pIn = polarToCartesian(CX, CY, isMajor ? 69 : 74, angleDeg);
      const pLbl = isMajor ? polarToCartesian(CX, CY, 56, angleDeg) : null;

      generated.push({
        x1: pOut.x,
        y1: pOut.y,
        x2: pIn.x,
        y2: pIn.y,
        lx: pLbl?.x,
        ly: pLbl ? pLbl.y + 3 : undefined,
        label: isMajor ? String(kmh) : undefined,
        isMajor,
      });
    }

    return { arcPath: d, ticks: generated };
  }, []);

  const isOverspeed =
    overspeed || (speedLimit > 0 && clampedSpeed > speedLimit);

  const speedColor = isOverspeed
    ? THEME.colors.critical
    : clampedSpeed > 105
    ? THEME.colors.warning
    : THEME.colors.accent;

  return (
    <View style={styles.card}>
      {/* Header Row */}
      <View style={styles.headerRow}>
        <Text style={styles.sectionLabel}>DIGITAL CLUSTER</Text>
        <View style={styles.headerBadges}>
          {isOverspeed && (
            <View style={styles.overspeedPill}>
              <Text style={styles.overspeedPillText}>
                {shownLimit > 0 ? `OVER ${shownLimit}` : 'OVERSPEED'}
              </Text>
            </View>
          )}
          <Pressable
            style={({ pressed }) => [
              styles.sourcePill,
              pressed && { opacity: 0.75 },
            ]}
            onPress={onToggleSpeedSource}
            disabled={!onToggleSpeedSource}
          >
            <Text style={styles.sourcePillText}>{speedSourceLabel}</Text>
          </Pressable>
        </View>
      </View>

      {/* Trio Row: Fuel Mini-Arc | Center Speedometer | 3S Battery Mini-Arc */}
      <View style={styles.trioRow}>
        {/* Left: Fuel */}
        <View style={styles.miniCol}>
          <View style={styles.miniArcBox}>
            <Svg width={72} height={54} viewBox="0 0 80 62">
              <Path
                d="M 10 52 A 30 30 0 0 1 70 52"
                fill="none"
                stroke="#2C2C2E"
                strokeWidth={7}
                strokeLinecap="round"
              />
              <AnimatedPath
                d="M 10 52 A 30 30 0 0 1 70 52"
                fill="none"
                stroke={
                  isLowFuel
                    ? 'rgba(255, 179, 0, 0.25)'
                    : 'rgba(200, 245, 38, 0.22)'
                }
                strokeWidth={12}
                strokeLinecap="round"
                strokeDasharray={`${MINI_ARC_LEN}`}
                strokeDashoffset={fuelOffset}
              />
              <AnimatedPath
                d="M 10 52 A 30 30 0 0 1 70 52"
                fill="none"
                stroke={isLowFuel ? THEME.colors.warning : THEME.colors.accent}
                strokeWidth={7}
                strokeLinecap="round"
                strokeDasharray={`${MINI_ARC_LEN}`}
                strokeDashoffset={fuelOffset}
              />
            </Svg>
            <View style={styles.miniIconCenter}>
              <Svg width={15} height={15} viewBox="0 0 24 24" fill="none">
                <Path
                  d="M3 22V6A2 2 0 0 1 5 4H13A2 2 0 0 1 15 6V22"
                  stroke="#FFFFFF"
                  strokeWidth={2}
                  strokeLinecap="round"
                />
                <Path
                  d="M15 10H17A2 2 0 0 1 19 12V16A2 2 0 0 0 21 18V9.83A2 2 0 0 0 20.41 8.41L18 6"
                  stroke="#FFFFFF"
                  strokeWidth={2}
                  strokeLinecap="round"
                />
                <Line
                  x1="6"
                  y1="10"
                  x2="12"
                  y2="10"
                  stroke="#FFFFFF"
                  strokeWidth={2}
                />
              </Svg>
            </View>
          </View>
          <Text style={styles.miniLabel}>Fuel</Text>
          <Text style={styles.miniValue}>{clampedFuel}%</Text>
          {isLowFuel ? (
            <View style={styles.lowFuelBadge}>
              <Text style={styles.lowFuelText}>LOW FUEL</Text>
            </View>
          ) : (
            dte !== null && (
              <Text style={styles.miniSub}>
                ~{shownDte} {distUnitLbl}
              </Text>
            )
          )}
        </View>

        {/* Center: 3D Recessed Radial Speedometer with Real Rotating Needle */}
        <View style={styles.speedoBox}>
          <Svg width={DIAL_SIZE} height={DIAL_SIZE} viewBox="0 0 220 220">
            <Defs>
              <RadialGradient id="dialBg" cx="50%" cy="46%" r="52%">
                <Stop offset="0%" stopColor="#1D1F22" />
                <Stop offset="70%" stopColor="#121315" />
                <Stop offset="100%" stopColor="#0A0A0B" />
              </RadialGradient>
            </Defs>

            {/* 3D Recessed Dial Face */}
            <Circle
              cx={CX}
              cy={CY}
              r={94}
              fill="url(#dialBg)"
              stroke="#27272A"
              strokeWidth={1.5}
            />

            {/* Outer Track */}
            <Path
              d={arcPath}
              fill="none"
              stroke="#242426"
              strokeWidth={3.5}
              strokeLinecap="round"
            />

            {/* Tick Marks & Numbers */}
            {ticks.map((t, idx) => (
              <React.Fragment key={idx}>
                <Line
                  x1={t.x1}
                  y1={t.y1}
                  x2={t.x2}
                  y2={t.y2}
                  stroke={t.isMajor ? '#8E8E93' : '#454549'}
                  strokeWidth={t.isMajor ? 1.8 : 1}
                  strokeLinecap="round"
                />
                {t.label && t.lx !== undefined && t.ly !== undefined && (
                  <SvgText
                    x={t.lx}
                    y={t.ly}
                    textAnchor="middle"
                    fill="#8E8E93"
                    fontSize="8.5"
                    fontWeight="600"
                  >
                    {t.label}
                  </SvgText>
                )}
              </React.Fragment>
            ))}

            {/* Soft Neon Halo Behind Active Arc */}
            <AnimatedPath
              d={arcPath}
              fill="none"
              stroke={
                isOverspeed
                  ? 'rgba(255, 59, 48, 0.28)'
                  : clampedSpeed > 105
                  ? 'rgba(255, 179, 0, 0.24)'
                  : 'rgba(200, 245, 38, 0.24)'
              }
              strokeWidth={11}
              strokeLinecap="round"
              strokeDasharray={`${SPEEDO_ARC_LEN}`}
              strokeDashoffset={speedOffset}
            />

            {/* Crisp Active Speed Arc */}
            <AnimatedPath
              d={arcPath}
              fill="none"
              stroke={speedColor}
              strokeWidth={4.5}
              strokeLinecap="round"
              strokeDasharray={`${SPEEDO_ARC_LEN}`}
              strokeDashoffset={speedOffset}
            />
          </Svg>

          {/* Native-Thread 60fps Rotating Speedometer Needle */}
          <Animated.View
            pointerEvents="none"
            style={[
              styles.needleOverlay,
              { transform: [{ rotate: needleRotation }] },
            ]}
          >
            <Svg width={DIAL_SIZE} height={DIAL_SIZE} viewBox="0 0 220 220">
              {/* Soft needle glow */}
              <Polygon
                points={`${CX + 38},${CY - 3.5} ${CX + 79},${CY} ${CX + 38},${CY + 3.5}`}
                fill={
                  isOverspeed
                    ? 'rgba(255, 59, 48, 0.30)'
                    : 'rgba(200, 245, 38, 0.28)'
                }
              />
              {/* Sharp illuminated needle pointer */}
              <Polygon
                points={`${CX + 40},${CY - 2} ${CX + 78},${CY} ${CX + 40},${CY + 2}`}
                fill={speedColor}
              />
            </Svg>
          </Animated.View>

          {/* Inner 3D Recessed Digital Hub */}
          <View
            style={[
              styles.hubCircle,
              isOverspeed && { borderColor: THEME.colors.critical },
            ]}
            pointerEvents="none"
          >
            <Text
              style={[
                styles.speedNum,
                isOverspeed && { color: THEME.colors.critical },
              ]}
            >
              {shownSpeedVal}
            </Text>
            <Text
              style={[
                styles.speedUnit,
                isOverspeed && { color: THEME.colors.critical },
              ]}
            >
              {isOverspeed ? 'LIMIT' : speedUnitLbl}
            </Text>
          </View>
        </View>

        {/* Right: 3S Battery */}
        <View style={styles.miniCol}>
          <View style={styles.miniArcBox}>
            <Svg width={72} height={54} viewBox="0 0 80 62">
              <Path
                d="M 10 52 A 30 30 0 0 1 70 52"
                fill="none"
                stroke="#2C2C2E"
                strokeWidth={7}
                strokeLinecap="round"
              />
              <AnimatedPath
                d="M 10 52 A 30 30 0 0 1 70 52"
                fill="none"
                stroke={
                  isLowBatt
                    ? 'rgba(255, 59, 48, 0.25)'
                    : 'rgba(200, 245, 38, 0.22)'
                }
                strokeWidth={12}
                strokeLinecap="round"
                strokeDasharray={`${MINI_ARC_LEN}`}
                strokeDashoffset={battOffset}
              />
              <AnimatedPath
                d="M 10 52 A 30 30 0 0 1 70 52"
                fill="none"
                stroke={isLowBatt ? THEME.colors.critical : THEME.colors.accent}
                strokeWidth={7}
                strokeLinecap="round"
                strokeDasharray={`${MINI_ARC_LEN}`}
                strokeDashoffset={battOffset}
              />
            </Svg>
            <View style={styles.miniIconCenter}>
              <Svg width={15} height={15} viewBox="0 0 24 24" fill="none">
                <Rect
                  x="2"
                  y="7"
                  width="18"
                  height="10"
                  rx="2"
                  stroke="#FFFFFF"
                  strokeWidth={2}
                />
                <Line
                  x1="22"
                  y1="11"
                  x2="22"
                  y2="13"
                  stroke="#FFFFFF"
                  strokeWidth={2.2}
                  strokeLinecap="round"
                />
              </Svg>
            </View>
          </View>
          <Text style={styles.miniLabel}>{batt.toFixed(1)}V</Text>
          <Text style={styles.miniValue}>{clampedBattPct}%</Text>
          {charging === 1 ? (
            <View style={styles.chgBadge}>
              <Text style={styles.chgText}>CHG</Text>
            </View>
          ) : (
            isLowBatt && (
              <View style={styles.lowBattBadge}>
                <Text style={styles.lowBattText}>LOW BATT</Text>
              </View>
            )
          )}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderTopColor: 'rgba(255, 255, 255, 0.11)',
    borderWidth: 1,
    borderRadius: THEME.radius.card,
    paddingHorizontal: 10,
    paddingTop: 12,
    paddingBottom: 14,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.55,
    shadowRadius: 18,
    elevation: 10,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
    marginBottom: 4,
  },
  sectionLabel: {
    color: THEME.colors.textSecondary,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1,
  },
  sourcePill: {
    backgroundColor: THEME.colors.accentSurface,
    borderColor: THEME.colors.accentBorder,
    borderWidth: 1,
    borderRadius: THEME.radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  sourcePillText: {
    color: THEME.colors.accent,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  trioRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingTop: 2,
  },
  miniCol: {
    width: 72,
    alignItems: 'center',
    marginBottom: 8,
  },
  miniArcBox: {
    width: 72,
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniIconCenter: {
    position: 'absolute',
    bottom: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniLabel: {
    color: THEME.colors.textSecondary,
    fontSize: 10,
    fontWeight: '500',
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  miniValue: {
    color: THEME.colors.textPrimary,
    fontSize: 12,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  lowFuelBadge: {
    marginTop: 3,
    backgroundColor: THEME.colors.warning,
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  lowFuelText: {
    color: '#0E0E0E',
    fontSize: 8,
    fontWeight: '900',
  },
  lowBattBadge: {
    marginTop: 3,
    backgroundColor: THEME.colors.critical,
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  lowBattText: {
    color: '#FFFFFF',
    fontSize: 8,
    fontWeight: '900',
  },
  chgBadge: {
    marginTop: 3,
    backgroundColor: THEME.colors.accentSurface,
    borderColor: THEME.colors.accentBorder,
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  chgText: {
    color: THEME.colors.accent,
    fontSize: 8,
    fontWeight: '900',
  },
  speedoBox: {
    width: DIAL_SIZE,
    height: DIAL_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: -8,
  },
  needleOverlay: {
    position: 'absolute',
    width: DIAL_SIZE,
    height: DIAL_SIZE,
    top: 0,
    left: 0,
  },
  hubCircle: {
    position: 'absolute',
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#141518',
    borderWidth: 1.5,
    borderColor: '#2E3036',
    borderTopColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.75,
    shadowRadius: 10,
    elevation: 8,
  },
  speedNum: {
    color: THEME.colors.textPrimary,
    fontSize: 28,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
    lineHeight: 32,
  },
  speedUnit: {
    color: THEME.colors.textSecondary,
    fontSize: 10,
    fontWeight: '600',
  },
  miniSub: {
    color: THEME.colors.textSecondary,
    fontSize: 9.5,
    fontWeight: '700',
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  headerBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  overspeedPill: {
    backgroundColor: THEME.colors.criticalDim,
    borderColor: THEME.colors.critical,
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  overspeedPillText: {
    color: THEME.colors.critical,
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
});
