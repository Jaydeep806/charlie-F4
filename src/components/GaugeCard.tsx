import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { THEME } from '../constants/theme';

interface GaugeCardProps {
  title: string;
  percentage: number;
  variant: 'arc' | 'battery';
  primaryValueText: string;
  subtitle?: string;
  warningThreshold: number;
  warningBadgeText: string;
}

export const GaugeCard: React.FC<GaugeCardProps> = ({
  title,
  percentage,
  variant,
  primaryValueText,
  subtitle,
  warningThreshold,
  warningBadgeText,
}) => {
  const clamped = Math.max(0, Math.min(100, percentage));
  const isWarning = clamped < warningThreshold;
  const activeColor = isWarning
    ? THEME.colors.critical
    : clamped < warningThreshold + 15
    ? THEME.colors.warning
    : variant === 'battery'
    ? THEME.colors.healthy
    : THEME.colors.accent;

  const size = 96;
  const strokeWidth = 9;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const arcFraction = 0.75; // 270 degree cockpit arc
  const arcLength = circumference * arcFraction;
  const filledLength = arcLength * (clamped / 100);

  return (
    <View
      style={[
        styles.card,
        isWarning && { borderColor: THEME.colors.critical },
      ]}
    >
      <View style={styles.headerRow}>
        <Text style={styles.title}>{title}</Text>
        {isWarning && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{warningBadgeText}</Text>
          </View>
        )}
      </View>

      {variant === 'arc' ? (
        <View style={styles.arcWrapper}>
          <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
            <Circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              stroke={THEME.colors.border}
              strokeWidth={strokeWidth}
              strokeDasharray={`${arcLength} ${circumference}`}
              strokeLinecap="round"
              fill="none"
              transform={`rotate(135 ${size / 2} ${size / 2})`}
            />
            <Circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              stroke={activeColor}
              strokeWidth={strokeWidth}
              strokeDasharray={`${filledLength} ${circumference}`}
              strokeLinecap="round"
              fill="none"
              transform={`rotate(135 ${size / 2} ${size / 2})`}
            />
          </Svg>
          <View style={styles.arcCenter}>
            <Text style={[styles.arcValue, { color: activeColor }]}>
              {primaryValueText}
            </Text>
          </View>
        </View>
      ) : (
        <View style={styles.batteryBody}>
          <Text style={[styles.batteryVoltage, { color: activeColor }]}>
            {primaryValueText}
          </Text>
          <View style={styles.barTrack}>
            <View
              style={[
                styles.barFill,
                { width: `${clamped}%`, backgroundColor: activeColor },
              ]}
            />
          </View>
          <View style={styles.batteryMetaRow}>
            <Text style={styles.batteryPctText}>{clamped}% SOC</Text>
            <Text style={styles.batteryRangeText}>3S Li-Ion</Text>
          </View>
        </View>
      )}

      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    flex: 1,
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderWidth: 1,
    borderRadius: THEME.radius.card,
    padding: 14,
    justifyContent: 'space-between',
    minHeight: 168,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  title: {
    color: THEME.colors.textSecondary,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  badge: {
    backgroundColor: THEME.colors.criticalDim,
    borderColor: THEME.colors.critical,
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  badgeText: {
    color: THEME.colors.critical,
    fontSize: 10,
    fontWeight: '800',
  },
  arcWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 4,
  },
  arcCenter: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  arcValue: {
    fontSize: 22,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  batteryBody: {
    marginVertical: 8,
    gap: 10,
  },
  batteryVoltage: {
    fontSize: 28,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  barTrack: {
    height: 12,
    borderRadius: 6,
    backgroundColor: THEME.colors.border,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 6,
  },
  batteryMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  batteryPctText: {
    color: THEME.colors.textPrimary,
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  batteryRangeText: {
    color: THEME.colors.textSecondary,
    fontSize: 11,
  },
  subtitle: {
    color: THEME.colors.textSecondary,
    fontSize: 11,
    textAlign: 'center',
  },
});
