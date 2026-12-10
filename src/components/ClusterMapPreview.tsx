import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  GestureResponderEvent,
  LayoutChangeEvent,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, {
  Circle,
  Defs,
  G,
  Line,
  LinearGradient,
  Path,
  Polygon,
  Polyline,
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';
import { MAP_BOUNDS } from '../constants/ble';
import { THEME } from '../constants/theme';
import { clampMapPoint } from '../services/mapUtils';
import { MapPoint } from '../types/cluster';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

interface ClusterMapPreviewProps {
  points: MapPoint[];
  height?: number;
  interactive?: boolean;
  onAddPoint?: (point: MapPoint) => void;
  variant?: 'hero' | 'builder';
}

const SPAN_X = MAP_BOUNDS.X_MAX - MAP_BOUNDS.X_MIN;
const SPAN_Y = MAP_BOUNDS.Y_MAX - MAP_BOUNDS.Y_MIN;

export const ClusterMapPreview: React.FC<ClusterMapPreviewProps> = ({
  points,
  height = 168,
  interactive = false,
  onAddPoint,
  variant = 'builder',
}) => {
  const [boxWidth, setBoxWidth] = useState(0);
  const pulseAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (variant !== 'hero' || points.length === 0) {
      pulseAnim.setValue(0);
      return;
    }

    const loop = Animated.loop(
      Animated.timing(pulseAnim, {
        toValue: 1,
        duration: 1500,
        easing: Easing.out(Easing.quad),
        useNativeDriver: false,
      })
    );
    loop.start();
    return () => loop.stop();
  }, [variant, points.length, pulseAnim]);

  const pulseRadius = pulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [10, 22],
  });

  const pulseOpacity = pulseAnim.interpolate({
    inputRange: [0, 0.85, 1],
    outputRange: [0.55, 0.08, 0],
  });

  const handleLayout = (e: LayoutChangeEvent) => {
    setBoxWidth(e.nativeEvent.layout.width);
  };

  const handlePress = (e: GestureResponderEvent) => {
    if (!interactive || !onAddPoint || boxWidth <= 0) {
      return;
    }
    const { locationX, locationY } = e.nativeEvent;
    const rawX = MAP_BOUNDS.X_MIN + (locationX / boxWidth) * SPAN_X;
    const rawY = MAP_BOUNDS.Y_MIN + (locationY / height) * SPAN_Y;
    onAddPoint(clampMapPoint({ x: rawX, y: rawY }));
  };

  const polylineStr = points.map((p) => `${p.x},${p.y}`).join(' ');
  const startPoint = points[0];
  const endPoint = points.length > 1 ? points[points.length - 1] : null;

  return (
    <View style={styles.wrapper}>
      <Pressable
        style={[
          styles.canvasBox,
          variant === 'hero' && styles.canvasBoxHero,
          { height },
        ]}
        onLayout={handleLayout}
        onPress={handlePress}
        disabled={!interactive}
      >
        <Svg
          width="100%"
          height="100%"
          viewBox="20 48 222 196"
          preserveAspectRatio="none"
        >
          <Defs>
            <LinearGradient id="routeGrad" x1="0%" y1="100%" x2="100%" y2="0%">
              <Stop offset="0%" stopColor="#C8F526" />
              <Stop offset="48%" stopColor="#FF2D55" />
              <Stop offset="100%" stopColor="#00E676" />
            </LinearGradient>
          </Defs>

          <Rect x="20" y="48" width="222" height="196" fill="#141414" />

          {variant === 'hero' ? (
            <>
              <G
                stroke="#222224"
                strokeWidth={5}
                fill="none"
                strokeLinecap="round"
              >
                <Path d="M 10 85 L 250 112" />
                <Path d="M 10 155 L 250 138" />
                <Path d="M 10 215 L 250 202" />
                <Path d="M 65 40 L 82 250" />
                <Path d="M 145 40 L 132 250" />
                <Path d="M 205 40 L 218 250" />
              </G>
              <G stroke="#1A1A1C" strokeWidth={2} fill="none">
                <Path d="M 35 45 L 185 245" />
                <Path d="M 18 122 L 245 78" />
              </G>
              <SvgText x="34" y="76" fill="#4A4A4E" fontSize="8">
                MG Road
              </SvgText>
              <SvgText x="152" y="128" fill="#4A4A4E" fontSize="8">
                St Joseph Ave
              </SvgText>
              <SvgText x="148" y="218" fill="#4A4A4E" fontSize="8">
                Infant Jesus Rd
              </SvgText>
            </>
          ) : (
            <>
              <Rect
                x={MAP_BOUNDS.X_MIN}
                y={MAP_BOUNDS.Y_MIN}
                width={SPAN_X}
                height={SPAN_Y}
                fill="#101010"
                stroke="rgba(200,245,38,0.28)"
                strokeWidth={1}
                strokeDasharray="4 4"
              />
              <G stroke="rgba(255,255,255,0.06)" strokeWidth={1}>
                <Line x1="24" y1="100" x2="238" y2="100" />
                <Line x1="24" y1="146" x2="238" y2="146" />
                <Line x1="24" y1="192" x2="238" y2="192" />
                <Line x1="78" y1="52" x2="78" y2="240" />
                <Line x1="131" y1="52" x2="131" y2="240" />
                <Line x1="184" y1="52" x2="184" y2="240" />
              </G>
            </>
          )}

          {points.length >= 2 && (
            <>
              {variant === 'hero' && (
                <Polyline
                  points={polylineStr}
                  fill="none"
                  stroke="rgba(200, 245, 38, 0.16)"
                  strokeWidth={12}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
              <Polyline
                points={polylineStr}
                fill="none"
                stroke={
                  variant === 'hero' ? 'url(#routeGrad)' : THEME.colors.accent
                }
                strokeWidth={variant === 'hero' ? 6 : 3.5}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </>
          )}

          {variant === 'builder' &&
            points.slice(1, -1).map((pt, idx) => (
              <Circle
                key={`${pt.x}-${pt.y}-${idx}`}
                cx={pt.x}
                cy={pt.y}
                r={4}
                fill="#FFFFFF"
                stroke="#0E0E0E"
                strokeWidth={1.2}
              />
            ))}

          {startPoint && variant === 'hero' && (
            <G transform={`translate(${startPoint.x}, ${startPoint.y})`}>
              <AnimatedCircle
                r={pulseRadius}
                fill={THEME.colors.accent}
                opacity={pulseOpacity}
              />
              <Circle r={13} fill="rgba(200,245,38,0.22)" />
              <Circle r={9.5} fill={THEME.colors.accent} />
              <Polygon points="0,-5 4.4,4.4 0,2 -4.4,4.4" fill="#0E0E0E" />
            </G>
          )}

          {startPoint && variant === 'builder' && (
            <Circle
              cx={startPoint.x}
              cy={startPoint.y}
              r={5}
              fill={THEME.colors.accent}
              stroke="#0E0E0E"
              strokeWidth={1.5}
            />
          )}

          {endPoint && (
            <Circle
              cx={endPoint.x}
              cy={endPoint.y}
              r={variant === 'hero' ? 5.5 : 5}
              fill={variant === 'hero' ? THEME.colors.healthyEmerald : '#FF2D55'}
              stroke="#0E0E0E"
              strokeWidth={1.5}
            />
          )}
        </Svg>

        {variant === 'hero' && (
          <View style={styles.coordTag} pointerEvents="none">
            <Text style={styles.coordTagText}>
              TFT {MAP_BOUNDS.X_MIN}..{MAP_BOUNDS.X_MAX} × {MAP_BOUNDS.Y_MIN}..
              {MAP_BOUNDS.Y_MAX}
            </Text>
          </View>
        )}

        {points.length === 0 && (
          <View style={styles.emptyOverlay} pointerEvents="none">
            <Text style={styles.emptyHint}>
              {interactive
                ? 'Tap canvas to plot route points (max 24)'
                : 'Awaiting route polyline'}
            </Text>
          </View>
        )}
      </Pressable>
    </View>
  );
};


const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
  },
  canvasBox: {
    width: '100%',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    overflow: 'hidden',
    backgroundColor: '#141414',
  },
  canvasBoxHero: {
    borderRadius: 0,
    borderWidth: 0,
  },
  coordTag: {
    position: 'absolute',
    top: 8,
    right: 10,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  coordTagText: {
    color: THEME.colors.textMuted,
    fontSize: 9,
    fontWeight: '600',
  },
  emptyOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyHint: {
    color: THEME.colors.textMuted,
    fontSize: 11.5,
    fontWeight: '600',
  },
});
