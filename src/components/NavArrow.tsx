import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Path, Polyline } from 'react-native-svg';
import { THEME } from '../constants/theme';
import { NavDirection } from '../types/cluster';

interface NavArrowProps {
  direction: NavDirection;
  size?: number;
  color?: string;
}

export const NavArrow: React.FC<NavArrowProps> = ({
  direction,
  size = 24,
  color,
}) => {
  const resolvedColor =
    color ??
    (direction === 'INFO'
      ? THEME.colors.warning
      : direction === 'READY'
      ? THEME.colors.textSecondary
      : THEME.colors.accent);

  return (
    <View
      style={[
        styles.container,
        {
          width: size + 16,
          height: size + 16,
        },
      ]}
    >
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        {direction === 'LEFT' && (
          <>
            <Path
              d="M9 14L4 9L9 4"
              stroke={resolvedColor}
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <Path
              d="M20 20V13C20 10.7909 18.2091 9 16 9H4"
              stroke={resolvedColor}
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        )}

        {direction === 'RIGHT' && (
          <>
            <Path
              d="M15 14L20 9L15 4"
              stroke={resolvedColor}
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <Path
              d="M4 20V13C4 10.7909 5.79086 9 8 9H20"
              stroke={resolvedColor}
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        )}

        {direction === 'STRAIGHT' && (
          <>
            <Line
              x1="12"
              y1="19"
              x2="12"
              y2="5"
              stroke={resolvedColor}
              strokeWidth={2.5}
              strokeLinecap="round"
            />
            <Polyline
              points="5 12 12 5 19 12"
              stroke={resolvedColor}
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        )}

        {direction === 'ARRIVED' && (
          <>
            <Path
              d="M22 11.08V12a10 10 0 1 1-5.93-9.14"
              stroke={resolvedColor}
              strokeWidth={2.4}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <Polyline
              points="22 4 12 14.01 9 11.01"
              stroke={resolvedColor}
              strokeWidth={2.4}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        )}

        {direction === 'INFO' && (
          <>
            <Circle
              cx="12"
              cy="12"
              r="9.5"
              stroke={resolvedColor}
              strokeWidth={2.2}
            />
            <Line
              x1="12"
              y1="16"
              x2="12"
              y2="12"
              stroke={resolvedColor}
              strokeWidth={2.4}
              strokeLinecap="round"
            />
            <Circle cx="12" cy="8" r="1.2" fill={resolvedColor} />
          </>
        )}

        {direction === 'READY' && (
          <>
            <Circle
              cx="12"
              cy="12"
              r="9"
              stroke={resolvedColor}
              strokeWidth={2.2}
            />
            <Path
              d="M12 8V12L14.5 14.5"
              stroke={resolvedColor}
              strokeWidth={2.2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        )}
      </Svg>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#2C2C2E',
    backgroundColor: '#161616',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
