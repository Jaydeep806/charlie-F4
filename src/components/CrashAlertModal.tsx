import React, { useEffect } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  Vibration,
  View,
} from 'react-native';
import Svg, { Line, Path } from 'react-native-svg';
import { THEME } from '../constants/theme';
import { useClusterStore } from '../store/useClusterStore';

export const CrashAlertModal: React.FC = () => {
  const crash = useClusterStore((s) => s.telemetry.crash);
  const lean = useClusterStore((s) => s.telemetry.lean);
  const buzzerMuted = useClusterStore((s) => s.buzzerMuted);
  const crashDismissedAt = useClusterStore((s) => s.crashDismissedAt);
  const dismissCrashAlert = useClusterStore((s) => s.dismissCrashAlert);

  const isVisible = crash === 1 && crashDismissedAt === null;

  useEffect(() => {
    if (isVisible && !buzzerMuted) {
      Vibration.vibrate([0, 400, 200, 400]);
    } else {
      Vibration.cancel();
    }
    return () => {
      Vibration.cancel();
    };
  }, [isVisible, buzzerMuted]);

  return (
    <Modal
      visible={isVisible}
      animationType="fade"
      transparent={false}
      statusBarTranslucent
      onRequestClose={() => {
        Vibration.cancel();
        dismissCrashAlert();
      }}
    >
      <View style={styles.container}>
        <View style={styles.topPill}>
          <Text style={styles.topPillText}>IMPACT / TILT DETECTED</Text>
        </View>

        <View style={styles.centerBlock}>
          <View style={styles.outerRing}>
            <View style={styles.iconCircle}>
              <Svg width={48} height={48} viewBox="0 0 24 24" fill="none">
                <Path
                  d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"
                  stroke="#FFFFFF"
                  strokeWidth={2.2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <Line
                  x1="12"
                  y1="9"
                  x2="12"
                  y2="13"
                  stroke="#FFFFFF"
                  strokeWidth={2.3}
                  strokeLinecap="round"
                />
                <Line
                  x1="12"
                  y1="17"
                  x2="12.01"
                  y2="17"
                  stroke="#FFFFFF"
                  strokeWidth={2.6}
                  strokeLinecap="round"
                />
              </Svg>
            </View>
          </View>

          <Text style={styles.alertTitle}>CRASH / TILT ALERT</Text>
          <Text style={styles.alertSubtitle}>
            MPU6050 threshold exceeded on VisteonCluster.{' '}
            {buzzerMuted ? 'Buzzer muted.' : 'Buzzer active.'}
          </Text>

          <View style={styles.angleCard}>
            <Text style={styles.angleLabel}>LIVE ROLL ANGLE</Text>
            <Text style={styles.angleValue}>
              {lean > 0 ? `+${lean}°` : `${lean}°`}
            </Text>
          </View>
        </View>

        <Pressable
          style={({ pressed }) => [
            styles.ackButton,
            pressed && styles.ackButtonPressed,
          ]}
          onPress={() => {
            Vibration.cancel();
            dismissCrashAlert();
          }}
        >
          <Text style={styles.ackButtonText}>ACKNOWLEDGE &amp; DISMISS</Text>
        </Pressable>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: THEME.colors.critical,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingTop: 56,
    paddingBottom: 36,
  },
  topPill: {
    backgroundColor: 'rgba(0, 0, 0, 0.30)',
    borderRadius: THEME.radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  topPillText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.4,
  },
  centerBlock: {
    alignItems: 'center',
  },
  outerRing: {
    width: 118,
    height: 118,
    borderRadius: 59,
    borderWidth: 3,
    borderColor: 'rgba(255, 255, 255, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  iconCircle: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: 'rgba(0, 0, 0, 0.25)',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  alertTitle: {
    color: '#FFFFFF',
    fontSize: 25,
    fontWeight: '900',
    letterSpacing: 0.4,
    textAlign: 'center',
  },
  alertSubtitle: {
    color: 'rgba(255, 255, 255, 0.90)',
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: 8,
    maxWidth: 270,
  },
  angleCard: {
    marginTop: 22,
    backgroundColor: 'rgba(0, 0, 0, 0.25)',
    borderColor: 'rgba(255, 255, 255, 0.25)',
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 28,
    paddingVertical: 14,
    alignItems: 'center',
  },
  angleLabel: {
    color: 'rgba(255, 255, 255, 0.75)',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.2,
  },
  angleValue: {
    color: '#FFFFFF',
    fontSize: 38,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
    marginTop: 4,
  },
  ackButton: {
    backgroundColor: '#FFFFFF',
    paddingVertical: 15,
    borderRadius: THEME.radius.pill,
    width: '100%',
    alignItems: 'center',
  },
  ackButtonPressed: {
    opacity: 0.85,
  },
  ackButtonText: {
    color: '#B91C1C',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
});
