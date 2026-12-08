import React, { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  BellRinging,
  CalendarBlank,
  ChartBar,
  CheckSquare,
  FileText,
  FolderOpen,
  GearSix,
  Megaphone,
  Moon,
  Package,
  Receipt,
  SignOut,
  Sun,
  Users,
} from 'phosphor-react-native';
import { ThemePreference, useAppTheme } from '../../src/theme/ThemeProvider';
import { radii, spacing, typography } from '../../src/theme/tokens';
import { useAuthStore } from '../../src/store/authStore';
import { PERMISSIONS } from '../../src/types/api';
import { secureStorage } from '../../src/storage/secureStorage';
import { GlassCard } from '../../src/components/ui/GlassCard';
import { PrimaryButton } from '../../src/components/ui/PrimaryButton';
import { StatusFeedbackBanner } from '../../src/components/ui/StatusFeedbackBanner';

interface ModuleTile {
  key: string;
  label: string;
  phaseNote: string;
  route?: string;
  visible: boolean;
  icon: React.ReactNode;
}

export default function MoreScreen() {
  const { theme, preference, setPreference } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user, hasPermission, isAdmin, logout } = useAuthStore();
  const [selectedNotice, setSelectedNotice] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  const adminUser = isAdmin();

  const modules = useMemo<ModuleTile[]>(() => {
    const items: ModuleTile[] = [
      {
        key: 'quotations',
        label: 'Quotations',
        phaseNote: 'Proposals & PDFs',
        route: '/quotations',
        visible:
          hasPermission(PERMISSIONS.QUOTATIONS_VIEW_ALL) ||
          hasPermission(PERMISSIONS.QUOTATIONS_VIEW_ASSIGNED),
        icon: <FileText size={22} color={theme.brand.primary} weight="duotone" />,
      },
      {
        key: 'invoices',
        label: 'Invoices',
        phaseNote: 'GST billing & payments',
        route: '/invoices',
        visible:
          hasPermission(PERMISSIONS.INVOICES_VIEW_ALL) ||
          hasPermission(PERMISSIONS.INVOICES_VIEW_ASSIGNED),
        icon: <Receipt size={22} color={theme.success} weight="duotone" />,
      },
      {
        key: 'meetings',
        label: 'Meetings',
        phaseNote: 'Calendar, notes & actions',
        route: '/meetings',
        visible:
          hasPermission(PERMISSIONS.MEETINGS_VIEW_ALL) ||
          hasPermission(PERMISSIONS.MEETINGS_VIEW_ASSIGNED),
        icon: <CalendarBlank size={22} color={theme.brand.accent} weight="duotone" />,
      },
      {
        key: 'tasks',
        label: 'Tasks',
        phaseNote: 'Assignments & deliverables',
        route: '/tasks',
        visible:
          hasPermission(PERMISSIONS.TASKS_VIEW_ALL) ||
          hasPermission(PERMISSIONS.TASKS_VIEW_ASSIGNED),
        icon: <CheckSquare size={22} color={theme.info} weight="duotone" />,
      },
      {
        key: 'reminders',
        label: 'Reminders',
        phaseNote: 'Follow-ups & alerts',
        route: '/reminders',
        visible:
          hasPermission(PERMISSIONS.REMINDERS_MANAGE_ALL) ||
          hasPermission(PERMISSIONS.REMINDERS_MANAGE_PERSONAL),
        icon: <BellRinging size={22} color={theme.warning} weight="duotone" />,
      },
      {
        key: 'influencers',
        label: 'Influencer Hub',
        phaseNote: 'Creators, deliverables & payouts',
        route: '/influencers',
        visible: true,
        icon: <Megaphone size={22} color={theme.brand.accent} weight="duotone" />,
      },
      {
        key: 'services',
        label: 'Services',
        phaseNote: 'Dynamic catalogue & packages',
        route: '/services',
        visible: hasPermission(PERMISSIONS.SERVICES_VIEW) || hasPermission(PERMISSIONS.SERVICES_MANAGE),
        icon: <Package size={22} color={theme.brand.primary} weight="duotone" />,
      },
      {
        key: 'documents',
        label: 'Documents',
        phaseNote: 'Google Drive document vault',
        route: '/documents',
        visible:
          hasPermission(PERMISSIONS.DOCUMENTS_VIEW_COMPANY) ||
          hasPermission(PERMISSIONS.DOCUMENTS_VIEW_PERMITTED),
        icon: <FolderOpen size={22} color={theme.brand.accent} weight="duotone" />,
      },
      {
        key: 'employees',
        label: 'Employees',
        phaseNote: 'Team directory & RBAC',
        route: '/employees',
        visible: adminUser || hasPermission(PERMISSIONS.EMPLOYEES_VIEW),
        icon: <Users size={22} color={theme.success} weight="duotone" />,
      },
      {
        key: 'reports',
        label: 'Reports',
        phaseNote: 'Sales, KPIs, PDF & Excel export',
        route: '/reports',
        visible:
          adminUser ||
          hasPermission(PERMISSIONS.REPORTS_VIEW_SALES) ||
          hasPermission(PERMISSIONS.REPORTS_VIEW_PERFORMANCE),
        icon: <ChartBar size={22} color={theme.info} weight="duotone" />,
      },
      {
        key: 'notifications',
        label: 'Notifications',
        phaseNote: 'Alerts, prefs & broadcasts',
        route: '/notifications',
        visible: true,
        icon: <BellRinging size={22} color={theme.brand.primary} weight="duotone" />,
      },
      {
        key: 'settings',
        label: 'Settings',
        phaseNote: 'Theme, branding & audit logs',
        route: '/settings',
        visible: true,
        icon: <GearSix size={22} color={theme.textSecondary} weight="duotone" />,
      },
    ];

    return items.filter((i) => i.visible);
  }, [hasPermission, adminUser, theme]);

  const changeTheme = async (pref: ThemePreference) => {
    setPreference(pref);
    await secureStorage.saveThemePreference(pref);
  };

  const confirmLogout = () => {
    Alert.alert('Sign Out', 'Choose how you want to sign out of AstroX Business Suite.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'This Device',
        onPress: async () => {
          setLoggingOut(true);
          await logout(false);
          router.replace('/(auth)/login');
        },
      },
      {
        text: 'All Devices',
        style: 'destructive',
        onPress: async () => {
          setLoggingOut(true);
          await logout(true);
          router.replace('/(auth)/login');
        },
      },
    ]);
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.background }}
      contentContainerStyle={[
        styles.content,
        { paddingTop: Math.max(insets.top, spacing.md) + 8, paddingBottom: 110 },
      ]}
    >
      <Text style={[typography.h1, { color: theme.textPrimary, marginBottom: spacing.md }]}>
        Workspace & Modules
      </Text>

      <GlassCard style={{ marginBottom: spacing.md }}>
        <Text style={[typography.h3, { color: theme.textPrimary }]}>{user?.fullName}</Text>
        <Text style={[typography.caption, { color: theme.textSecondary, marginTop: 2 }]}>
          {user?.email}
        </Text>
        <Text style={[typography.micro, { color: theme.brand.accent, marginTop: 6 }]}>
          {user?.roles.join(', ')} • {user?.permissions.length ?? 0} active permissions
        </Text>
      </GlassCard>

      {selectedNotice ? (
        <View style={{ marginBottom: spacing.md }}>
          <StatusFeedbackBanner variant="warning" message={selectedNotice} />
        </View>
      ) : null}

      <View style={styles.grid}>
        {modules.map((mod) => (
          <Pressable
            key={mod.key}
            onPress={() => {
              if (mod.route) {
                router.push(mod.route as never);
                return;
              }
              setSelectedNotice(`${mod.label}: ${mod.phaseNote}. Backend & UI will activate in that phase.`);
            }}
            style={({ pressed }) => [
              styles.tile,
              {
                backgroundColor: pressed ? theme.surfaceMuted : theme.surface,
                borderColor: theme.border,
              },
            ]}
          >
            <View style={[styles.tileIcon, { backgroundColor: theme.surfaceMuted }]}>
              {mod.icon}
            </View>
            <Text style={[typography.h3, { color: theme.textPrimary, marginTop: spacing.sm }]}>
              {mod.label}
            </Text>
          </Pressable>
        ))}
      </View>

      <GlassCard style={{ marginTop: spacing.md, marginBottom: spacing.md }}>
        <View style={styles.themeHeader}>
          {theme.mode === 'dark' ? (
            <Moon size={18} color={theme.brand.primary} />
          ) : (
            <Sun size={18} color={theme.warning} />
          )}
          <Text style={[typography.h3, { color: theme.textPrimary }]}>Appearance</Text>
        </View>
        <View style={styles.themeRow}>
          {(['dark', 'light', 'system'] as ThemePreference[]).map((pref) => {
            const active = preference === pref;
            return (
              <Pressable
                key={pref}
                onPress={() => changeTheme(pref)}
                style={[
                  styles.themeChip,
                  {
                    backgroundColor: active ? theme.brand.primary : theme.surfaceMuted,
                    borderColor: active ? theme.brand.primary : theme.border,
                  },
                ]}
              >
                <Text
                  style={[
                    typography.caption,
                    { color: active ? theme.textOnBrand : theme.textSecondary },
                  ]}
                >
                  {pref.toUpperCase()}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </GlassCard>

      <PrimaryButton
        title="Sign Out"
        variant="outline"
        onPress={confirmLogout}
        loading={loggingOut}
        leftIcon={<SignOut size={18} color={theme.danger} weight="bold" />}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: spacing.lg,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  tile: {
    width: '47.5%',
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.lg,
  },
  tileIcon: {
    width: 42,
    height: 42,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  themeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  themeRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  themeChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
  },
});
