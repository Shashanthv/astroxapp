import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../../theme/ThemeProvider';
import { radii, spacing, typography } from '../../theme/tokens';
import { MonthlyRevenuePointDto } from '../../types/api';

interface RevenueBarChartProps {
  data: MonthlyRevenuePointDto[];
}

export function RevenueBarChart({ data }: RevenueBarChartProps) {
  const { theme } = useAppTheme();
  const [selectedIdx, setSelectedIdx] = useState<number>(Math.max(0, data.length - 1));

  const maxValue = Math.max(
    1,
    ...data.map((d) => Math.max(d.invoicedAmount, d.collectedAmount))
  );

  const selected = data[selectedIdx];

  return (
    <View>
      {selected ? (
        <View
          style={[
            styles.selectedRow,
            { backgroundColor: theme.surfaceMuted, borderColor: theme.borderSubtle },
          ]}
        >
          <View>
            <Text style={[typography.micro, { color: theme.textMuted }]}>
              {selected.monthLabel.toUpperCase()} INVOICED
            </Text>
            <Text style={[typography.h3, { color: theme.brand.primary }]}>
              ₹{Math.round(selected.invoicedAmount).toLocaleString('en-IN')}
            </Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={[typography.micro, { color: theme.textMuted }]}>COLLECTED</Text>
            <Text style={[typography.h3, { color: theme.success }]}>
              ₹{Math.round(selected.collectedAmount).toLocaleString('en-IN')}
            </Text>
          </View>
        </View>
      ) : null}

      <View style={styles.barsContainer}>
        {data.map((item, idx) => {
          const isSelected = idx === selectedIdx;
          const invoicedHeight = Math.max(4, Math.round((item.invoicedAmount / maxValue) * 110));
          const collectedHeight = Math.max(4, Math.round((item.collectedAmount / maxValue) * 110));

          return (
            <Pressable
              key={item.monthLabel}
              onPress={() => setSelectedIdx(idx)}
              style={[
                styles.barColumn,
                isSelected && {
                  backgroundColor: theme.surfaceMuted,
                  borderRadius: radii.sm,
                },
              ]}
            >
              <View style={styles.pairBars}>
                <View
                  style={[
                    styles.bar,
                    {
                      height: invoicedHeight,
                      backgroundColor: theme.brand.primary,
                      opacity: isSelected ? 1 : 0.65,
                    },
                  ]}
                />
                <View
                  style={[
                    styles.bar,
                    {
                      height: collectedHeight,
                      backgroundColor: theme.brand.accent,
                      opacity: isSelected ? 1 : 0.65,
                    },
                  ]}
                />
              </View>
              <Text
                style={[
                  typography.micro,
                  {
                    color: isSelected ? theme.textPrimary : theme.textMuted,
                    marginTop: 6,
                  },
                ]}
              >
                {item.monthLabel.split(' ')[0]}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.legendRow}>
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: theme.brand.primary }]} />
          <Text style={[typography.caption, { color: theme.textSecondary }]}>Invoiced</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: theme.brand.accent }]} />
          <Text style={[typography.caption, { color: theme.textSecondary }]}>Collected</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  selectedRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    marginBottom: spacing.md,
  },
  barsContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 144,
    paddingTop: spacing.sm,
  },
  barColumn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingVertical: spacing.xs,
  },
  pairBars: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 4,
    height: 112,
  },
  bar: {
    width: 10,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
  },
  legendRow: {
    flexDirection: 'row',
    gap: spacing.lg,
    marginTop: spacing.md,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
});
