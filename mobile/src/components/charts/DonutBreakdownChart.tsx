import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useAppTheme } from '../../theme/ThemeProvider';
import { radii, spacing, typography } from '../../theme/tokens';

export interface DonutSlice {
  label: string;
  value: number;
  color: string;
}

interface DonutBreakdownChartProps {
  slices: DonutSlice[];
  centerLabel: string;
  isCurrency?: boolean;
}

export function DonutBreakdownChart({
  slices,
  centerLabel,
  isCurrency = false,
}: DonutBreakdownChartProps) {
  const { theme } = useAppTheme();
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  const total = slices.reduce((acc, s) => acc + s.value, 0);
  const size = 128;
  const strokeWidth = 16;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  let cumulativePercent = 0;

  const activeSlice = activeIdx !== null ? slices[activeIdx] : null;
  const centerValue = activeSlice ? activeSlice.value : total;
  const formattedCenter = isCurrency
    ? `₹${Math.round(centerValue).toLocaleString('en-IN')}`
    : Math.round(centerValue).toLocaleString('en-IN');

  return (
    <View style={styles.wrapper}>
      <View style={styles.ringBox}>
        <Svg width={size} height={size}>
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={theme.surfaceMuted}
            strokeWidth={strokeWidth}
            fill="none"
          />
          {total > 0
            ? slices.map((slice, idx) => {
                if (slice.value <= 0) return null;
                const percent = slice.value / total;
                const dash = percent * circumference;
                const offset = circumference * (1 - cumulativePercent);
                cumulativePercent += percent;

                return (
                  <Circle
                    key={slice.label}
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    stroke={slice.color}
                    strokeWidth={activeIdx === idx ? strokeWidth + 3 : strokeWidth}
                    strokeDasharray={`${dash} ${circumference - dash}`}
                    strokeDashoffset={offset}
                    strokeLinecap="butt"
                    rotation="-90"
                    origin={`${size / 2}, ${size / 2}`}
                    fill="none"
                  />
                );
              })
            : null}
        </Svg>
        <View style={styles.ringCenter} pointerEvents="none">
          <Text style={[typography.micro, { color: theme.textMuted }]}>
            {activeSlice ? activeSlice.label : centerLabel}
          </Text>
          <Text style={[typography.h3, { color: theme.textPrimary }]} numberOfLines={1}>
            {formattedCenter}
          </Text>
        </View>
      </View>

      <View style={styles.legend}>
        {slices.map((slice, idx) => {
          const pct = total > 0 ? Math.round((slice.value / total) * 100) : 0;
          const isSelected = activeIdx === idx;
          return (
            <Pressable
              key={slice.label}
              onPress={() => setActiveIdx(isSelected ? null : idx)}
              style={[
                styles.legendRow,
                isSelected && { backgroundColor: theme.surfaceMuted, borderRadius: radii.sm },
              ]}
            >
              <View style={[styles.dot, { backgroundColor: slice.color }]} />
              <Text style={[typography.caption, { color: theme.textSecondary, flex: 1 }]} numberOfLines={1}>
                {slice.label}
              </Text>
              <Text style={[typography.caption, { color: theme.textPrimary }]}>{pct}%</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
  },
  ringBox: {
    width: 128,
    height: 128,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringCenter: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  legend: {
    flex: 1,
    gap: 6,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
    paddingHorizontal: 6,
  },
  dot: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
});
