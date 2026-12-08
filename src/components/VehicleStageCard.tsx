import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, {
  Defs,
  Ellipse,
  G,
  Line,
  LinearGradient,
  Path,
  Polygon,
  Polyline,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import { THEME } from '../constants/theme';

interface VehicleStageCardProps {
  lean: number;
  speed: number;
  crash: 0 | 1;
  isDemoRunning: boolean;
  isConnected: boolean;
  onStandby: () => void;
  onOpenScanner: () => void;
  onToggleDemo: () => void;
  onTestBeep: () => void;
  onOpenDiagnostics: () => void;
}

export const VehicleStageCard: React.FC<VehicleStageCardProps> = ({
  lean,
  speed,
  crash,
  isDemoRunning,
  isConnected,
  onStandby,
  onOpenScanner,
  onToggleDemo,
  onTestBeep,
  onOpenDiagnostics,
}) => {
  const clampedLean = Math.max(-60, Math.min(60, lean));
  const clampedSpeed = Math.max(0, Math.min(140, speed));
  const isTiltAlert = crash === 1 || Math.abs(clampedLean) > 45;
  const formattedLean =
    clampedLean > 0 ? `+${clampedLean}°` : `${clampedLean}°`;

  // Smooth spring animations for 3D vehicle roll/pitch & suspension float
  const leanAnim = useRef(new Animated.Value(clampedLean)).current;
  const floatAnim = useRef(new Animated.Value(0)).current;
  const ringPulseAnim = useRef(new Animated.Value(0)).current;
  const speedStreakAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.spring(leanAnim, {
      toValue: clampedLean,
      friction: 7,
      tension: 55,
      useNativeDriver: true,
    }).start();
  }, [clampedLean, leanAnim]);

  useEffect(() => {
    const floatLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim, {
          toValue: 1,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(floatAnim, {
          toValue: 0,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );

    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(ringPulseAnim, {
          toValue: 1,
          duration: 1600,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(ringPulseAnim, {
          toValue: 0,
          duration: 1600,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    );

    floatLoop.start();
    pulseLoop.start();
    return () => {
      floatLoop.stop();
      pulseLoop.stop();
    };
  }, [floatAnim, ringPulseAnim]);

  useEffect(() => {
    if (clampedSpeed <= 3) {
      speedStreakAnim.setValue(0);
      return;
    }
    const duration = Math.max(260, 950 - clampedSpeed * 5);
    const streakLoop = Animated.loop(
      Animated.timing(speedStreakAnim, {
        toValue: 1,
        duration,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );
    streakLoop.start();
    return () => streakLoop.stop();
  }, [clampedSpeed, speedStreakAnim]);

  const vehicleTranslateY = floatAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -3.5],
  });

  const vehicleRotateZ = leanAnim.interpolate({
    inputRange: [-60, 0, 60],
    outputRange: ['-16deg', '0deg', '16deg'],
  });

  const vehicleRotateY = leanAnim.interpolate({
    inputRange: [-60, 0, 60],
    outputRange: ['-14deg', '0deg', '14deg'],
  });

  const shadowShiftX = leanAnim.interpolate({
    inputRange: [-60, 0, 60],
    outputRange: [-12, 0, 12],
  });

  const ringGlowOpacity = ringPulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.55, 1],
  });

  const ringScale = ringPulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.985, 1.02],
  });

  const streakTranslateY = speedStreakAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-18, 22],
  });

  const streakOpacity = speedStreakAnim.interpolate({
    inputRange: [0, 0.3, 0.85, 1],
    outputRange: [0, 0.7, 0.5, 0],
  });

  const speedActive = clampedSpeed > 3;

  return (
    <View style={styles.card}>
      {/* Top Row */}
      <View style={styles.topRow}>
        <View style={styles.titleWrap}>
          <Text style={styles.sectionLabel}>VEHICLE STAGE</Text>
          {speedActive && (
            <View style={styles.motionBadge}>
              <Text style={styles.motionBadgeText}>IN MOTION</Text>
            </View>
          )}
        </View>
        <View style={styles.badgesRow}>
          {isTiltAlert && (
            <View style={styles.tiltAlertPill}>
              <Text style={styles.tiltAlertText}>TILT ALERT</Text>
            </View>
          )}
          <View
            style={[
              styles.leanBadge,
              isTiltAlert && styles.leanBadgeAlert,
            ]}
          >
            <Text
              style={[
                styles.leanBadgeText,
                isTiltAlert && { color: '#FFFFFF' },
              ]}
            >
              {formattedLean}
            </Text>
          </View>
        </View>
      </View>

      {/* 3D Perspective Neon Lime Stage + Rear Sports Silhouette */}
      <View style={styles.stageBox}>
        {/* Ambient Radial Lime Glow */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.ambientFloorGlow,
            {
              opacity: ringGlowOpacity,
              transform: [{ scale: ringScale }],
            },
          ]}
        />

        {/* Speed-Reactive Road Motion Streaks */}
        {speedActive && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.streaksLayer,
              {
                opacity: streakOpacity,
                transform: [{ translateY: streakTranslateY }],
              },
            ]}
          >
            <View style={[styles.streakLine, { left: 74 }]} />
            <View style={[styles.streakLine, { right: 74 }]} />
            <View
              style={[
                styles.streakLine,
                { left: 108, height: 14, opacity: 0.5 },
              ]}
            />
            <View
              style={[
                styles.streakLine,
                { right: 108, height: 14, opacity: 0.5 },
              ]}
            />
          </Animated.View>
        )}

        {/* Base 3D Perspective Glowing Platform SVG */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.platformLayer,
            {
              opacity: ringGlowOpacity,
              transform: [{ scale: ringScale }],
            },
          ]}
        >
          <Svg width="100%" height={164} viewBox="0 0 300 165">
            <Defs>
              <LinearGradient id="ringGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <Stop offset="0%" stopColor="#3F4D12" stopOpacity="0.35" />
                <Stop offset="50%" stopColor="#D4FF00" stopOpacity="1" />
                <Stop offset="100%" stopColor="#3F4D12" stopOpacity="0.35" />
              </LinearGradient>
              <RadialGradient id="stageFloor" cx="50%" cy="50%" r="50%">
                <Stop offset="0%" stopColor="#C8F526" stopOpacity="0.28" />
                <Stop offset="70%" stopColor="#C8F526" stopOpacity="0.06" />
                <Stop offset="100%" stopColor="#0E0E0E" stopOpacity="0" />
              </RadialGradient>
            </Defs>

            {/* Distant Headlight Reflection */}
            <G opacity={0.55}>
              <Ellipse cx={136} cy={22} rx={10} ry={2.4} fill="#C8F526" />
              <Ellipse cx={164} cy={22} rx={10} ry={2.4} fill="#C8F526" />
              <Path
                d="M126 18 Q150 9 174 18"
                stroke="#333B22"
                strokeWidth={2}
                fill="none"
              />
            </G>

            {/* 3D Perspective Neon Lime Platform */}
            <Ellipse cx={150} cy={128} rx={120} ry={25} fill="url(#stageFloor)" />
            <Ellipse
              cx={150}
              cy={128}
              rx={120}
              ry={25}
              fill="none"
              stroke="rgba(200,245,38,0.22)"
              strokeWidth={8}
            />
            <Ellipse
              cx={150}
              cy={128}
              rx={120}
              ry={25}
              fill="none"
              stroke="url(#ringGrad)"
              strokeWidth={3.4}
            />
          </Svg>
        </Animated.View>

        {/* Dynamic Ground Shadow (shifts in 3D with lean) */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.groundShadowLayer,
            {
              transform: [{ translateX: shadowShiftX }],
            },
          ]}
        >
          <Svg width="100%" height={164} viewBox="0 0 300 165">
            <Ellipse cx={150} cy={125} rx={68} ry={11} fill="#000000" opacity={0.85} />
            <Ellipse cx={150} cy={126} rx={52} ry={6} fill="#C8F526" opacity={0.14} />
          </Svg>
        </Animated.View>

        {/* True 3D Perspective Animated Vehicle Layer */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.vehicleLayer,
            {
              transform: [
                { perspective: 700 },
                { rotateX: '6deg' },
                { rotateY: vehicleRotateY },
                { rotateZ: vehicleRotateZ },
                { translateY: vehicleTranslateY },
              ],
            },
          ]}
        >
          <Svg width="100%" height={164} viewBox="0 0 300 165">
            <Defs>
              <LinearGradient id="carBody" x1="0%" y1="0%" x2="0%" y2="100%">
                <Stop offset="0%" stopColor="#353A44" />
                <Stop offset="48%" stopColor="#1A1D24" />
                <Stop offset="100%" stopColor="#090A0D" />
              </LinearGradient>
              <LinearGradient id="glassGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <Stop offset="0%" stopColor="#1D222B" />
                <Stop offset="100%" stopColor="#07080A" />
              </LinearGradient>
              <RadialGradient id="tailGlow" cx="50%" cy="50%" r="50%">
                <Stop offset="0%" stopColor="#FF3B30" stopOpacity="0.65" />
                <Stop offset="100%" stopColor="#FF3B30" stopOpacity="0" />
              </RadialGradient>
            </Defs>

            {/* Rear Tires */}
            <Rect
              x={92}
              y={97}
              width={18}
              height={28}
              rx={5}
              fill="#0A0A0A"
              stroke="#2A2D34"
              strokeWidth={1}
            />
            <Rect
              x={190}
              y={97}
              width={18}
              height={28}
              rx={5}
              fill="#0A0A0A"
              stroke="#2A2D34"
              strokeWidth={1}
            />

            {/* Cabin & Glass Reflection */}
            <Path
              d="M114 66 L124 46 C128 41 172 41 176 46 L186 66 Z"
              fill="#111318"
              stroke="#3E444F"
              strokeWidth={1.4}
            />
            <Path
              d="M122 64 L129 49 C133 46 167 46 171 49 L178 64 Z"
              fill="url(#glassGrad)"
            />
            {/* Roof Specular Rim */}
            <Path
              d="M128 44 Q150 42 172 44"
              stroke="rgba(255,255,255,0.22)"
              strokeWidth={1.2}
              fill="none"
            />

            {/* Side Mirrors */}
            <Path d="M107 62 L97 60 L100 66 L109 67 Z" fill="#2A2E38" />
            <Path d="M193 62 L203 60 L200 66 L191 67 Z" fill="#2A2E38" />

            {/* Wide Rear Body / Haunches */}
            <Path
              d="M90 88 C90 73 102 65 114 64 L186 64 C198 65 210 73 210 88 L208 112 C208 116 204 118 198 118 L102 118 C96 118 92 116 92 112 Z"
              fill="url(#carBody)"
              stroke="#434A57"
              strokeWidth={1.2}
            />

            {/* Glowing Red Tail-light Halos */}
            <Ellipse cx={112} cy={84} rx={22} ry={9} fill="url(#tailGlow)" />
            <Ellipse cx={188} cy={84} rx={22} ry={9} fill="url(#tailGlow)" />

            {/* Crisp LED Tail-light Bar */}
            <Path d="M97 82 L124 82 L127 86 L97 86 Z" fill="#FF3B30" />
            <Path d="M203 82 L176 82 L173 86 L203 86 Z" fill="#FF3B30" />
            <Line
              x1={124}
              y1={84}
              x2={176}
              y2={84}
              stroke="#FF3B30"
              strokeWidth={2.2}
              opacity={0.9}
            />

            {/* License Plate / Diffuser */}
            <Rect
              x={132}
              y={96}
              width={36}
              height={10}
              rx={2}
              fill="#22252B"
              stroke="#454B57"
              strokeWidth={0.9}
            />
            <Path d="M110 114 L190 114 L186 118 L114 118 Z" fill="#0B0C0E" />
          </Svg>
        </Animated.View>

        {/* Left Floating Action: Standby / Lock */}
        <Pressable
          style={({ pressed }) => [
            styles.floatBtnLeft,
            pressed && styles.btnPressed,
          ]}
          hitSlop={8}
          onPress={onStandby}
        >
          <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
            <Rect
              x="3"
              y="11"
              width="18"
              height="11"
              rx="2"
              stroke="#FFFFFF"
              strokeWidth={2.2}
            />
            <Path
              d="M7 11V7A5 5 0 0 1 17 7V11"
              stroke="#FFFFFF"
              strokeWidth={2.2}
              strokeLinecap="round"
            />
          </Svg>
        </Pressable>

        {/* Right Floating Action: Glowing Neon Lime BLE Link */}
        <Pressable
          style={({ pressed }) => [
            styles.floatBtnRight,
            isConnected && styles.floatBtnRightActive,
            pressed && styles.btnPressed,
          ]}
          hitSlop={8}
          onPress={onOpenScanner}
        >
          <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
            <Polyline
              points="6.5 6.5 17.5 17.5 12 23 12 1 17.5 6.5 6.5 17.5"
              stroke="#0E0E0E"
              strokeWidth={2.4}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </Pressable>
      </View>

      {/* 3 Circular Matte-Dark Quick-Action Buttons */}
      <View style={styles.qaRow}>
        <Pressable
          style={({ pressed }) => [styles.qaItem, pressed && styles.btnPressed]}
          hitSlop={8}
          onPress={onToggleDemo}
        >
          <View
            style={[styles.qaCircle, isDemoRunning && styles.qaCircleActive]}
          >
            <Svg width={15} height={15} viewBox="0 0 24 24">
              {isDemoRunning ? (
                <Rect
                  x="6"
                  y="6"
                  width="12"
                  height="12"
                  rx="2"
                  fill="#0E0E0E"
                />
              ) : (
                <Polygon points="6 4 20 12 6 20 6 4" fill="#FFFFFF" />
              )}
            </Svg>
          </View>
          <Text
            style={[
              styles.qaLabel,
              isDemoRunning && { color: THEME.colors.accent },
            ]}
          >
            {isDemoRunning ? 'Stop Demo' : 'Demo'}
          </Text>
        </Pressable>

        <Pressable
          style={({ pressed }) => [styles.qaItem, pressed && styles.btnPressed]}
          hitSlop={8}
          onPress={onTestBeep}
        >
          <View style={styles.qaCircle}>
            <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
              <Polygon
                points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"
                stroke="#FFFFFF"
                strokeWidth={2}
                strokeLinejoin="round"
              />
              <Path
                d="M15.54 8.46A5 5 0 0 1 15.54 15.54"
                stroke="#FFFFFF"
                strokeWidth={2}
                strokeLinecap="round"
              />
              <Path
                d="M19.07 4.93A10 10 0 0 1 19.07 19.07"
                stroke="#FFFFFF"
                strokeWidth={2}
                strokeLinecap="round"
              />
            </Svg>
          </View>
          <Text style={styles.qaLabel}>Beep</Text>
        </Pressable>

        <Pressable
          style={({ pressed }) => [styles.qaItem, pressed && styles.btnPressed]}
          hitSlop={8}
          onPress={onOpenDiagnostics}
        >
          <View style={styles.qaCircle}>
            <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
              <Polyline
                points="4 17 10 11 4 5"
                stroke="#FFFFFF"
                strokeWidth={2.2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <Line
                x1="12"
                y1="19"
                x2="20"
                y2="19"
                stroke="#FFFFFF"
                strokeWidth={2.2}
                strokeLinecap="round"
              />
            </Svg>
          </View>
          <Text style={styles.qaLabel}>Diagnostics</Text>
        </Pressable>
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
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 16,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.55,
    shadowRadius: 18,
    elevation: 10,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  titleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionLabel: {
    color: THEME.colors.textSecondary,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1,
  },
  motionBadge: {
    backgroundColor: THEME.colors.accentSurface,
    borderColor: THEME.colors.accentBorder,
    borderWidth: 1,
    borderRadius: THEME.radius.pill,
    paddingHorizontal: 7,
    paddingVertical: 1.5,
  },
  motionBadgeText: {
    color: THEME.colors.accent,
    fontSize: 8.5,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  badgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  tiltAlertPill: {
    backgroundColor: THEME.colors.critical,
    borderRadius: THEME.radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  tiltAlertText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  leanBadge: {
    backgroundColor: THEME.colors.accentSurface,
    borderColor: THEME.colors.accentBorder,
    borderWidth: 1,
    borderRadius: THEME.radius.pill,
    paddingHorizontal: 9,
    paddingVertical: 2,
  },
  leanBadgeAlert: {
    backgroundColor: THEME.colors.critical,
    borderColor: THEME.colors.critical,
  },
  leanBadgeText: {
    color: THEME.colors.accent,
    fontSize: 11,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  stageBox: {
    height: 164,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  ambientFloorGlow: {
    position: 'absolute',
    bottom: 18,
    width: 220,
    height: 48,
    borderRadius: 110,
    backgroundColor: 'rgba(200, 245, 38, 0.10)',
  },
  streaksLayer: {
    position: 'absolute',
    top: 66,
    left: 0,
    right: 0,
    height: 64,
  },
  streakLine: {
    position: 'absolute',
    width: 2,
    height: 22,
    borderRadius: 1,
    backgroundColor: THEME.colors.accent,
  },
  platformLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  groundShadowLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  vehicleLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  floatBtnLeft: {
    position: 'absolute',
    left: 2,
    bottom: 28,
    zIndex: 10,
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#2C2C2E',
    borderWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.20)',
    borderColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.55,
    shadowRadius: 8,
    elevation: 8,
  },
  floatBtnRight: {
    position: 'absolute',
    right: 2,
    bottom: 28,
    zIndex: 10,
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: THEME.colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: THEME.colors.accent,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.55,
    shadowRadius: 12,
    elevation: 10,
  },
  floatBtnRightActive: {
    backgroundColor: THEME.colors.accentBright,
  },
  btnPressed: {
    transform: [{ scale: 0.94 }],
    opacity: 0.85,
  },
  qaRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 28,
    marginTop: 4,
  },
  qaItem: {
    alignItems: 'center',
    gap: 6,
  },
  qaCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: THEME.colors.surfacePill,
    borderWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.16)',
    borderColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.45,
    shadowRadius: 6,
    elevation: 6,
  },
  qaCircleActive: {
    backgroundColor: THEME.colors.accent,
    borderColor: THEME.colors.accentBright,
    shadowColor: THEME.colors.accent,
    shadowOpacity: 0.5,
    shadowRadius: 10,
    elevation: 9,
  },
  qaLabel: {
    color: THEME.colors.textSecondary,
    fontSize: 10.5,
    fontWeight: '600',
  },
});
