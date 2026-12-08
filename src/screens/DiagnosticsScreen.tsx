import React from 'react';
import {
  Alert,
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { THEME } from '../constants/theme';
import { bleService } from '../services/bleService';
import { useClusterStore } from '../store/useClusterStore';
import { LogEntry } from '../types/cluster';

const LOG_BADGE_STYLES: Record<
  LogEntry['type'],
  { bg: string; border: string; text: string }
> = {
  TX: {
    bg: 'rgba(200, 245, 38, 0.18)',
    border: 'rgba(200, 245, 38, 0.40)',
    text: THEME.colors.accent,
  },
  RX: {
    bg: 'rgba(16, 185, 129, 0.18)',
    border: 'rgba(16, 185, 129, 0.35)',
    text: '#6EE7B7',
  },
  INFO: {
    bg: 'rgba(255, 255, 255, 0.10)',
    border: 'rgba(255, 255, 255, 0.15)',
    text: 'rgba(255, 255, 255, 0.80)',
  },
  ERR: {
    bg: 'rgba(255, 59, 48, 0.20)',
    border: 'rgba(255, 59, 48, 0.40)',
    text: THEME.colors.critical,
  },
};

export const DiagnosticsScreen: React.FC = () => {
  const connectionStatus = useClusterStore((s) => s.connectionStatus);
  const connectedDevice = useClusterStore((s) => s.connectedDevice);
  const telemetry = useClusterStore((s) => s.telemetry);
  const logs = useClusterStore((s) => s.logs);
  const clearLogs = useClusterStore((s) => s.clearLogs);

  const isConnected = connectionStatus === 'connected';
  const lastTimestamp = telemetry.lastUpdated
    ? new Date(telemetry.lastUpdated).toLocaleTimeString()
    : '--:--:--';

  const stateColor = isConnected
    ? THEME.colors.accent
    : connectionStatus === 'disconnected'
    ? THEME.colors.critical
    : THEME.colors.warning;

  const handleSendCommand = async (street: string) => {
    if (!isConnected) {
      Alert.alert(
        'Cluster Disconnected',
        'Connect to VisteonCluster first.'
      );
      return;
    }

    await bleService.sendNavCommand({
      direction: 'READY',
      distance: '--',
      street,
    });
  };

  return (
    <View style={styles.screen}>
      {/* 2x2 Dark Metric Cards */}
      <View style={styles.metricsGrid}>
        <View style={styles.metricCard}>
          <Text style={styles.metricLabel}>BLE State</Text>
          <Text style={[styles.metricValueMono, { color: stateColor }]}>
            {connectionStatus.toUpperCase()}
          </Text>
        </View>

        <View style={styles.metricCard}>
          <Text style={styles.metricLabel}>Peripheral</Text>
          <Text style={styles.metricValueMono} numberOfLines={1}>
            {isConnected ? connectedDevice?.name ?? 'VisteonCluster' : '--'}
          </Text>
        </View>

        <View style={styles.metricCard}>
          <Text style={styles.metricLabel}>Negotiated MTU</Text>
          <Text style={styles.metricValueMono}>
            {isConnected
              ? connectedDevice?.mtu
                ? `${connectedDevice.mtu} B`
                : 'Default'
              : '--'}
          </Text>
        </View>

        <View style={styles.metricCard}>
          <Text style={styles.metricLabel}>Telemetry Rate</Text>
          <Text style={styles.metricValueMono}>
            1 Hz <Text style={styles.metricSubMono}>{lastTimestamp}</Text>
          </Text>
        </View>
      </View>

      {/* 3 Action Pill Buttons */}
      <View style={styles.actionsRow}>
        <Pressable
          style={({ pressed }) => [
            styles.actionBtn,
            styles.primaryBtn,
            pressed && styles.pressed,
          ]}
          onPress={() => void handleSendCommand('Connected')}
        >
          <Text style={styles.primaryBtnText}>Test Beep</Text>
        </Pressable>

        <Pressable
          style={({ pressed }) => [
            styles.actionBtn,
            styles.secondaryBtn,
            pressed && styles.pressed,
          ]}
          onPress={() => void handleSendCommand('Standby')}
        >
          <Text style={styles.secondaryBtnText}>Send READY</Text>
        </Pressable>

        <Pressable
          style={({ pressed }) => [
            styles.actionBtn,
            styles.secondaryBtn,
            pressed && styles.pressed,
          ]}
          onPress={clearLogs}
        >
          <Text style={styles.mutedBtnText}>Clear Logs</Text>
        </Pressable>
      </View>

      {/* Monospace Dark Console Terminal */}
      <View style={styles.terminalCard}>
        <View style={styles.terminalHeader}>
          <Text style={styles.terminalTitle}>BLE GATT CONSOLE</Text>
          <Text style={styles.terminalCount}>{logs.length} / 50</Text>
        </View>

        <FlatList
          data={logs}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator={false}
          style={styles.terminalList}
          contentContainerStyle={
            logs.length === 0 ? styles.emptyContainer : styles.logList
          }
          ListEmptyComponent={
            <Text style={styles.emptyText}>
              No packets logged yet. Connect to VisteonCluster to inspect RX/TX traffic.
            </Text>
          }
          renderItem={({ item }) => {
            const badge = LOG_BADGE_STYLES[item.type];
            return (
              <View style={styles.logRow}>
                <Text style={styles.logTime}>{item.timestamp}</Text>
                <View
                  style={[
                    styles.logBadge,
                    { backgroundColor: badge.bg, borderColor: badge.border },
                  ]}
                >
                  <Text style={[styles.logBadgeText, { color: badge.text }]}>
                    {item.type}
                  </Text>
                </View>
                <Text style={styles.logMsg} selectable>
                  {item.message}
                </Text>
              </View>
            );
          }}
        />
      </View>
    </View>
  );
};

const monoFont = Platform.select({
  android: 'monospace',
  ios: 'Menlo',
  default: 'monospace',
});

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: THEME.colors.background,
    padding: 14,
    gap: 12,
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  metricCard: {
    width: '48.5%',
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderTopColor: 'rgba(255, 255, 255, 0.10)',
    borderWidth: 1,
    borderRadius: THEME.radius.card,
    padding: 12,
    gap: 3,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.45,
    shadowRadius: 12,
    elevation: 7,
  },
  metricLabel: {
    color: THEME.colors.textSecondary,
    fontSize: 10.5,
    fontWeight: '500',
  },
  metricValueMono: {
    color: THEME.colors.textPrimary,
    fontSize: 13.5,
    fontWeight: '800',
    fontFamily: monoFont,
  },
  metricSubMono: {
    color: THEME.colors.textSecondary,
    fontSize: 10,
    fontWeight: '500',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  actionBtn: {
    flex: 1,
    borderRadius: THEME.radius.pill,
    paddingVertical: 10,
    alignItems: 'center',
    borderWidth: 1,
  },
  primaryBtn: {
    backgroundColor: THEME.colors.accent,
    borderColor: THEME.colors.accent,
  },
  primaryBtnText: {
    color: '#0E0E0E',
    fontSize: 11.5,
    fontWeight: '800',
  },
  secondaryBtn: {
    backgroundColor: '#1F1F1F',
    borderColor: '#2E2E2E',
  },
  secondaryBtnText: {
    color: THEME.colors.textPrimary,
    fontSize: 11.5,
    fontWeight: '600',
  },
  mutedBtnText: {
    color: THEME.colors.textSecondary,
    fontSize: 11.5,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.78,
  },
  terminalCard: {
    flex: 1,
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderTopColor: 'rgba(255, 255, 255, 0.10)',
    borderWidth: 1,
    borderRadius: THEME.radius.card,
    padding: 12,
    gap: 8,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.5,
    shadowRadius: 16,
    elevation: 9,
  },
  terminalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  terminalTitle: {
    color: THEME.colors.textPrimary,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  terminalCount: {
    color: THEME.colors.textSecondary,
    fontSize: 10.5,
    fontFamily: monoFont,
  },
  terminalList: {
    flex: 1,
    backgroundColor: THEME.colors.terminalBg,
    borderColor: '#242424',
    borderWidth: 1,
    borderRadius: 16,
    padding: 10,
  },
  logList: {
    gap: 7,
    paddingBottom: 12,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  emptyText: {
    color: THEME.colors.textMuted,
    fontSize: 11.5,
    textAlign: 'center',
    fontFamily: monoFont,
  },
  logRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  logTime: {
    color: THEME.colors.textMuted,
    fontSize: 10,
    fontFamily: monoFont,
    marginTop: 1,
  },
  logBadge: {
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  logBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    fontFamily: monoFont,
  },
  logMsg: {
    flex: 1,
    color: 'rgba(255, 255, 255, 0.85)',
    fontSize: 10.5,
    fontFamily: monoFont,
    lineHeight: 15,
  },
});
