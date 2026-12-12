import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { DarkTheme, NavigationContainer } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { Text, View } from 'react-native';
import {
  SafeAreaProvider,
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import Svg, { Line, Path, Polygon, Polyline } from 'react-native-svg';
import { CrashAlertModal } from './src/components/CrashAlertModal';
import { DeviceScanModal } from './src/components/DeviceScanModal';
import { SafetySettingsModal } from './src/components/SafetySettingsModal';
import { StatusHeader } from './src/components/StatusHeader';
import { THEME } from './src/constants/theme';
import { DashboardScreen } from './src/screens/DashboardScreen';
import { DiagnosticsScreen } from './src/screens/DiagnosticsScreen';
import { NavigationScreen } from './src/screens/NavigationScreen';
import { bleService } from './src/services/bleService';
import { initSpeedStreamer } from './src/services/speedService';
import { useClusterStore } from './src/store/useClusterStore';

type RootTabParamList = {
  Dashboard: undefined;
  Navigation: undefined;
  Diagnostics: undefined;
};

const Tab = createBottomTabNavigator<RootTabParamList>();

const CockpitNavigationTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: THEME.colors.accent,
    background: THEME.colors.background,
    card: THEME.colors.surfaceDark,
    text: THEME.colors.textPrimary,
    border: '#262626',
    notification: THEME.colors.critical,
  },
};

function renderTabIcon(routeName: keyof RootTabParamList, color: string) {
  if (routeName === 'Dashboard') {
    return (
      <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
        <Path
          d="M12 14L16 10"
          stroke={color}
          strokeWidth={2.2}
          strokeLinecap="round"
        />
        <Path
          d="M3.34 19A10 10 0 1 1 20.66 19"
          stroke={color}
          strokeWidth={2.2}
          strokeLinecap="round"
        />
      </Svg>
    );
  }

  if (routeName === 'Navigation') {
    return (
      <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
        <Polygon
          points="3 11 22 2 13 21 11 13 3 11"
          stroke={color}
          strokeWidth={2.2}
          strokeLinejoin="round"
        />
      </Svg>
    );
  }

  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
      <Polyline
        points="4 17 10 11 4 5"
        stroke={color}
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Line
        x1="12"
        y1="19"
        x2="20"
        y2="19"
        stroke={color}
        strokeWidth={2.2}
        strokeLinecap="round"
      />
    </Svg>
  );
}

const MainLayout: React.FC = () => {
  const scanModalOpen = useClusterStore((s) => s.scanModalOpen);
  const setScanModalOpen = useClusterStore((s) => s.setScanModalOpen);
  const safetyModalOpen = useClusterStore((s) => s.safetyModalOpen);
  const setSafetyModalOpen = useClusterStore((s) => s.setSafetyModalOpen);
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, 10);

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: THEME.colors.background }}
      edges={['top', 'left', 'right']}
    >
      <StatusBar style="light" />

      <StatusHeader onOpenScanner={() => setScanModalOpen(true)} />

      <NavigationContainer theme={CockpitNavigationTheme}>
        <Tab.Navigator
          screenOptions={({ route }) => ({
            headerShown: false,
            tabBarHideOnKeyboard: true,
            tabBarStyle: {
              backgroundColor: THEME.colors.surfaceDark,
              borderTopColor: '#262626',
              borderTopWidth: 1,
              height: 60 + bottomInset,
              paddingBottom: bottomInset,
              paddingTop: 6,
            },
            tabBarItemStyle: {
              paddingVertical: 2,
            },
            tabBarActiveTintColor: THEME.colors.accent,
            tabBarInactiveTintColor: THEME.colors.textSecondary,
            tabBarLabel: ({ focused, color }) => (
              <View style={{ alignItems: 'center', gap: 3 }}>
                <Text
                  style={{
                    color,
                    fontSize: 10.5,
                    fontWeight: focused ? '800' : '600',
                  }}
                >
                  {route.name}
                </Text>
                <View
                  style={{
                    width: 16,
                    height: 2,
                    borderRadius: 1,
                    backgroundColor: focused
                      ? THEME.colors.accent
                      : 'transparent',
                  }}
                />
              </View>
            ),
            tabBarIcon: ({ color }) => renderTabIcon(route.name, color),
          })}
        >
          <Tab.Screen name="Dashboard" component={DashboardScreen} />
          <Tab.Screen name="Navigation" component={NavigationScreen} />
          <Tab.Screen name="Diagnostics" component={DiagnosticsScreen} />
        </Tab.Navigator>
      </NavigationContainer>

      <DeviceScanModal
        visible={scanModalOpen}
        onClose={() => setScanModalOpen(false)}
      />
      <SafetySettingsModal
        visible={safetyModalOpen}
        onClose={() => setSafetyModalOpen(false)}
      />
      <CrashAlertModal />
    </SafeAreaView>
  );
};

export default function App() {
  useEffect(() => {
    const unsubscribeBt = bleService.initBluetoothStateListener();
    const unsubscribeSpeed = initSpeedStreamer();
    return () => {
      unsubscribeSpeed();
      unsubscribeBt();
    };
  }, []);

  return (
    <SafeAreaProvider>
      <MainLayout />
    </SafeAreaProvider>
  );
}
