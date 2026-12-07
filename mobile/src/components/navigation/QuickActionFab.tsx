import React, { useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOut,
  useAnimatedStyle,
  withSpring,
} from 'react-native-reanimated';
import {
  BellRinging,
  Briefcase,
  CalendarPlus,
  CheckSquare,
  FileText,
  FunnelSimple,
  Plus,
  Receipt,
  X,
} from 'phosphor-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useAppTheme } from '../../theme/ThemeProvider';
import { radii, spacing, typography } from '../../theme/tokens';
import { useAuthStore } from '../../store/authStore';
import { PERMISSIONS } from '../../types/api';

export interface QuickActionItem {
  id: string;
  label: string;
  subtitle: string;
  permission: string;
  targetRoute: string;
  icon: React.ReactNode;
}

export function QuickActionFab({
  onSelectAction,
}: {
  onSelectAction: (item: QuickActionItem) => void;
}) {
  const { theme, reducedMotion } = useAppTheme();
  const insets = useSafeAreaInsets();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const [open, setOpen] = useState(false);

  const actions = useMemo<QuickActionItem[]>(() => {
    const candidates: QuickActionItem[] = [
      {
        id: 'create-lead',
        label: 'Create Lead',
        subtitle: 'Add a new prospect to sales pipeline',
        permission: PERMISSIONS.LEADS_CREATE,
        targetRoute: '/(tabs)/leads',
        icon: <FunnelSimple size={20} color={theme.brand.primary} weight="duotone" />,
      },
      {
        id: 'add-client',
        label: 'Add Client',
        subtitle: 'Register a new CRM client profile',
        permission: PERMISSIONS.CLIENTS_CREATE,
        targetRoute: '/(tabs)/clients',
        icon: <Briefcase size={20} color={theme.brand.accent} weight="duotone" />,
      },
      {
        id: 'create-quotation',
        label: 'Create Quotation',
        subtitle: 'Generate proposal from service catalogue',
        permission: PERMISSIONS.QUOTATIONS_CREATE,
        targetRoute: '/(tabs)/more',
        icon: <FileText size={20} color={theme.info} weight="duotone" />,
      },
      {
        id: 'create-invoice',
        label: 'Create Invoice',
        subtitle: 'Draft GST-ready invoice',
        permission: PERMISSIONS.INVOICES_CREATE,
        targetRoute: '/(tabs)/more',
        icon: <Receipt size={20} color={theme.success} weight="duotone" />,
      },
      {
        id: 'schedule-meeting',
        label: 'Schedule Meeting',
        subtitle: 'Book client or internal sync',
        permission: PERMISSIONS.MEETINGS_SCHEDULE,
        targetRoute: '/(tabs)/activities',
        icon: <CalendarPlus size={20} color={theme.warning} weight="duotone" />,
      },
      {
        id: 'create-reminder',
        label: 'Create Reminder',
        subtitle: 'Set follow-up notification',
        permission: PERMISSIONS.REMINDERS_MANAGE_PERSONAL,
        targetRoute: '/(tabs)/activities',
        icon: <BellRinging size={20} color={theme.brand.accent} weight="duotone" />,
      },
      {
        id: 'create-task',
        label: 'Create Task',
        subtitle: 'Assign deliverable with deadline',
        permission: PERMISSIONS.TASKS_ASSIGN,
        targetRoute: '/(tabs)/activities',
        icon: <CheckSquare size={20} color={theme.brand.primary} weight="duotone" />,
      },
    ];

    return candidates.filter(
      (item) =>
        hasPermission(item.permission) ||
        (item.id === 'create-reminder' && hasPermission(PERMISSIONS.REMINDERS_MANAGE_ALL))
    );
  }, [hasPermission, theme]);

  const fabAnimStyle = useAnimatedStyle(() => ({
    transform: [
      {
        rotate: reducedMotion ? '0deg' : withSpring(open ? '45deg' : '0deg', { damping: 14 }),
      },
      {
        scale: reducedMotion ? 1 : withSpring(open ? 0.94 : 1, { damping: 14 }),
      },
    ],
  }));

  if (actions.length === 0) return null;

  return (
    <>
      <Animated.View
        style={[
          styles.fabAnchor,
          { bottom: Math.max(insets.bottom, spacing.sm) + 74 },
          fabAnimStyle,
        ]}
      >
        <Pressable
          accessibilityLabel="Quick actions"
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
            setOpen(true);
          }}
          style={styles.fabTouch}
        >
          <LinearGradient
            colors={[theme.brand.primary, theme.brand.accent]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.fabGradient}
          >
            <Plus size={26} color="#FFFFFF" weight="bold" />
          </LinearGradient>
        </Pressable>
      </Animated.View>

      <Modal visible={open} transparent animationType="none" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <Animated.View
            entering={reducedMotion ? undefined : FadeIn.duration(180)}
            exiting={reducedMotion ? undefined : FadeOut.duration(150)}
            style={StyleSheet.absoluteFill}
          />
        </Pressable>

        <View
          pointerEvents="box-none"
          style={[styles.sheetContainer, { paddingBottom: Math.max(insets.bottom, spacing.lg) + 12 }]}
        >
          <Animated.View
            entering={reducedMotion ? undefined : FadeInDown.duration(220)}
            style={[
              styles.sheet,
              { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
            ]}
          >
            <View style={styles.sheetHeader}>
              <View>
                <Text style={[typography.h2, { color: theme.textPrimary }]}>Quick Create</Text>
                <Text style={[typography.caption, { color: theme.textMuted }]}>
                  Actions available for your role
                </Text>
              </View>
              <Pressable
                onPress={() => setOpen(false)}
                style={[styles.closeBtn, { backgroundColor: theme.surfaceMuted }]}
              >
                <X size={18} color={theme.textPrimary} />
              </Pressable>
            </View>

            <View style={styles.actionList}>
              {actions.map((action) => (
                <Pressable
                  key={action.id}
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => undefined);
                    setOpen(false);
                    onSelectAction(action);
                  }}
                  style={({ pressed }) => [
                    styles.actionRow,
                    {
                      backgroundColor: pressed ? theme.surfaceMuted : theme.surface,
                      borderColor: theme.borderSubtle,
                    },
                  ]}
                >
                  <View style={[styles.actionIcon, { backgroundColor: theme.surfaceMuted }]}>
                    {action.icon}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[typography.h3, { color: theme.textPrimary }]}>
                      {action.label}
                    </Text>
                    <Text style={[typography.caption, { color: theme.textMuted }]}>
                      {action.subtitle}
                    </Text>
                  </View>
                </Pressable>
              ))}
            </View>
          </Animated.View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  fabAnchor: {
    position: 'absolute',
    right: spacing.lg,
    zIndex: 40,
  },
  fabTouch: {
    borderRadius: radii.full,
    elevation: 8,
    shadowColor: '#6C47FF',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
  },
  fabGradient: {
    width: 56,
    height: 56,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(6, 8, 18, 0.72)',
  },
  sheetContainer: {
    flex: 1,
    justifyContent: 'flex-end',
    paddingHorizontal: spacing.lg,
  },
  sheet: {
    borderRadius: radii.xl,
    borderWidth: 1,
    padding: spacing.lg,
    maxHeight: '80%',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionList: {
    gap: spacing.sm,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
  },
  actionIcon: {
    width: 40,
    height: 40,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
