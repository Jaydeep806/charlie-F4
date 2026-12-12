import React, { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { THEME } from '../constants/theme';
import { bleService } from '../services/bleService';
import { useClusterStore } from '../store/useClusterStore';
import { SpeedSourceMode, SpeedUnit } from '../types/cluster';

const PRESET_LIMITS = [0, 40, 60, 80, 100, 120] as const;
const PRESET_TANK_RANGES = [150, 200, 250, 300, 350] as const;

interface SafetySettingsModalProps {
  visible: boolean;
  onClose: () => void;
}

const SafetySettingsContent: React.FC<{ onClose: () => void }> = ({
  onClose,
}) => {
  const connectionStatus = useClusterStore((s) => s.connectionStatus);
  const speedSourceMode = useClusterStore((s) => s.speedSourceMode);
  const speedLimitKmh = useClusterStore((s) => s.speedLimitKmh);
  const tankFullRangeKm = useClusterStore((s) => s.tankFullRangeKm);
  const speedUnit = useClusterStore((s) => s.speedUnit);
  const autoNightTheme = useClusterStore((s) => s.autoNightTheme);
  const emergencyContactName = useClusterStore((s) => s.emergencyContactName);
  const emergencyContactPhone = useClusterStore((s) => s.emergencyContactPhone);
  const emergencyWebhookUrl = useClusterStore((s) => s.emergencyWebhookUrl);
  const setEmergencyContact = useClusterStore((s) => s.setEmergencyContact);

  const [contactName, setContactName] = useState(emergencyContactName);
  const [contactPhone, setContactPhone] = useState(emergencyContactPhone);
  const [webhookUrl, setWebhookUrl] = useState(emergencyWebhookUrl);
  const [otaMode, setOtaMode] = useState<'AP' | 'STA'>('AP');
  const [otaSsid, setOtaSsid] = useState('');
  const [otaPass, setOtaPass] = useState('');

  const isConnected = connectionStatus === 'connected';

  const handleSelectSpeedSource = (src: SpeedSourceMode) => {
    void bleService.setSpeedSource(src);
  };

  const handleSelectLimit = (lim: number) => {
    void bleService.setSpeedLimit(lim);
  };

  const handleSaveAndClose = () => {
    setEmergencyContact({
      name: contactName.trim(),
      phone: contactPhone.trim(),
      webhookUrl: webhookUrl.trim(),
    });
    onClose();
  };

  const handleTriggerCrashTest = () => {
    setEmergencyContact({
      name: contactName.trim(),
      phone: contactPhone.trim(),
      webhookUrl: webhookUrl.trim(),
    });
    onClose();
    void bleService.triggerCrashTest();
  };

  const handleStartOta = () => {
    if (!isConnected) {
      Alert.alert(
        'Cluster Disconnected',
        'Connect to VisteonCluster via BLE to trigger WiFi OTA mode.'
      );
      return;
    }
    if (otaMode === 'STA' && !otaSsid.trim()) {
      Alert.alert('WiFi SSID Required', 'Enter your WiFi or hotspot SSID.');
      return;
    }
    Alert.alert(
      'Enter WiFi OTA Mode?',
      otaMode === 'AP'
        ? 'BLE will disconnect and the cluster will start hotspot "CharlieF4-OTA" (pass: charlief4). Connect your phone to that WiFi and open http://192.168.4.1.'
        : `BLE will disconnect and the cluster will join "${otaSsid.trim()}" to host the OTA uploader.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Start OTA',
          onPress: () => {
            if (otaMode === 'AP') {
              void bleService.startClusterOtaAp();
            } else {
              void bleService.startClusterOtaSta(otaSsid, otaPass);
            }
          },
        },
      ]
    );
  };

  return (
    <KeyboardAvoidingView
      style={styles.backdrop}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.sheet}>
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>Safety &amp; Speed Settings</Text>
            <Text style={styles.subtitle}>
              {isConnected
                ? 'Changes sync live to VisteonCluster'
                : 'Offline — syncs on BLE connect'}
            </Text>
          </View>
          <Pressable
            style={({ pressed }) => [styles.closeBtn, pressed && styles.pressed]}
            onPress={handleSaveAndClose}
          >
            <Text style={styles.closeBtnText}>Done</Text>
          </Pressable>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.body}
          keyboardShouldPersistTaps="handled"
        >
          {/* 1. Speed Source */}
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>SPEED SOURCE</Text>
            <View style={styles.rowGap}>
              {(['GPS', 'IMU'] as const).map((src) => {
                const active = speedSourceMode === src;
                return (
                  <Pressable
                    key={src}
                    style={[
                      styles.choiceBtn,
                      active && styles.choiceBtnActive,
                    ]}
                    onPress={() => handleSelectSpeedSource(src)}
                  >
                    <Text
                      style={[
                        styles.choiceText,
                        active && styles.choiceTextActive,
                      ]}
                    >
                      {src === 'GPS' ? 'Phone GPS (1 Hz)' : 'Hardware IMU'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={styles.helperText}>
              GPS streams live speed continuously with a 5s timeout guard.
            </Text>
          </View>

          {/* 2. Overspeed Warning */}
          <View style={styles.section}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionLabel}>OVERSPEED WARNING</Text>
              <Text style={styles.limitBadge}>
                {speedLimitKmh === 0 ? 'OFF' : `${speedLimitKmh} km/h`}
              </Text>
            </View>

            <View style={styles.presetGrid}>
              {PRESET_LIMITS.map((lim) => {
                const active = speedLimitKmh === lim;
                return (
                  <Pressable
                    key={lim}
                    style={[
                      styles.limitChip,
                      active && styles.limitChipActive,
                    ]}
                    onPress={() => handleSelectLimit(lim)}
                  >
                    <Text
                      style={[
                        styles.limitChipText,
                        active && styles.limitChipTextActive,
                      ]}
                    >
                      {lim === 0 ? 'OFF' : `${lim}`}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.stepperRow}>
              <Pressable
                style={styles.stepperBtn}
                onPress={() =>
                  handleSelectLimit(
                    speedLimitKmh <= 20 ? 0 : speedLimitKmh - 5
                  )
                }
              >
                <Text style={styles.stepperText}>-5 km/h</Text>
              </Pressable>
              <Pressable
                style={styles.stepperBtn}
                onPress={() =>
                  handleSelectLimit(
                    speedLimitKmh === 0
                      ? 40
                      : Math.min(140, speedLimitKmh + 5)
                  )
                }
              >
                <Text style={styles.stepperText}>+5 km/h</Text>
              </Pressable>
            </View>
          </View>

          {/* 2B. Fuel Tank Range Calibration */}
          <View style={styles.section}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionLabel}>FULL-TANK RANGE (DTE)</Text>
              <Text style={styles.limitBadge}>{tankFullRangeKm} km</Text>
            </View>
            <View style={styles.presetGrid}>
              {PRESET_TANK_RANGES.map((km) => {
                const active = tankFullRangeKm === km;
                return (
                  <Pressable
                    key={km}
                    style={[
                      styles.limitChip,
                      active && styles.limitChipActive,
                    ]}
                    onPress={() => void bleService.setTankFullRange(km)}
                  >
                    <Text
                      style={[
                        styles.limitChipText,
                        active && styles.limitChipTextActive,
                      ]}
                    >
                      {km} km
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* 2C. Units, Auto Night Theme & Cluster Popups */}
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>DISPLAY UNITS &amp; AUTO NIGHT</Text>
            <View style={styles.rowGap}>
              {(['KMH', 'MPH'] as SpeedUnit[]).map((u) => {
                const active = speedUnit === u;
                return (
                  <Pressable
                    key={u}
                    style={[styles.choiceBtn, active && styles.choiceBtnActive]}
                    onPress={() => void bleService.setSpeedUnit(u)}
                  >
                    <Text
                      style={[
                        styles.choiceText,
                        active && styles.choiceTextActive,
                      ]}
                    >
                      {u === 'KMH' ? 'km/h & km' : 'mph & mi'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Pressable
              style={[
                styles.choiceBtn,
                autoNightTheme && styles.choiceBtnActive,
              ]}
              onPress={() => void bleService.setAutoNightTheme(!autoNightTheme)}
            >
              <Text
                style={[
                  styles.choiceText,
                  autoNightTheme && styles.choiceTextActive,
                ]}
              >
                Auto Night Theme (19:00–06:00):{' '}
                {autoNightTheme ? 'ON' : 'OFF'}
              </Text>
            </Pressable>

            {isConnected && (
              <View style={styles.rowGap}>
                <Pressable
                  style={styles.stepperBtn}
                  onPress={() => void bleService.sendClusterCallAlert('Alex Rider')}
                >
                  <Text style={styles.stepperText}>Test Call Popup</Text>
                </Pressable>
                <Pressable
                  style={styles.stepperBtn}
                  onPress={() =>
                    void bleService.sendClusterMessageAlert(
                      'Team',
                      'Meet at fuel stop'
                    )
                  }
                >
                  <Text style={styles.stepperText}>Test Msg Popup</Text>
                </Pressable>
              </View>
            )}
          </View>

          {/* 3. Smart Crash Guard & Emergency Contact */}
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>
              CRASH GUARD EMERGENCY CONTACT
            </Text>
            <Text style={styles.helperText}>
              After 5s stationary tilt confirmation and a 15s countdown, SOS
              prepares an SMS with your GPS link (or triggers your webhook).
            </Text>

            <TextInput
              style={styles.input}
              value={contactName}
              onChangeText={setContactName}
              placeholder="Contact Name (e.g. Mom)"
              placeholderTextColor={THEME.colors.textMuted}
            />
            <TextInput
              style={styles.input}
              value={contactPhone}
              onChangeText={setContactPhone}
              placeholder="Phone Number (e.g. +919876543210)"
              placeholderTextColor={THEME.colors.textMuted}
              keyboardType="phone-pad"
            />
            <TextInput
              style={styles.input}
              value={webhookUrl}
              onChangeText={setWebhookUrl}
              placeholder="Optional SOS Webhook URL (https://...)"
              placeholderTextColor={THEME.colors.textMuted}
              autoCapitalize="none"
              keyboardType="url"
            />
          </View>

          {/* 4. WiFi Firmware OTA Update */}
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>FIRMWARE UPDATE (WIFI OTA)</Text>
            <Text style={styles.helperText}>
              Pauses BLE and starts an HTTP .bin uploader on the ESP32-S3.
              Requires an OTA partition scheme in Arduino IDE.
            </Text>

            <View style={styles.rowGap}>
              <Pressable
                style={[
                  styles.choiceBtn,
                  otaMode === 'AP' && styles.choiceBtnActive,
                ]}
                onPress={() => setOtaMode('AP')}
              >
                <Text
                  style={[
                    styles.choiceText,
                    otaMode === 'AP' && styles.choiceTextActive,
                  ]}
                >
                  Cluster AP (192.168.4.1)
                </Text>
              </Pressable>
              <Pressable
                style={[
                  styles.choiceBtn,
                  otaMode === 'STA' && styles.choiceBtnActive,
                ]}
                onPress={() => setOtaMode('STA')}
              >
                <Text
                  style={[
                    styles.choiceText,
                    otaMode === 'STA' && styles.choiceTextActive,
                  ]}
                >
                  Join WiFi / Hotspot
                </Text>
              </Pressable>
            </View>

            {otaMode === 'STA' && (
              <>
                <TextInput
                  style={styles.input}
                  value={otaSsid}
                  onChangeText={setOtaSsid}
                  placeholder="WiFi SSID"
                  placeholderTextColor={THEME.colors.textMuted}
                  autoCapitalize="none"
                />
                <TextInput
                  style={styles.input}
                  value={otaPass}
                  onChangeText={setOtaPass}
                  placeholder="WiFi Password"
                  placeholderTextColor={THEME.colors.textMuted}
                  secureTextEntry
                  autoCapitalize="none"
                />
              </>
            )}

            <View style={styles.rowGap}>
              <Pressable
                style={[styles.stepperBtn, { flex: 1.4 }]}
                onPress={handleStartOta}
              >
                <Text style={[styles.stepperText, { color: THEME.colors.accent }]}>
                  Enter OTA Mode
                </Text>
              </Pressable>
              <Pressable
                style={styles.stepperBtn}
                onPress={() => void Linking.openURL('http://192.168.4.1')}
              >
                <Text style={styles.stepperText}>Open 192.168.4.1</Text>
              </Pressable>
            </View>
          </View>

          {/* 5. Test Crash Countdown */}
          <Pressable
            style={({ pressed }) => [
              styles.testBtn,
              pressed && styles.pressed,
            ]}
            onPress={handleTriggerCrashTest}
          >
            <Text style={styles.testBtnText}>
              {isConnected
                ? 'TEST HARDWARE CRASH COUNTDOWN (15s)'
                : 'SIMULATE CRASH COUNTDOWN (15s)'}
            </Text>
          </Pressable>
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
};

export const SafetySettingsModal: React.FC<SafetySettingsModalProps> = ({
  visible,
  onClose,
}) => {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      statusBarTranslucent
      onRequestClose={onClose}
    >
      {visible ? <SafetySettingsContent onClose={onClose} /> : null}
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: THEME.colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: THEME.colors.border,
    maxHeight: '88%',
    paddingBottom: 24,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: THEME.colors.border,
  },
  title: {
    color: THEME.colors.textPrimary,
    fontSize: 16,
    fontWeight: '800',
  },
  subtitle: {
    color: THEME.colors.textSecondary,
    fontSize: 11,
    marginTop: 2,
  },
  closeBtn: {
    backgroundColor: THEME.colors.accent,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: THEME.radius.pill,
  },
  closeBtnText: {
    color: '#0E0E0E',
    fontSize: 12,
    fontWeight: '800',
  },
  body: {
    padding: 16,
    gap: 16,
  },
  section: {
    backgroundColor: THEME.colors.surfaceDark,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    padding: 13,
    gap: 10,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionLabel: {
    color: THEME.colors.textSecondary,
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  limitBadge: {
    color: THEME.colors.accent,
    fontSize: 12,
    fontWeight: '800',
  },
  helperText: {
    color: THEME.colors.textSecondary,
    fontSize: 11,
    lineHeight: 16,
  },
  rowGap: {
    flexDirection: 'row',
    gap: 8,
  },
  choiceBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    backgroundColor: THEME.colors.surfaceElevated,
    alignItems: 'center',
  },
  choiceBtnActive: {
    borderColor: THEME.colors.accent,
    backgroundColor: THEME.colors.accentSurface,
  },
  choiceText: {
    color: THEME.colors.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  choiceTextActive: {
    color: THEME.colors.accent,
  },
  presetGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  limitChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: THEME.radius.pill,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    backgroundColor: THEME.colors.surfaceElevated,
  },
  limitChipActive: {
    borderColor: THEME.colors.accent,
    backgroundColor: THEME.colors.accentSurface,
  },
  limitChipText: {
    color: THEME.colors.textSecondary,
    fontSize: 11.5,
    fontWeight: '700',
  },
  limitChipTextActive: {
    color: THEME.colors.accent,
  },
  stepperRow: {
    flexDirection: 'row',
    gap: 8,
  },
  stepperBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: THEME.colors.surfaceElevated,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    alignItems: 'center',
  },
  stepperText: {
    color: THEME.colors.textPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  input: {
    backgroundColor: THEME.colors.surfaceElevated,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: THEME.colors.textPrimary,
    fontSize: 13,
  },
  testBtn: {
    backgroundColor: 'rgba(255, 59, 48, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255, 59, 48, 0.45)',
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
  },
  testBtnText: {
    color: THEME.colors.critical,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  pressed: {
    opacity: 0.8,
  },
});
