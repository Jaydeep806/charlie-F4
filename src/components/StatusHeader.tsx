import React from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { THEME } from '../constants/theme';
import { bleService } from '../services/bleService';
import { useClusterStore } from '../store/useClusterStore';

interface StatusHeaderProps {
  onOpenScanner: () => void;
}

export const StatusHeader: React.FC<StatusHeaderProps> = ({
  onOpenScanner,
}) => {
  const connectionStatus = useClusterStore((s) => s.connectionStatus);
  const connectedDevice = useClusterStore((s) => s.connectedDevice);
  const bluetoothDisabledPrompt = useClusterStore(
    (s) => s.bluetoothDisabledPrompt
  );

  const isConnected = connectionStatus === 'connected';
  const isBusy =
    connectionStatus === 'scanning' || connectionStatus === 'connecting';

  const dotColor = isConnected || isBusy
    ? THEME.colors.accent
    : THEME.colors.textMuted;

  const pillLabel = isConnected
    ? connectedDevice?.name ?? 'VisteonCluster'
    : connectionStatus === 'connecting'
    ? 'Connecting...'
    : connectionStatus === 'scanning'
    ? 'Scanning...'
    : 'Connect BLE';

  const handlePressPill = () => {
    if (isConnected) {
      Alert.alert(
        connectedDevice?.name ?? 'VisteonCluster',
        `Connected (${connectedDevice?.id ?? ''})\nMTU: ${
          connectedDevice?.mtu ?? 'Default'
        }`,
        [
          { text: 'Open Scanner', onPress: onOpenScanner },
          {
            text: 'Disconnect',
            style: 'destructive',
            onPress: () => {
              void bleService.disconnect();
            },
          },
          { text: 'Cancel', style: 'cancel' },
        ]
      );
    } else {
      onOpenScanner();
    }
  };

  return (
    <View style={styles.wrapper}>
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <View style={styles.shieldCircle}>
            <Svg width={22} height={22} viewBox="0 0 28 28" fill="none">
              <Path
                d="M14 2.5L23.5 6.2V13.8C23.5 19.6 19.4 24.4 14 26C8.6 24.4 4.5 19.6 4.5 13.8V6.2L14 2.5Z"
                fill="#FFFFFF"
                stroke="#121212"
                strokeWidth={1.3}
              />
              <Path
                d="M8.5 9.2C12.5 8.5 16.8 9.2 20 11.5C15.8 11.2 12.8 13.4 12.2 19.5C11.2 15.2 10.6 11.8 8.5 9.2Z"
                fill={THEME.colors.accent}
              />
            </Svg>
          </View>
          <View>
            <Text style={styles.brandTitle}>Charlie F4</Text>
            <Text style={styles.brandSub}>VisteonCluster</Text>
          </View>
        </View>

        <Pressable
          style={({ pressed }) => [
            styles.pill,
            isConnected
              ? styles.pillConnected
              : isBusy
              ? styles.pillBusy
              : styles.pillDisconnected,
            pressed && styles.pillPressed,
          ]}
          hitSlop={8}
          onPress={handlePressPill}
        >
          <View style={[styles.dot, { backgroundColor: dotColor }]} />
          <Text
            style={[
              styles.pillText,
              isBusy && { color: THEME.colors.accent },
              !isConnected && !isBusy && { color: THEME.colors.textSecondary },
            ]}
          >
            {pillLabel}
          </Text>
        </Pressable>
      </View>

      {bluetoothDisabledPrompt && (
        <View style={styles.btBanner}>
          <Text style={styles.btBannerText}>
            Bluetooth OFF. Enable Bluetooth to sync VisteonCluster.
          </Text>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    backgroundColor: THEME.colors.background,
    borderBottomWidth: 1,
    borderBottomColor: '#1E1E1E',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 11,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  shieldCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandTitle: {
    color: THEME.colors.textPrimary,
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  brandSub: {
    color: THEME.colors.textSecondary,
    fontSize: 10.5,
    fontWeight: '500',
    marginTop: 1,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: THEME.radius.pill,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 7,
  },
  pillConnected: {
    backgroundColor: THEME.colors.surface,
    borderColor: '#313B18',
  },
  pillBusy: {
    backgroundColor: THEME.colors.accentSurface,
    borderColor: THEME.colors.accentBorder,
  },
  pillDisconnected: {
    backgroundColor: THEME.colors.surface,
    borderColor: '#2E2E2E',
  },
  pillPressed: {
    opacity: 0.78,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  pillText: {
    color: THEME.colors.textPrimary,
    fontSize: 12,
    fontWeight: '600',
  },
  btBanner: {
    backgroundColor: THEME.colors.warningDim,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 179, 0, 0.35)',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  btBannerText: {
    color: THEME.colors.warning,
    fontSize: 11.5,
    fontWeight: '600',
    textAlign: 'center',
  },
});
