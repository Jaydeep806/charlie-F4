import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { THEME } from '../constants/theme';
import { bleService } from '../services/bleService';
import { useClusterStore } from '../store/useClusterStore';
import { ScannedDevice } from '../types/cluster';

interface DeviceScanModalProps {
  visible: boolean;
  onClose: () => void;
}

function renderRssiBars(rssi: number | null) {
  const val = rssi ?? -95;
  const level = val > -60 ? 4 : val > -75 ? 3 : val > -85 ? 2 : 1;
  return (
    <View style={styles.rssiBarsRow}>
      {[1, 2, 3, 4].map((bar) => {
        const h = bar * 3 + 3;
        const activeColor =
          bar <= level
            ? level >= 3
              ? THEME.colors.accent
              : THEME.colors.warning
            : '#2C2C2E';
        return (
          <View
            key={bar}
            style={[
              styles.rssiBar,
              { height: h, backgroundColor: activeColor },
            ]}
          />
        );
      })}
    </View>
  );
}

export const DeviceScanModal: React.FC<DeviceScanModalProps> = ({
  visible,
  onClose,
}) => {
  const connectionStatus = useClusterStore((s) => s.connectionStatus);
  const connectedDevice = useClusterStore((s) => s.connectedDevice);
  const scannedDevices = useClusterStore((s) => s.scannedDevices);
  const scanError = useClusterStore((s) => s.scanError);
  const bluetoothDisabledPrompt = useClusterStore(
    (s) => s.bluetoothDisabledPrompt
  );

  const [localError, setLocalError] = useState<string | null>(null);
  const [connectingId, setConnectingId] = useState<string | null>(null);
  const [showUnnamed, setShowUnnamed] = useState(false);

  const isScanning = connectionStatus === 'scanning';
  const isConnected = connectionStatus === 'connected';

  const handleStartScan = async () => {
    setLocalError(null);
    const res = await bleService.startScan();
    if (!res.ok && res.reason) {
      setLocalError(res.reason);
    }
  };

  useEffect(() => {
    if (visible) {
      void handleStartScan();
    } else {
      bleService.stopScan();
      setConnectingId(null);
      setLocalError(null);
    }
  }, [visible]);

  const { displayedDevices, unnamedCount } = useMemo(() => {
    const named = scannedDevices.filter((d) => Boolean(d.name));
    const unnamed = scannedDevices.length - named.length;
    return {
      displayedDevices: showUnnamed ? scannedDevices : named,
      unnamedCount: unnamed,
    };
  }, [scannedDevices, showUnnamed]);

  const handleClosePress = () => {
    if (connectingId !== null) {
      bleService.cancelPendingConnection();
      setConnectingId(null);
    }
    bleService.stopScan();
    onClose();
  };

  const handleStopOrRescanPress = () => {
    if (isScanning) {
      bleService.stopScan();
    } else {
      void handleStartScan();
    }
  };

  const handleSelectDevice = async (device: ScannedDevice) => {
    setLocalError(null);
    setConnectingId(device.id);
    const res = await bleService.connectToDevice(device.id);
    setConnectingId(null);
    if (res.ok) {
      onClose();
    } else {
      setLocalError(
        res.error
          ? `Connect failed (${device.name ?? device.id}): ${res.error}`
          : `Could not connect to ${device.name ?? device.id}. Make sure the cluster is powered on and nearby.`
      );
    }
  };

  const handleDisconnect = async () => {
    await bleService.disconnect();
    onClose();
  };

  const combinedError = localError ?? scanError;

  if (!visible) {
    return null;
  }

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={handleClosePress}
    >
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.dragHandle} />

          <View style={styles.sheetHeader}>
            <View style={styles.titleRow}>
              <View style={styles.radarCircle}>
                <Svg width={24} height={24} viewBox="0 0 24 24">
                  <Circle
                    cx="12"
                    cy="12"
                    r="8"
                    stroke={THEME.colors.accent}
                    strokeWidth={1.6}
                    strokeDasharray="10 6"
                    fill="none"
                  />
                  <Circle cx="12" cy="12" r="2.5" fill={THEME.colors.accent} />
                </Svg>
              </View>
              <View>
                <Text style={styles.sheetTitle}>BLE Device Scanner</Text>
                <Text style={styles.sheetSubtitle}>
                  VisteonCluster priority • LowLatency
                </Text>
              </View>
            </View>
            <Pressable
              style={({ pressed }) => [
                styles.closeBtn,
                pressed && styles.btnPressed,
              ]}
              hitSlop={10}
              onPress={handleClosePress}
            >
              <Text style={styles.closeBtnText}>✕</Text>
            </Pressable>
          </View>

          {bluetoothDisabledPrompt && (
            <View style={styles.warningBanner}>
              <Text style={styles.warningTitle}>Bluetooth is turned off</Text>
              <Text style={styles.warningText}>
                Enable Bluetooth in Android Quick Settings and tap Rescan.
              </Text>
            </View>
          )}

          {combinedError && (
            <View style={styles.errorBanner}>
              <Text style={styles.errorText}>{combinedError}</Text>
            </View>
          )}

          <View style={styles.scanBar}>
            <View style={styles.unnamedRow}>
              <Switch
                value={showUnnamed}
                onValueChange={setShowUnnamed}
                trackColor={{
                  false: '#2A2A2A',
                  true: THEME.colors.accentDim,
                }}
                thumbColor={
                  showUnnamed ? THEME.colors.accent : THEME.colors.textSecondary
                }
              />
              <Text style={styles.unnamedLabel}>
                Show unnamed{unnamedCount > 0 ? ` (${unnamedCount})` : ''}
              </Text>
            </View>

            <Pressable
              style={({ pressed }) => [
                styles.rescanBtn,
                isScanning && styles.stopBtn,
                pressed && styles.btnPressed,
              ]}
              hitSlop={10}
              disabled={connectingId !== null}
              onPress={handleStopOrRescanPress}
            >
              <Text
                style={[
                  styles.rescanBtnText,
                  isScanning && styles.stopBtnText,
                ]}
              >
                {isScanning ? 'Stop' : 'Rescan'}
              </Text>
            </Pressable>
          </View>

          {connectingId !== null && (
            <View style={styles.connectingBanner}>
              <ActivityIndicator size="small" color={THEME.colors.accent} />
              <Text style={styles.connectingBannerText}>
                Connecting, negotiating MTU 512 &amp; discovering services...
              </Text>
            </View>
          )}

          <FlatList
            data={displayedDevices}
            keyExtractor={(item) => item.id}
            style={styles.list}
            keyboardShouldPersistTaps="handled"
            removeClippedSubviews
            contentContainerStyle={
              displayedDevices.length === 0 ? styles.emptyContainer : undefined
            }
            ListEmptyComponent={
              <Text style={styles.emptyText}>
                {isScanning
                  ? 'Searching for VisteonCluster...'
                  : 'No named BLE devices found. Ensure ESP32-S3 shows BLE WAIT and Location is enabled.'}
              </Text>
            }
            renderItem={({ item }) => {
              const isVisteon = (item.name ?? '')
                .toLowerCase()
                .includes('visteon');
              const isThisConnecting = connectingId === item.id;
              const isThisConnected =
                isConnected && connectedDevice?.id === item.id;

              return (
                <Pressable
                  style={({ pressed }) => [
                    styles.deviceRow,
                    isVisteon && styles.deviceRowPriority,
                    pressed && styles.deviceRowPressed,
                  ]}
                  disabled={connectingId !== null}
                  onPress={() => handleSelectDevice(item)}
                >
                  <View style={styles.deviceInfo}>
                    <View style={styles.nameRow}>
                      <Text style={styles.deviceName}>
                        {item.name ?? 'Unnamed Device'}
                      </Text>
                      {isVisteon && (
                        <View style={styles.targetBadge}>
                          <Text style={styles.targetBadgeText}>TARGET</Text>
                        </View>
                      )}
                      {isThisConnected && (
                        <View style={styles.connectedBadge}>
                          <Text style={styles.connectedBadgeText}>
                            CONNECTED
                          </Text>
                        </View>
                      )}
                    </View>
                    <Text style={styles.deviceId}>{item.id}</Text>
                  </View>

                  <View style={styles.deviceRight}>
                    {isThisConnecting ? (
                      <ActivityIndicator
                        size="small"
                        color={THEME.colors.accent}
                      />
                    ) : (
                      <View style={styles.rssiWrap}>
                        <Text style={styles.rssiText}>
                          {item.rssi !== null ? `${item.rssi} dBm` : '--'}
                        </Text>
                        {renderRssiBars(item.rssi)}
                      </View>
                    )}
                  </View>
                </Pressable>
              );
            }}
          />

          {isConnected && (
            <Pressable
              style={({ pressed }) => [
                styles.disconnectBtn,
                pressed && styles.btnPressed,
              ]}
              onPress={handleDisconnect}
            >
              <Text style={styles.disconnectBtnText}>
                Disconnect {connectedDevice?.name ?? 'VisteonCluster'}
              </Text>
            </Pressable>
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.78)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: THEME.colors.surfaceDark,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderColor: THEME.colors.border,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 24,
    maxHeight: '82%',
    minHeight: 380,
    gap: 12,
  },
  dragHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.20)',
    alignSelf: 'center',
    marginBottom: 4,
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  radarCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: THEME.colors.accentSurface,
    borderWidth: 1,
    borderColor: THEME.colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetTitle: {
    color: THEME.colors.textPrimary,
    fontSize: 16,
    fontWeight: '800',
  },
  sheetSubtitle: {
    color: THEME.colors.textSecondary,
    fontSize: 11,
    marginTop: 1,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#242426',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: {
    color: THEME.colors.textPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  btnPressed: {
    opacity: 0.72,
  },
  warningBanner: {
    backgroundColor: THEME.colors.warningDim,
    borderColor: 'rgba(255, 179, 0, 0.35)',
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
  },
  warningTitle: {
    color: THEME.colors.warning,
    fontSize: 12.5,
    fontWeight: '800',
  },
  warningText: {
    color: THEME.colors.textPrimary,
    fontSize: 11.5,
    marginTop: 2,
  },
  errorBanner: {
    backgroundColor: THEME.colors.criticalDim,
    borderColor: 'rgba(255, 59, 48, 0.4)',
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
  },
  errorText: {
    color: THEME.colors.critical,
    fontSize: 12,
    fontWeight: '600',
  },
  scanBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#101010',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#242424',
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  unnamedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  unnamedLabel: {
    color: THEME.colors.textPrimary,
    fontSize: 12,
    fontWeight: '500',
  },
  rescanBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  rescanBtnText: {
    color: THEME.colors.accent,
    fontSize: 12.5,
    fontWeight: '800',
  },
  stopBtn: {
    backgroundColor: THEME.colors.criticalDim,
  },
  stopBtnText: {
    color: THEME.colors.critical,
  },
  connectingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: THEME.colors.accentSurface,
    borderColor: THEME.colors.accentBorder,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  connectingBannerText: {
    color: THEME.colors.accent,
    fontSize: 11.5,
    fontWeight: '600',
    flex: 1,
  },
  list: {
    flexGrow: 0,
  },
  emptyContainer: {
    paddingVertical: 28,
    alignItems: 'center',
  },
  emptyText: {
    color: THEME.colors.textSecondary,
    fontSize: 12.5,
    textAlign: 'center',
    lineHeight: 18,
  },
  deviceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#121212',
    borderColor: '#262626',
    borderWidth: 1,
    borderRadius: 16,
    padding: 13,
    marginBottom: 8,
  },
  deviceRowPriority: {
    borderColor: THEME.colors.accentBorder,
    backgroundColor: '#212614',
  },
  deviceRowPressed: {
    opacity: 0.75,
  },
  deviceInfo: {
    flex: 1,
    gap: 3,
    marginRight: 10,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  deviceName: {
    color: THEME.colors.textPrimary,
    fontSize: 13.5,
    fontWeight: '700',
  },
  targetBadge: {
    backgroundColor: THEME.colors.accent,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  targetBadgeText: {
    color: '#0E0E0E',
    fontSize: 9,
    fontWeight: '900',
  },
  connectedBadge: {
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  connectedBadgeText: {
    color: THEME.colors.accent,
    fontSize: 9,
    fontWeight: '800',
  },
  deviceId: {
    color: THEME.colors.textSecondary,
    fontSize: 10.5,
  },
  deviceRight: {
    alignItems: 'flex-end',
  },
  rssiWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  rssiText: {
    color: THEME.colors.textSecondary,
    fontSize: 11,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  rssiBarsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 2,
    height: 16,
  },
  rssiBar: {
    width: 3.5,
    borderRadius: 1.5,
  },
  disconnectBtn: {
    backgroundColor: THEME.colors.criticalDim,
    borderColor: 'rgba(255, 59, 48, 0.35)',
    borderWidth: 1,
    borderRadius: THEME.radius.pill,
    paddingVertical: 12,
    alignItems: 'center',
  },
  disconnectBtnText: {
    color: THEME.colors.critical,
    fontSize: 12.5,
    fontWeight: '800',
  },
});
