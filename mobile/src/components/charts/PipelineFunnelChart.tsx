import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../../theme/ThemeProvider';
import { radii, spacing, typography } from '../../theme/tokens';
import { SalesPipelineStageDto } from '../../types/api';

interface PipelineFunnelChartProps {
  stages: SalesPipelineStageDto[];
}

export function PipelineFunnelChart({ stages }: PipelineFunnelChartProps) {
  const { theme } = useAppTheme();
  const maxCount = Math.max(1, ...stages.map((s) => s.count));

  const formatStage = (raw: string) => raw.replace(/([A-Z])/g, ' $1').trim();

  return (
    <View style={styles.container}>
      {stages.map((stage) => {
        const widthPct = Math.max(stage.count > 0 ? 10 : 2, Math.round((stage.count / maxCount) * 100));
        const isWon = stage.stage === 'Won';
        const isLost = stage.stage === 'Lost';
        const fill = isWon
          ? theme.success
          : isLost
          ? theme.danger
          : theme.brand.primary;

        return (
          <View key={stage.stage} style={styles.row}>
            <View style={styles.labelRow}>
              <Text style={[typography.caption, { color: theme.textSecondary }]}>
                {formatStage(stage.stage)}
              </Text>
              <Text style={[typography.caption, { color: theme.textPrimary }]}>
                {stage.count} • ₹{Math.round(stage.estimatedValue).toLocaleString('en-IN')}
              </Text>
            </View>
            <View style={[styles.track, { backgroundColor: theme.surfaceMuted }]}>
              <View style={[styles.fill, { width: `${widthPct}%`, backgroundColor: fill }]} />
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.sm + 2,
  },
  row: {
    gap: 5,
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  track: {
    height: 8,
    borderRadius: radii.full,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: radii.full,
  },
});
