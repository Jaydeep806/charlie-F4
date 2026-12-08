import { Permission, PermissionsAndroid, Platform } from 'react-native';

export interface PermissionCheckResult {
  granted: boolean;
  deniedPermissions: string[];
}

async function filterMissingPermissions(
  permissions: Permission[]
): Promise<Permission[]> {
  const checks = await Promise.all(
    permissions.map(async (perm) => ({
      perm,
      has: await PermissionsAndroid.check(perm),
    }))
  );
  return checks.filter((item) => !item.has).map((item) => item.perm);
}

export async function requestBlePermissions(): Promise<PermissionCheckResult> {
  if (Platform.OS !== 'android') {
    return { granted: true, deniedPermissions: [] };
  }

  const apiLevel =
    typeof Platform.Version === 'number'
      ? Platform.Version
      : parseInt(String(Platform.Version), 10);

  if (apiLevel >= 31) {
    const required: Permission[] = [
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
      PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
    ];

    const missing = await filterMissingPermissions(required);
    if (missing.length === 0) {
      return { granted: true, deniedPermissions: [] };
    }

    const results = await PermissionsAndroid.requestMultiple(missing);
    const denied = missing.filter(
      (perm) => results[perm] !== PermissionsAndroid.RESULTS.GRANTED
    );

    return {
      granted: denied.length === 0,
      deniedPermissions: denied,
    };
  }

  const locationPermission = PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION;
  const alreadyGranted = await PermissionsAndroid.check(locationPermission);
  if (alreadyGranted) {
    return { granted: true, deniedPermissions: [] };
  }

  const result = await PermissionsAndroid.request(locationPermission, {
    title: 'Location Permission Required',
    message:
      'Visteon Cluster needs location access to scan for Bluetooth Low Energy devices.',
    buttonPositive: 'Allow',
    buttonNegative: 'Deny',
  });

  const granted = result === PermissionsAndroid.RESULTS.GRANTED;
  return {
    granted,
    deniedPermissions: granted ? [] : [locationPermission],
  };
}
