import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useNavigation } from '@react-navigation/native';
import React, { useEffect, useRef } from 'react';
import {
  Alert,
  Animated,
  Easing,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { ClusterMapPreview } from '../components/ClusterMapPreview';
import { ClusterModeCard } from '../components/ClusterModeCard';
import { NavArrow } from '../components/NavArrow';
import { RadialClusterCard } from '../components/RadialClusterCard';
import { VehicleStageCard } from '../components/VehicleStageCard';
import { THEME } from '../constants/theme';
import { bleService } from '../services/bleService';
import { useClusterStore } from '../store/useClusterStore';

type RootTabParamList = {
  Dashboard: undefined;
  Navigation: undefined;
  Diagnostics: undefined;
};

export const DashboardScreen: React.FC = () => {
  const navigation = useNavigation<BottomTabNavigationProp<RootTabParamList>>();
  const connectionStatus = useClusterStore((s) => s.connectionStatus);
  const telemetry = useClusterStore((s) => s.telemetry);
  const activeNav = useClusterStore((s) => s.activeNav);
  const isDemoRunning = useClusterStore((s) => s.isDemoRunning);
  const buzzerMuted = useClusterStore((s) => s.buzzerMuted);
  const setScanModalOpen = useClusterStore((s) => s.setScanModalOpen);
  const triggerCrashTest = useClusterStore((s) => s.triggerCrashTest);

  const isConnected = connectionStatus === 'connected';
  const hasHardwareSpeed = telemetry.speed !== null;
  const resolvedSpeed = hasHardwareSpeed
    ? telemetry.speed!
    : activeNav.speed !== undefined
    ? activeNav.speed
    : 0;
  const speedSourceLabel = hasHardwareSpeed
    ? 'HARDWARE RX'
    : activeNav.speed !== undefined
    ? 'NAV SYNC'
    : 'IDLE';

  // Staggered cockpit boot-up animation (6 cards)
  const cardAnims = useRef([
    new Animated.Value(0),
    new Animated.Value(0),
    new Animated.Value(0),
    new Animated.Value(0),
    new Animated.Value(0),
    new Animated.Value(0),
  ]).current;

  useEffect(() => {
    Animated.stagger(
      80,
      cardAnims.map((anim) =>
        Animated.timing(anim, {
          toValue: 1,
          duration: 420,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        })
      )
    ).start();
  }, [cardAnims]);

  const cardStyle = (anim: Animated.Value) => ({
    opacity: anim,
    transform: [
      {
        translateY: anim.interpolate({
          inputRange: [0, 1],
          outputRange: [18, 0],
        }),
      },
      {
        scale: anim.interpolate({
          inputRange: [0, 1],
          outputRange: [0.97, 1],
        }),
      },
    ],
  });

  const handleStandby = () => {
    if (!isConnected) {
      Alert.alert(
        'Cluster Disconnected',
        'Connect to VisteonCluster first to send standby.'
      );
      return;
    }
    void bleService.clearNavigation('Standby');
  };

  const handleTestBeep = () => {
    if (!isConnected) {
      Alert.alert(
        'Cluster Disconnected',
        'Connect to VisteonCluster first to send a test beep.'
      );
      return;
    }
    void bleService.clearNavigation('Connected');
  };

  const handleQuickDemo = () => {
    if (!isConnected) {
      setScanModalOpen(true);
      return;
    }
    navigation.navigate('Navigation');
  };

  const navSubtitle =
    activeNav.direction === 'READY'
      ? 'Standby mode'
      : `in ${activeNav.distance} ${activeNav.direction.toLowerCase()} • ${activeNav.street}`;

  const lastUpdateLabel = telemetry.lastUpdated
    ? new Date(telemetry.lastUpdated).toLocaleTimeString()
    : 'Awaiting telemetry...';

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* 0. Charlie F4 Brand Emblem Card */}
      <Animated.View style={[styles.brandCard, cardStyle(cardAnims[0])]}>
        <View style={styles.brandCardLeft}>
          <View style={styles.brandLogoFrame}>
            <Image
              source={require('../../assets/header-logo.png')}
              style={styles.brandLogoImg}
              resizeMode="cover"
            />
          </View>
          <View style={styles.brandTextWrap}>
            <Text style={styles.brandHeading}>CHARLIE F4</Text>
            <Text style={styles.brandTagline}>
              Smart Digital Cluster • ESP32-S3 Cockpit
            </Text>
          </View>
        </View>
        <View
          style={[
            styles.brandStatusBadge,
            isConnected && styles.brandStatusBadgeOnline,
          ]}
        >
          <View
            style={[
              styles.brandStatusDot,
              isConnected && styles.brandStatusDotOnline,
            ]}
          />
          <Text
            style={[
              styles.brandStatusText,
              isConnected && styles.brandStatusTextOnline,
            ]}
          >
            {isConnected ? 'LIVE' : 'STANDBY'}
          </Text>
        </View>
      </Animated.View>

      {/* 1. Crash Guard Card */}
      <Animated.View style={[styles.crashGuardCard, cardStyle(cardAnims[1])]}>
        <View style={styles.crashGuardLeft}>
          <View style={styles.crashIconBox}>
            <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
              <Path
                d="M12 2L4 5V11.09C4 16.14 7.41 20.85 12 22C16.59 20.85 20 16.14 20 11.09V5L12 2Z"
                fill={THEME.colors.critical}
              />
              <Line
                x1="12"
                y1="8"
                x2="12"
                y2="13"
                stroke="#1B1B1B"
                strokeWidth={2.2}
                strokeLinecap="round"
              />
              <Circle cx="12" cy="16" r="1.2" fill="#1B1B1B" />
            </Svg>
          </View>
          <View>
            <Text style={styles.crashTitle}>Crash Guard</Text>
            <Text style={styles.crashSubtitle}>
              MPU6050 active • Tilt &amp; impact
            </Text>
          </View>
        </View>

        <Pressable
          style={({ pressed }) => [
            styles.limeTogglePill,
            pressed && { opacity: 0.78, transform: [{ scale: 0.95 }] },
          ]}
          hitSlop={8}
          onPress={triggerCrashTest}
        >
          <View style={styles.limeToggleKnob} />
        </Pressable>
      </Animated.View>

      {/* 2. Hero 3D Vehicle Stage Card */}
      <Animated.View style={cardStyle(cardAnims[2])}>
        <VehicleStageCard
          lean={telemetry.lean}
          pitch={telemetry.pitch}
          speed={resolvedSpeed}
          crash={telemetry.crash}
          isDemoRunning={isDemoRunning}
          isConnected={isConnected}
          buzzerMuted={buzzerMuted}
          onStandby={handleStandby}
          onOpenScanner={() => setScanModalOpen(true)}
          onToggleDemo={handleQuickDemo}
          onToggleMute={() => void bleService.setBuzzerMuted(!buzzerMuted)}
          onTestBeep={handleTestBeep}
          onOpenDiagnostics={() => navigation.navigate('Diagnostics')}
        />
      </Animated.View>

      {/* 3. Signature Radial Cluster Gauge Trio (Needle Sweep + Fuel + Battery) */}
      <Animated.View style={cardStyle(cardAnims[3])}>
        <RadialClusterCard
          speed={resolvedSpeed}
          speedSourceLabel={speedSourceLabel}
          fuel={telemetry.fuel}
          batt={telemetry.batt}
          battPct={telemetry.battPct}
          charging={telemetry.charging}
          isConnected={isConnected}
        />
      </Animated.View>

      {/* 4. Buzzer Mute & Riding/Display Mode Switcher (Below Speed) */}
      <Animated.View style={cardStyle(cardAnims[4])}>
        <ClusterModeCard />
      </Animated.View>

      {/* 5. Active Navigation & Dark Vector Map Card */}
      <Animated.View style={[styles.mapCard, cardStyle(cardAnims[5])]}>
        <View style={styles.mapCardHeader}>
          <NavArrow direction={activeNav.direction} size={22} />
          <View style={styles.mapHeaderText}>
            <View style={styles.mapHeaderTop}>
              <Text style={styles.mapDistText}>{activeNav.distance}</Text>
              <View style={styles.dirBadge}>
                <Text style={styles.dirBadgeText}>{activeNav.direction}</Text>
              </View>
            </View>
            <Text style={styles.mapSubText} numberOfLines={1}>
              {navSubtitle}
            </Text>
          </View>
        </View>

        <ClusterMapPreview
          points={activeNav.points ?? []}
          height={168}
          variant="hero"
        />

        <View style={styles.mapFooter}>
          <View style={styles.mapFooterRow}>
            <View style={styles.mapFooterMeta}>
              <Text style={styles.destTitle} numberOfLines={1}>
                {activeNav.street}
              </Text>
              <Text style={styles.destSub} numberOfLines={1}>
                {isConnected
                  ? `Cluster Synced • ${lastUpdateLabel}`
                  : 'Connect VisteonCluster to stream'}
              </Text>
            </View>

            <Pressable
              style={({ pressed }) => [
                styles.searchCircleBtn,
                pressed && { opacity: 0.8, transform: [{ scale: 0.92 }] },
              ]}
              hitSlop={8}
              onPress={() => navigation.navigate('Navigation')}
            >
              <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
                <Circle
                  cx="11"
                  cy="11"
                  r="7"
                  stroke="#0E0E0E"
                  strokeWidth={2.5}
                />
                <Line
                  x1="21"
                  y1="21"
                  x2="16.65"
                  y2="16.65"
                  stroke="#0E0E0E"
                  strokeWidth={2.5}
                  strokeLinecap="round"
                />
              </Svg>
            </Pressable>
          </View>

          <View style={styles.progressRow}>
            <Text style={styles.progressMeta}>{activeNav.distance}</Text>
            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  {
                    width:
                      activeNav.direction === 'ARRIVED'
                        ? '100%'
                        : activeNav.points && activeNav.points.length > 0
                        ? '66%'
                        : '12%',
                  },
                ]}
              />
            </View>
            <Text style={styles.progressMeta}>
              {activeNav.speed !== undefined ? `${activeNav.speed} km/h` : '--'}
            </Text>
          </View>
        </View>
      </Animated.View>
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
    paddingBottom: 24,
  },
  brandCard: {
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.accentBorder,
    borderTopColor: 'rgba(200, 230, 74, 0.28)',
    borderWidth: 1,
    borderRadius: THEME.radius.card,
    paddingHorizontal: 14,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.45,
    shadowRadius: 14,
    elevation: 7,
  },
  brandCardLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  brandLogoFrame: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: '#0A0D12',
    borderWidth: 1,
    borderColor: THEME.colors.accentBorder,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandLogoImg: {
    width: 48,
    height: 48,
  },
  brandTextWrap: {
    flex: 1,
  },
  brandHeading: {
    color: THEME.colors.textPrimary,
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 1.2,
  },
  brandTagline: {
    color: THEME.colors.textSecondary,
    fontSize: 10.5,
    marginTop: 2,
  },
  brandStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: THEME.radius.pill,
    backgroundColor: THEME.colors.surfaceElevated,
    borderWidth: 1,
    borderColor: THEME.colors.border,
  },
  brandStatusBadgeOnline: {
    backgroundColor: THEME.colors.accentSurface,
    borderColor: THEME.colors.accentBorder,
  },
  brandStatusDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: THEME.colors.textMuted,
  },
  brandStatusDotOnline: {
    backgroundColor: THEME.colors.accent,
  },
  brandStatusText: {
    color: THEME.colors.textSecondary,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  brandStatusTextOnline: {
    color: THEME.colors.accent,
  },
  crashGuardCard: {
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderTopColor: 'rgba(255, 255, 255, 0.11)',
    borderWidth: 1,
    borderRadius: THEME.radius.card,
    paddingHorizontal: 14,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.45,
    shadowRadius: 14,
    elevation: 7,
  },
  crashGuardLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  crashIconBox: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: '#251A1A',
    borderColor: 'rgba(255, 59, 48, 0.30)',
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  crashTitle: {
    color: THEME.colors.textPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  crashSubtitle: {
    color: THEME.colors.textSecondary,
    fontSize: 10.5,
    marginTop: 1,
  },
  limeTogglePill: {
    width: 44,
    height: 24,
    borderRadius: 12,
    backgroundColor: THEME.colors.border,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    padding: 2,
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  limeToggleKnob: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: THEME.colors.accent,
    shadowColor: THEME.colors.accent,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.85,
    shadowRadius: 6,
    elevation: 4,
  },
  mapCard: {
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderTopColor: 'rgba(255, 255, 255, 0.11)',
    borderWidth: 1,
    borderRadius: THEME.radius.card,
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.55,
    shadowRadius: 18,
    elevation: 10,
  },
  mapCardHeader: {
    paddingHorizontal: 14,
    paddingVertical: 11,
    backgroundColor: THEME.colors.surfaceElevated,
    borderBottomWidth: 1,
    borderBottomColor: THEME.colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  mapHeaderText: {
    flex: 1,
    gap: 3,
  },
  mapHeaderTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  mapDistText: {
    color: THEME.colors.textPrimary,
    fontSize: 18,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  dirBadge: {
    backgroundColor: THEME.colors.accentSurface,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  dirBadgeText: {
    color: THEME.colors.accent,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  mapSubText: {
    color: THEME.colors.textSecondary,
    fontSize: 11,
  },
  mapFooter: {
    paddingHorizontal: 14,
    paddingVertical: 11,
    backgroundColor: '#181818',
    borderTopWidth: 1,
    borderTopColor: '#262626',
    gap: 8,
  },
  mapFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  mapFooterMeta: {
    flex: 1,
  },
  destTitle: {
    color: THEME.colors.textPrimary,
    fontSize: 12.5,
    fontWeight: '700',
  },
  destSub: {
    color: THEME.colors.textSecondary,
    fontSize: 10,
    marginTop: 1,
  },
  searchCircleBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.45,
    shadowRadius: 6,
    elevation: 6,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  progressMeta: {
    color: THEME.colors.textSecondary,
    fontSize: 10,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  progressTrack: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#2C2C2E',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 2,
    backgroundColor: THEME.colors.accent,
  },
});
