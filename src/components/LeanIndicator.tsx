import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line } from 'react-native-svg';
import { THEME } from '../constants/theme';

interface LeanIndicatorProps {
  lean: number;
  crash: 0 | 1;
}

export const LeanIndicator: React.FC<LeanIndicatorProps> = ({ lean, crash }) => {
  const clampedLean = Math.max(-90, Math.min(90, lean));
  const isTiltAlert = crash === 1 || Math.abs(clampedLean) >= 50;
  const statusColor = isTiltAlert
    ? THEME.colors.critical
    : Math.abs(clampedLean) > 30
    ? THEME.colors.warning
    : THEME.colors.accent;

  const formattedLean =
    clampedLean > 0 ? `+${clampedLean}°` : `${clampedLean}°`;

  const width = 220;
  const height = 84;
  const cx = width / 2;
  const cy = height / 2 + 8;

  return (
    <View
      style={[
        styles.card,
        isTiltAlert && { borderColor: THEME.colors.critical },
      ]}
    >
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.title}>VEHICLE DYNAMICS (MPU6050)</Text>
          <Text style={styles.subtitle}>Real-Time Roll / Lean Horizon</Text>
        </View>
        <View
          style={[
            styles.statusPill,
            {
              backgroundColor: isTiltAlert
                ? THEME.colors.criticalDim
                : THEME.colors.healthyDim,
              borderColor: isTiltAlert
                ? THEME.colors.critical
                : THEME.colors.healthy,
            },
          ]}
        >
          <Text
            style={[
              styles.statusPillText,
              {
                color: isTiltAlert
                  ? THEME.colors.critical
                  : THEME.colors.healthy,
              },
            ]}
          >
            {isTiltAlert ? 'TILT ALERT' : 'NORMAL'}
          </Text>
        </View>
      </View>

      <View style={styles.visualRow}>
        <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
          {/* Reference level ticks */}
          <Line
            x1={20}
            y1={cy}
            x2={width - 20}
            y2={cy}
            stroke={THEME.colors.border}
            strokeWidth={2}
            strokeDasharray="4 4"
          />
          <Line
            x1={cx}
            y1={10}
            x2={cx}
            y2={height - 10}
            stroke={THEME.colors.border}
            strokeWidth={1.5}
          />
          {/* Rotating dynamic horizon bar */}
          <Line
            x1={cx - 72}
            y1={cy}
            x2={cx + 72}
            y2={cy}
            stroke={statusColor}
            strokeWidth={5}
            strokeLinecap="round"
            transform={`rotate(${clampedLean} ${cx} ${cy})`}
          />
          <Circle cx={cx} cy={cy} r={6} fill={statusColor} />
        </Svg>

        <View style={styles.readoutBox}>
          <Text style={styles.readoutLabel}>Lean</Text>
          <Text style={[styles.readoutValue, { color: statusColor }]}>
            {formattedLean}
          </Text>
          <Text style={styles.directionHint}>
            {clampedLean === 0
              ? 'UPRIGHT'
              : clampedLean < 0
              ? 'LEFT TILT'
              : 'RIGHT TILT'}
          </Text>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderWidth: 1,
    borderRadius: THEME.radius.card,
    padding: 16,
    gap: 10,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    color: THEME.colors.textSecondary,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1,
  },
  subtitle: {
    color: THEME.colors.textMuted,
    fontSize: 11,
    marginTop: 2,
  },
  statusPill: {
    borderWidth: 1,
    borderRadius: THEME.radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  visualRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  readoutBox: {
    alignItems: 'flex-end',
    justifyContent: 'center',
    minWidth: 88,
  },
  readoutLabel: {
    color: THEME.colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  readoutValue: {
    fontSize: 28,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  directionHint: {
    color: THEME.colors.textMuted,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
});
