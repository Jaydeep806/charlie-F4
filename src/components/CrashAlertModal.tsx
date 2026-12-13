import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Linking,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  Vibration,
  View,
} from 'react-native';
import Svg, { Line, Path } from 'react-native-svg';
import { THEME } from '../constants/theme';
import { bleService } from '../services/bleService';
import { getLatestEmergencyCoords } from '../services/speedService';
import { useClusterStore } from '../store/useClusterStore';

const CrashAlertContent: React.FC = () => {
  const crashState = useClusterStore((s) => s.telemetry.crashState);
  const crashSec = useClusterStore((s) => s.telemetry.crashSec);
  const lean = useClusterStore((s) => s.telemetry.lean);
  const pitch = useClusterStore((s) => s.telemetry.pitch);
  const speed = useClusterStore((s) => s.telemetry.speed);
  const connectionStatus = useClusterStore((s) => s.connectionStatus);
  const buzzerMuted = useClusterStore((s) => s.buzzerMuted);
  const crashSosSentAt = useClusterStore((s) => s.crashSosSentAt);
  const emergencyContactName = useClusterStore((s) => s.emergencyContactName);
  const emergencyContactPhone = useClusterStore((s) => s.emergencyContactPhone);
  const emergencyWebhookUrl = useClusterStore((s) => s.emergencyWebhookUrl);
  const markCrashSosSent = useClusterStore((s) => s.markCrashSosSent);
  const appendLog = useClusterStore((s) => s.appendLog);
  const setSafetyModalOpen = useClusterStore((s) => s.setSafetyModalOpen);

  const isConnected = connectionStatus === 'connected';

  const [localCountdown, setLocalCountdown] = useState<number>(15);
  const [sosMessage, setSosMessage] = useState<string>('');
  const [sosStatusText, setSosStatusText] = useState<string>('');
  const smsOpenedRef = useRef(false);

  const hasEmergencyTarget =
    emergencyContactPhone.trim().length > 0 ||
    emergencyWebhookUrl.trim().length > 0;

  // Offline / local test countdown fallback when emergency contact/webhook is configured
  useEffect(() => {
    if (!hasEmergencyTarget || crashState === 3 || (isConnected && crashSec !== null)) {
      return;
    }

    const timer = setInterval(() => {
      setLocalCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [hasEmergencyTarget, isConnected, crashState, crashSec]);

  const effectiveCountdown =
    crashState === 3
      ? 0
      : isConnected && crashState === 2 && crashSec !== null
      ? crashSec
      : localCountdown;

  const isSosStage =
    hasEmergencyTarget && (crashState === 3 || effectiveCountdown <= 0);
  const showCountdownMode = hasEmergencyTarget && !isSosStage;

  const openEmergencySms = useCallback(
    async (phone: string, body: string) => {
      const cleanedPhone = phone.trim();
      if (!cleanedPhone) {
        return;
      }
      const sep = Platform.OS === 'ios' ? '&' : '?';
      const url = `sms:${encodeURIComponent(cleanedPhone)}${sep}body=${encodeURIComponent(body)}`;
      try {
        const supported = await Linking.canOpenURL(url);
        if (supported) {
          await Linking.openURL(url);
          appendLog('INFO', `Opened emergency SMS draft for ${cleanedPhone}.`);
        } else {
          setSosStatusText('SMS app unavailable on this device.');
        }
      } catch (err) {
        appendLog(
          'ERR',
          `Failed to open SMS: ${err instanceof Error ? err.message : String(err)}`
        );
      }
    },
    [appendLog]
  );

  // Trigger SOS dispatch once when entering SOS stage
  useEffect(() => {
    if (!isSosStage || crashSosSentAt !== null) {
      return;
    }

    markCrashSosSent();

    void (async () => {
      const coords = await getLatestEmergencyCoords();
      const mapLink = coords
        ? `https://maps.google.com/?q=${coords.lat.toFixed(6)},${coords.lon.toFixed(6)}`
        : 'GPS location unavailable';
      const contactLabel = emergencyContactName.trim() || 'Emergency Contact';
      const msg =
        `CHARLIE F4 CRASH ALERT! Rider may need help. ` +
        `Tilt: ${lean}°, Speed: ${speed ?? 0} km/h. Location: ${mapLink}`;
      setSosMessage(msg);

      const statusParts: string[] = [];

      if (emergencyWebhookUrl.trim()) {
        try {
          const res = await fetch(emergencyWebhookUrl.trim(), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              event: 'CRASH_SOS',
              contactName: contactLabel,
              contactPhone: emergencyContactPhone.trim(),
              lean,
              speed: speed ?? 0,
              lat: coords?.lat ?? null,
              lon: coords?.lon ?? null,
              mapsUrl: coords ? mapLink : null,
              timestamp: new Date().toISOString(),
            }),
          });
          if (res.ok) {
            statusParts.push('Webhook alert dispatched');
            appendLog('INFO', 'Emergency webhook SOS dispatched.');
          } else {
            statusParts.push(`Webhook HTTP ${res.status}`);
            appendLog('ERR', `Emergency webhook failed (HTTP ${res.status}).`);
          }
        } catch (err) {
          statusParts.push('Webhook network error');
          appendLog(
            'ERR',
            `Emergency webhook error: ${err instanceof Error ? err.message : String(err)}`
          );
        }
      }

      if (emergencyContactPhone.trim()) {
        statusParts.push(`SMS prepared for ${contactLabel}`);
        if (!smsOpenedRef.current) {
          smsOpenedRef.current = true;
          await openEmergencySms(emergencyContactPhone, msg);
        }
      } else if (!emergencyWebhookUrl.trim()) {
        statusParts.push('No emergency contact configured in Crash Guard.');
      }

      setSosStatusText(statusParts.join(' • '));
    })();
  }, [
    isSosStage,
    crashSosSentAt,
    markCrashSosSent,
    emergencyContactName,
    emergencyContactPhone,
    emergencyWebhookUrl,
    lean,
    speed,
    appendLog,
    openEmergencySms,
  ]);

  useEffect(() => {
    if (!buzzerMuted) {
      Vibration.vibrate([0, 450, 250, 450], true);
    } else {
      Vibration.cancel();
    }
    return () => {
      Vibration.cancel();
    };
  }, [buzzerMuted]);

  const handleDismiss = () => {
    Vibration.cancel();
    void bleService.acknowledgeCrash();
  };

  const showingPitchAngle =
    pitch !== null && Math.abs(pitch) > Math.abs(lean) + 2;
  const shownAngle = showingPitchAngle ? -pitch : lean;

  return (
    <View
      style={[
        styles.container,
        isSosStage ? styles.containerSos : styles.containerCountdown,
      ]}
    >
      <View style={styles.topPill}>
        <Text style={styles.topPillText}>
          {isSosStage
            ? 'EMERGENCY SOS ACTIVE'
            : showCountdownMode
            ? 'SMART CRASH GUARD • 15S COUNTDOWN'
            : 'IMPACT / TILT DETECTED'}
        </Text>
      </View>

      <View style={styles.centerBlock}>
        <View style={styles.outerRing}>
          <View style={styles.iconCircle}>
            {showCountdownMode ? (
              <Text style={styles.countdownNumber}>{effectiveCountdown}</Text>
            ) : (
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
            )}
          </View>
        </View>

        <Text style={styles.alertTitle}>
          {isSosStage
            ? 'EMERGENCY ALERT SENT'
            : showCountdownMode
            ? 'ARE YOU OK?'
            : 'CRASH / TILT ALERT'}
        </Text>
        <Text style={styles.alertSubtitle}>
          {isSosStage
            ? sosStatusText || 'Preparing emergency location alert...'
            : showCountdownMode
            ? `Bike tilt/impact confirmed. Notifying ${
                emergencyContactName.trim() ||
                emergencyContactPhone.trim() ||
                'emergency contact'
              } in ${effectiveCountdown}s unless cancelled.`
            : `MPU6050 threshold exceeded on VisteonCluster. ${
                buzzerMuted ? 'Buzzer muted.' : 'Buzzer active.'
              }`}
        </Text>

        <View style={styles.angleCard}>
          <Text style={styles.angleLabel}>
            {showingPitchAngle ? 'LIVE PITCH ANGLE' : 'LIVE ROLL ANGLE'}
          </Text>
          <Text style={styles.angleValue}>
            {shownAngle > 0 ? `+${shownAngle}°` : `${shownAngle}°`}
          </Text>
        </View>

        {isSosStage && emergencyContactPhone.trim().length > 0 && sosMessage ? (
          <Pressable
            style={({ pressed }) => [
              styles.smsRetryBtn,
              pressed && styles.ackButtonPressed,
            ]}
            onPress={() =>
              void openEmergencySms(emergencyContactPhone, sosMessage)
            }
          >
            <Text style={styles.smsRetryText}>
              OPEN SMS TO {emergencyContactName.trim() || emergencyContactPhone}
            </Text>
          </Pressable>
        ) : null}

        {isSosStage && !emergencyContactPhone.trim() ? (
          <Pressable
            style={({ pressed }) => [
              styles.smsRetryBtn,
              pressed && styles.ackButtonPressed,
            ]}
            onPress={() => {
              handleDismiss();
              setSafetyModalOpen(true);
            }}
          >
            <Text style={styles.smsRetryText}>SET EMERGENCY CONTACT</Text>
          </Pressable>
        ) : null}
      </View>

      <Pressable
        style={({ pressed }) => [
          styles.ackButton,
          pressed && styles.ackButtonPressed,
        ]}
        onPress={handleDismiss}
      >
        <Text style={styles.ackButtonText}>
          {isSosStage
            ? 'DISMISS & RESET CLUSTER'
            : showCountdownMode
            ? "I'M OK — CANCEL ALERT"
            : 'ACKNOWLEDGE & DISMISS'}
        </Text>
      </Pressable>
    </View>
  );
};

export const CrashAlertModal: React.FC = () => {
  const crash = useClusterStore((s) => s.telemetry.crash);
  const lean = useClusterStore((s) => s.telemetry.lean);
  const pitch = useClusterStore((s) => s.telemetry.pitch);
  const crashDismissedAt = useClusterStore((s) => s.crashDismissedAt);

  const tiltTriggered =
    Math.abs(lean) >= 50 || (pitch !== null && Math.abs(pitch) >= 50);
  const isVisible =
    (crash === 1 || tiltTriggered) && crashDismissedAt === null;

  return (
    <Modal
      visible={isVisible}
      animationType="fade"
      transparent={false}
      statusBarTranslucent
      onRequestClose={() => {
        Vibration.cancel();
        void bleService.acknowledgeCrash();
      }}
    >
      {isVisible ? <CrashAlertContent /> : null}
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingTop: 56,
    paddingBottom: 36,
  },
  containerCountdown: {
    backgroundColor: '#991B1B',
  },
  containerSos: {
    backgroundColor: THEME.colors.critical,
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
    width: 124,
    height: 124,
    borderRadius: 62,
    borderWidth: 3,
    borderColor: 'rgba(255, 255, 255, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  iconCircle: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: 'rgba(0, 0, 0, 0.28)',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  countdownNumber: {
    color: '#FFFFFF',
    fontSize: 44,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  alertTitle: {
    color: '#FFFFFF',
    fontSize: 25,
    fontWeight: '900',
    letterSpacing: 0.4,
    textAlign: 'center',
  },
  alertSubtitle: {
    color: 'rgba(255, 255, 255, 0.92)',
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: 8,
    maxWidth: 290,
  },
  angleCard: {
    marginTop: 20,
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
    fontSize: 36,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
    marginTop: 4,
  },
  smsRetryBtn: {
    marginTop: 16,
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.45)',
    borderRadius: THEME.radius.pill,
    paddingHorizontal: 20,
    paddingVertical: 11,
  },
  smsRetryText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.6,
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
