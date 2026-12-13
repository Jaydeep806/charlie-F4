import React from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Line, Path, Polygon } from 'react-native-svg';
import {
  CLUSTER_DISPLAY_MODES,
  CLUSTER_THEMES,
} from '../constants/ble';
import { THEME } from '../constants/theme';
import { bleService } from '../services/bleService';
import { useClusterStore } from '../store/useClusterStore';
import {
  ClusterDisplayMode,
  ClusterThemeId,
  SpeedSourceMode,
} from '../types/cluster';

export const ClusterModeCard: React.FC = () => {
  const connectionStatus = useClusterStore((s) => s.connectionStatus);
  const buzzerMuted = useClusterStore((s) => s.buzzerMuted);
  const activeTheme = useClusterStore((s) => s.activeTheme);
  const clusterDisplayMode = useClusterStore((s) => s.clusterDisplayMode);
  const speedSourceMode = useClusterStore((s) => s.speedSourceMode);
  const liveGpsSpeedKmh = useClusterStore((s) => s.liveGpsSpeedKmh);
  const telemetrySpeedSource = useClusterStore((s) => s.telemetry.speedSource);
  const gpsFresh = useClusterStore((s) => s.telemetry.gpsFresh);

  const isConnected = connectionStatus === 'connected';
  const effectiveSpeedSource = telemetrySpeedSource ?? speedSourceMode;
  const isGpsLinked =
    isConnected && effectiveSpeedSource === 'GPS' && gpsFresh === true;
  const speedStatusLabel = !isConnected
    ? 'OFFLINE'
    : effectiveSpeedSource === 'GPS'
    ? isGpsLinked
      ? `GPS LINKED (${liveGpsSpeedKmh ?? 0} km/h)`
      : 'GPS WAITING FOR FIX'
    : 'HARDWARE IMU';

  const handleToggleMute = () => {
    void bleService.setBuzzerMuted(!buzzerMuted);
  };

  const handleSelectTheme = (themeId: ClusterThemeId) => {
    if (!isConnected) {
      Alert.alert(
        'Cluster Disconnected',
        'Connect to VisteonCluster first to switch riding mode.'
      );
      return;
    }
    void bleService.setClusterTheme(themeId);
  };

  const handleSelectDisplayMode = (modeId: ClusterDisplayMode) => {
    if (!isConnected) {
      Alert.alert(
        'Cluster Disconnected',
        'Connect to VisteonCluster first to switch cluster screen.'
      );
      return;
    }
    void bleService.setClusterDisplayMode(modeId);
  };

  const handleSelectSpeedSource = (src: SpeedSourceMode) => {
    if (!isConnected) {
      Alert.alert(
        'Cluster Disconnected',
        'Connect to VisteonCluster first to switch speed source.'
      );
      return;
    }
    void bleService.setSpeedSource(src);
  };

  return (
    <View style={styles.card}>
      {/* 1. Buzzer Mute / Unmute Control Row */}
      <View style={styles.buzzerRow}>
        <View style={styles.buzzerLeft}>
          <View
            style={[
              styles.iconBox,
              buzzerMuted ? styles.iconBoxMuted : styles.iconBoxActive,
            ]}
          >
            <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
              <Polygon
                points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"
                stroke={
                  buzzerMuted ? THEME.colors.critical : THEME.colors.accent
                }
                strokeWidth={2}
                strokeLinejoin="round"
              />
              {buzzerMuted ? (
                <>
                  <Line
                    x1="22"
                    y1="9"
                    x2="16"
                    y2="15"
                    stroke={THEME.colors.critical}
                    strokeWidth={2.2}
                    strokeLinecap="round"
                  />
                  <Line
                    x1="16"
                    y1="9"
                    x2="22"
                    y2="15"
                    stroke={THEME.colors.critical}
                    strokeWidth={2.2}
                    strokeLinecap="round"
                  />
                </>
              ) : (
                <>
                  <Path
                    d="M15.54 8.46A5 5 0 0 1 15.54 15.54"
                    stroke={THEME.colors.accent}
                    strokeWidth={2}
                    strokeLinecap="round"
                  />
                  <Path
                    d="M19.07 4.93A10 10 0 0 1 19.07 19.07"
                    stroke={THEME.colors.accent}
                    strokeWidth={2}
                    strokeLinecap="round"
                  />
                </>
              )}
            </Svg>
          </View>
          <View>
            <Text style={styles.rowTitle}>Cluster Buzzer &amp; Alerts</Text>
            <Text style={styles.rowSub}>
              {buzzerMuted
                ? 'Muted — silent hardware & phone alerts'
                : 'Unmuted — audible cluster beeps active'}
            </Text>
          </View>
        </View>

        <Pressable
          style={({ pressed }) => [
            styles.mutePillBtn,
            buzzerMuted ? styles.mutePillMuted : styles.mutePillUnmuted,
            pressed && styles.pressed,
          ]}
          hitSlop={8}
          onPress={handleToggleMute}
        >
          <Text
            style={[
              styles.mutePillText,
              buzzerMuted ? { color: '#FFFFFF' } : { color: '#0E0E0E' },
            ]}
          >
            {buzzerMuted ? 'Unmute' : 'Mute'}
          </Text>
        </Pressable>
      </View>

      <View style={styles.divider} />

      {/* 2. Riding Mode / Cluster Theme Switcher */}
      <View style={styles.sectionBlock}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionLabel}>RIDING MODE (CLUSTER THEME)</Text>
          <Text style={styles.activeModeTag}>
            {CLUSTER_THEMES[activeTheme]?.label ?? 'CITY'}
          </Text>
        </View>

        <View style={styles.themeGrid}>
          {CLUSTER_THEMES.map((item) => {
            const active = activeTheme === item.id;
            return (
              <Pressable
                key={item.id}
                style={({ pressed }) => [
                  styles.themeChip,
                  active && styles.themeChipActive,
                  pressed && styles.pressed,
                ]}
                onPress={() => handleSelectTheme(item.id)}
              >
                <View
                  style={[styles.themeDot, { backgroundColor: item.color }]}
                />
                <Text
                  style={[
                    styles.themeLabel,
                    active && styles.themeLabelActive,
                  ]}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* 3. Cluster Screen Mode Switch (Bike Gauges vs Route Map) */}
      <View style={styles.sectionBlock}>
        <Text style={styles.sectionLabel}>CLUSTER DISPLAY MODE</Text>
        <View style={styles.displaySegmentBar}>
          {CLUSTER_DISPLAY_MODES.map((mode) => {
            const active = clusterDisplayMode === mode.id;
            return (
              <Pressable
                key={mode.id}
                style={({ pressed }) => [
                  styles.displaySegBtn,
                  active && styles.displaySegBtnActive,
                  pressed && styles.pressed,
                ]}
                onPress={() => handleSelectDisplayMode(mode.id)}
              >
                <Text
                  style={[
                    styles.displaySegText,
                    active && styles.displaySegTextActive,
                  ]}
                >
                  {mode.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.divider} />

      {/* 4. Speed Source & GPS Link Status */}
      <View style={styles.sectionBlock}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionLabel}>SPEED SOURCE</Text>
          <Text
            style={[
              styles.activeModeTag,
              effectiveSpeedSource === 'GPS' && !isGpsLinked && isConnected
                ? { color: THEME.colors.warning }
                : null,
            ]}
          >
            {speedStatusLabel}
          </Text>
        </View>
        <View style={styles.displaySegmentBar}>
          {(
            [
              { id: 'IMU' as const, label: 'Hardware IMU' },
              { id: 'GPS' as const, label: 'Phone GPS' },
            ] as const
          ).map((src) => {
            const active = effectiveSpeedSource === src.id;
            return (
              <Pressable
                key={src.id}
                style={({ pressed }) => [
                  styles.displaySegBtn,
                  active && styles.displaySegBtnActive,
                  pressed && styles.pressed,
                ]}
                onPress={() => handleSelectSpeedSource(src.id)}
              >
                <Text
                  style={[
                    styles.displaySegText,
                    active && styles.displaySegTextActive,
                  ]}
                >
                  {src.label}
                </Text>
              </Pressable>
            );
          })}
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
    padding: 14,
    gap: 12,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.5,
    shadowRadius: 16,
    elevation: 9,
  },
  buzzerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  buzzerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBoxActive: {
    backgroundColor: THEME.colors.accentSurface,
    borderColor: THEME.colors.accentBorder,
  },
  iconBoxMuted: {
    backgroundColor: '#251A1A',
    borderColor: 'rgba(255, 59, 48, 0.35)',
  },
  rowTitle: {
    color: THEME.colors.textPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  rowSub: {
    color: THEME.colors.textSecondary,
    fontSize: 10.5,
    marginTop: 1,
  },
  mutePillBtn: {
    borderRadius: THEME.radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  mutePillUnmuted: {
    backgroundColor: THEME.colors.accent,
  },
  mutePillMuted: {
    backgroundColor: THEME.colors.critical,
  },
  mutePillText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  pressed: {
    opacity: 0.78,
    transform: [{ scale: 0.96 }],
  },
  divider: {
    height: 1,
    backgroundColor: THEME.colors.border,
  },
  sectionBlock: {
    gap: 8,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionLabel: {
    color: THEME.colors.textSecondary,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.9,
  },
  activeModeTag: {
    color: THEME.colors.accent,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  themeGrid: {
    flexDirection: 'row',
    gap: 6,
  },
  themeChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#121212',
    borderColor: THEME.colors.border,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 9,
  },
  themeChipActive: {
    backgroundColor: THEME.colors.accentSurface,
    borderColor: THEME.colors.accent,
  },
  themeDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  themeLabel: {
    color: THEME.colors.textSecondary,
    fontSize: 10.5,
    fontWeight: '700',
  },
  themeLabelActive: {
    color: THEME.colors.textPrimary,
    fontWeight: '800',
  },
  displaySegmentBar: {
    flexDirection: 'row',
    gap: 4,
    padding: 4,
    borderRadius: 14,
    backgroundColor: THEME.colors.surfaceDark,
    borderWidth: 1,
    borderColor: '#262626',
  },
  displaySegBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
  },
  displaySegBtnActive: {
    backgroundColor: THEME.colors.accent,
  },
  displaySegText: {
    color: THEME.colors.textSecondary,
    fontSize: 11.5,
    fontWeight: '600',
  },
  displaySegTextActive: {
    color: '#0E0E0E',
    fontWeight: '800',
  },
});
