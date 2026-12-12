import React from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { THEME } from '../constants/theme';
import { bleService } from '../services/bleService';
import {
  convertDistanceForUnit,
  convertSpeedForUnit,
  getDistanceUnitLabel,
  getSpeedUnitLabel,
} from '../services/mapUtils';
import { useClusterStore } from '../store/useClusterStore';

function formatRideTime(totalSec: number | null): string {
  if (totalSec === null) return '--:--';
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

export const InsightsCard: React.FC = () => {
  const connectionStatus = useClusterStore((s) => s.connectionStatus);
  const telemetry = useClusterStore((s) => s.telemetry);
  const speedUnit = useClusterStore((s) => s.speedUnit);
  const rideHistory = useClusterStore((s) => s.rideHistory);
  const saveCurrentRideSnapshot = useClusterStore(
    (s) => s.saveCurrentRideSnapshot
  );
  const clearRideHistory = useClusterStore((s) => s.clearRideHistory);
  const isConnected = connectionStatus === 'connected';
  const dUnit = getDistanceUnitLabel(speedUnit);
  const sUnit = getSpeedUnitLabel(speedUnit);

  const requireConnection = (actionName: string, fn: () => Promise<boolean>) => {
    if (!isConnected) {
      Alert.alert(
        'Cluster Disconnected',
        `Connect to VisteonCluster to ${actionName}.`
      );
      return;
    }
    void fn();
  };

  const scoreVal = telemetry.score ?? 100;
  const scoreColor =
    scoreVal >= 80
      ? THEME.colors.accent
      : scoreVal >= 55
      ? THEME.colors.warning
      : THEME.colors.critical;

  const svcKm = telemetry.svcKm;
  const svcDisp =
    svcKm !== null ? Math.round(convertDistanceForUnit(svcKm, speedUnit)) : null;
  const svcOverdue = svcDisp !== null && svcDisp <= 0;
  const svcLabel =
    svcDisp === null
      ? 'Service: --'
      : svcOverdue
      ? `Service overdue by ${Math.abs(svcDisp)} ${dUnit}`
      : `Service due in ${svcDisp} ${dUnit}`;

  const battHealthLabel =
    telemetry.batt <= 0.2
      ? 'NO BATT'
      : telemetry.charging === 1
      ? 'CHARGING'
      : telemetry.battWeak
      ? 'WEAK BATT'
      : 'HEALTHY';

  const battHealthColor =
    telemetry.batt <= 0.2
      ? THEME.colors.textSecondary
      : telemetry.charging === 1 || !telemetry.battWeak
      ? THEME.colors.accent
      : THEME.colors.critical;

  const slopeText =
    telemetry.slope === null
      ? '--%'
      : `${telemetry.slope >= 0 ? '+' : ''}${telemetry.slope}%`;

  return (
    <View style={styles.card}>
      {/* Header */}
      <View style={styles.headerRow}>
        <Text style={styles.sectionLabel}>TRIP, RANGE &amp; INSIGHTS</Text>
        <View
          style={[
            styles.svcPill,
            svcOverdue && styles.svcPillOverdue,
          ]}
        >
          <Text
            style={[
              styles.svcPillText,
              svcOverdue && { color: THEME.colors.critical },
            ]}
          >
            {svcLabel}
          </Text>
        </View>
      </View>

      {/* Primary 3x2 Metrics Grid */}
      <View style={styles.grid}>
        <View style={styles.cell}>
          <Text style={styles.cellLabel}>ODOMETER</Text>
          <Text style={styles.cellValue}>
            {telemetry.odo !== null
              ? `${convertDistanceForUnit(telemetry.odo, speedUnit).toFixed(1)} ${dUnit}`
              : '--'}
          </Text>
        </View>

        <View style={styles.cell}>
          <Text style={styles.cellLabel}>RANGE (DTE)</Text>
          <Text style={[styles.cellValue, { color: THEME.colors.accent }]}>
            {telemetry.dte !== null
              ? `~${Math.round(convertDistanceForUnit(telemetry.dte, speedUnit))} ${dUnit}`
              : '--'}
          </Text>
        </View>

        <View style={styles.cell}>
          <Text style={styles.cellLabel}>SLOPE</Text>
          <Text style={styles.cellValue}>{slopeText}</Text>
        </View>

        <View style={styles.cell}>
          <Text style={styles.cellLabel}>TRIP A</Text>
          <Text style={styles.cellValue}>
            {telemetry.tripA !== null
              ? `${convertDistanceForUnit(telemetry.tripA, speedUnit).toFixed(1)} ${dUnit}`
              : '--'}
          </Text>
        </View>

        <View style={styles.cell}>
          <Text style={styles.cellLabel}>TRIP B</Text>
          <Text style={styles.cellValue}>
            {telemetry.tripB !== null
              ? `${convertDistanceForUnit(telemetry.tripB, speedUnit).toFixed(1)} ${dUnit}`
              : '--'}
          </Text>
        </View>

        <View style={styles.cell}>
          <Text style={styles.cellLabel}>RIDE TIME</Text>
          <Text style={styles.cellValue}>
            {formatRideTime(telemetry.rideSec)}
          </Text>
        </View>
      </View>

      {/* Speed & Max Lean Peaks */}
      <View style={styles.splitRow}>
        <View style={styles.splitBox}>
          <Text style={styles.cellLabel}>SPEED STATS</Text>
          <Text style={styles.splitValue}>
            Max{' '}
            {telemetry.maxSpd !== null
              ? convertSpeedForUnit(telemetry.maxSpd, speedUnit)
              : '--'}{' '}
            • Avg{' '}
            {telemetry.avgSpd !== null
              ? convertSpeedForUnit(telemetry.avgSpd, speedUnit)
              : '--'}{' '}
            {sUnit}
          </Text>
        </View>

        <View style={styles.splitBox}>
          <Text style={styles.cellLabel}>MAX LEAN RECORD</Text>
          <Text style={[styles.splitValue, { color: THEME.colors.accent }]}>
            L {telemetry.maxL ?? '--'}° / R {telemetry.maxR ?? '--'}°
          </Text>
        </View>
      </View>

      {/* Riding Score & Battery Health */}
      <View style={styles.splitRow}>
        <View style={styles.splitBox}>
          <View style={styles.scoreHeader}>
            <Text style={styles.cellLabel}>ECO SCORE</Text>
            <Text style={[styles.scoreNum, { color: scoreColor }]}>
              {telemetry.score !== null ? `${scoreVal}/100` : '--'}
            </Text>
          </View>
          <View style={styles.scoreTrack}>
            <View
              style={[
                styles.scoreFill,
                {
                  width: `${Math.max(0, Math.min(100, scoreVal))}%`,
                  backgroundColor: scoreColor,
                },
              ]}
            />
          </View>
        </View>

        <View style={styles.splitBox}>
          <View style={styles.scoreHeader}>
            <Text style={styles.cellLabel}>BATT HEALTH</Text>
            <Text style={[styles.healthTag, { color: battHealthColor }]}>
              {battHealthLabel}
            </Text>
          </View>
          <Text style={styles.splitSub}>
            Startup Min:{' '}
            {telemetry.minBatt !== null ? `${telemetry.minBatt.toFixed(1)}V` : '--'}
          </Text>
        </View>
      </View>

      {/* Quick Reset Pills */}
      <View style={styles.actionsRow}>
        <Pressable
          style={({ pressed }) => [styles.resetBtn, pressed && styles.pressed]}
          onPress={() =>
            requireConnection('reset Trip A', () => bleService.resetTrip('A'))
          }
        >
          <Text style={styles.resetBtnText}>Reset Trip A</Text>
        </Pressable>

        <Pressable
          style={({ pressed }) => [styles.resetBtn, pressed && styles.pressed]}
          onPress={() =>
            requireConnection('reset Trip B', () => bleService.resetTrip('B'))
          }
        >
          <Text style={styles.resetBtnText}>Reset Trip B</Text>
        </Pressable>

        <Pressable
          style={({ pressed }) => [styles.resetBtn, pressed && styles.pressed]}
          onPress={() =>
            requireConnection('reset Max Lean', () => bleService.resetMaxLean())
          }
        >
          <Text style={styles.resetBtnText}>Reset Lean</Text>
        </Pressable>

        <Pressable
          style={({ pressed }) => [styles.resetBtn, pressed && styles.pressed]}
          onPress={() =>
            requireConnection('reset Service reminder', () =>
              bleService.resetServiceReminder()
            )
          }
        >
          <Text style={styles.resetBtnText}>Svc Done</Text>
        </Pressable>
      </View>

      {/* Recent Rides History */}
      <View style={styles.historyBox}>
        <View style={styles.historyHeader}>
          <Text style={styles.cellLabel}>
            RIDE HISTORY ({rideHistory.length})
          </Text>
          <View style={styles.historyActions}>
            <Pressable
              style={styles.historyActionBtn}
              onPress={() => {
                const ok = saveCurrentRideSnapshot();
                if (!ok) {
                  Alert.alert(
                    'Ride Too Short',
                    'Ride at least 0.1 km (or 10s) to save a ride summary.'
                  );
                }
              }}
            >
              <Text style={styles.historyActionText}>Save Ride</Text>
            </Pressable>
            {rideHistory.length > 0 && (
              <Pressable
                style={styles.historyActionBtn}
                onPress={clearRideHistory}
              >
                <Text style={styles.historyClearText}>Clear</Text>
              </Pressable>
            )}
          </View>
        </View>

        {rideHistory.length === 0 ? (
          <Text style={styles.historyEmpty}>
            Ride summaries archive automatically on disconnect or via Save Ride.
          </Text>
        ) : (
          rideHistory.slice(0, 3).map((ride) => (
            <View key={ride.id} style={styles.historyRow}>
              <Text style={styles.historyMain}>
                {convertDistanceForUnit(ride.distanceKm, speedUnit).toFixed(1)}{' '}
                {dUnit} • {formatRideTime(ride.durationSec)}
              </Text>
              <Text style={styles.historyMeta}>
                Max {convertSpeedForUnit(ride.maxSpeedKmh, speedUnit)} {sUnit} •
                Score {ride.score}
              </Text>
            </View>
          ))
        )}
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
    gap: 11,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.5,
    shadowRadius: 16,
    elevation: 8,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sectionLabel: {
    color: THEME.colors.textSecondary,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1,
  },
  svcPill: {
    backgroundColor: THEME.colors.surfaceElevated,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radius.pill,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  svcPillOverdue: {
    backgroundColor: THEME.colors.criticalDim,
    borderColor: THEME.colors.critical,
  },
  svcPillText: {
    color: THEME.colors.textPrimary,
    fontSize: 10,
    fontWeight: '700',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  cell: {
    width: '31.5%',
    backgroundColor: THEME.colors.surfaceDark,
    borderWidth: 1,
    borderColor: THEME.colors.borderSubtle,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  cellLabel: {
    color: THEME.colors.textSecondary,
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  cellValue: {
    color: THEME.colors.textPrimary,
    fontSize: 13.5,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    marginTop: 3,
  },
  splitRow: {
    flexDirection: 'row',
    gap: 8,
  },
  splitBox: {
    flex: 1,
    backgroundColor: THEME.colors.surfaceDark,
    borderWidth: 1,
    borderColor: THEME.colors.borderSubtle,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 9,
    gap: 5,
  },
  splitValue: {
    color: THEME.colors.textPrimary,
    fontSize: 12,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  splitSub: {
    color: THEME.colors.textSecondary,
    fontSize: 11,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  scoreHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  scoreNum: {
    fontSize: 12,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  scoreTrack: {
    height: 5,
    borderRadius: 3,
    backgroundColor: '#2C2C2E',
    overflow: 'hidden',
    marginTop: 2,
  },
  scoreFill: {
    height: '100%',
    borderRadius: 3,
  },
  healthTag: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 6,
  },
  resetBtn: {
    flex: 1,
    backgroundColor: THEME.colors.surfaceElevated,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radius.pill,
    paddingVertical: 7,
    alignItems: 'center',
  },
  resetBtnText: {
    color: THEME.colors.textPrimary,
    fontSize: 10,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.78,
  },
  historyBox: {
    backgroundColor: THEME.colors.surfaceDark,
    borderWidth: 1,
    borderColor: THEME.colors.borderSubtle,
    borderRadius: 12,
    padding: 10,
    gap: 6,
  },
  historyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  historyActions: {
    flexDirection: 'row',
    gap: 8,
  },
  historyActionBtn: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: THEME.radius.pill,
    backgroundColor: THEME.colors.surfaceElevated,
    borderWidth: 1,
    borderColor: THEME.colors.border,
  },
  historyActionText: {
    color: THEME.colors.accent,
    fontSize: 9.5,
    fontWeight: '800',
  },
  historyClearText: {
    color: THEME.colors.textSecondary,
    fontSize: 9.5,
    fontWeight: '700',
  },
  historyEmpty: {
    color: THEME.colors.textSecondary,
    fontSize: 10.5,
  },
  historyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: THEME.colors.borderSubtle,
  },
  historyMain: {
    color: THEME.colors.textPrimary,
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  historyMeta: {
    color: THEME.colors.textSecondary,
    fontSize: 10.5,
    fontVariant: ['tabular-nums'],
  },
});
