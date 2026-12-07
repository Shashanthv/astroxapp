import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ShieldCheck } from 'phosphor-react-native';
import { useAppTheme } from '../../../src/theme/ThemeProvider';
import { radii, spacing, typography } from '../../../src/theme/tokens';
import { employeesApi } from '../../../src/api/employeesApi';
import { ApiClientError } from '../../../src/api/client';
import { PermissionDto, PermissionOverrideDto } from '../../../src/types/employees';
import { GlassCard } from '../../../src/components/ui/GlassCard';
import { PrimaryButton } from '../../../src/components/ui/PrimaryButton';
import { SkeletonBox } from '../../../src/components/ui/SkeletonBox';
import { StatusFeedbackBanner } from '../../../src/components/ui/StatusFeedbackBanner';

type OverrideMode = 'inherit' | 'grant' | 'revoke';

export default function EmployeePermissionsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const employeeId = typeof id === 'string' ? id : '';
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [overridesMap, setOverridesMap] = useState<Record<string, OverrideMode>>({});
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ variant: 'success' | 'error'; msg: string } | null>(null);

  const { data: employee } = useQuery({
    queryKey: ['employees', 'detail', employeeId],
    queryFn: () => employeesApi.getById(employeeId),
    enabled: Boolean(employeeId),
  });

  const { data: catalog, isLoading: catalogLoading } = useQuery({
    queryKey: ['rbac', 'permissions'],
    queryFn: () => employeesApi.getPermissionsCatalog(),
  });

  const { data: userPerms, isLoading: userPermsLoading } = useQuery({
    queryKey: ['rbac', 'user', employee?.userId],
    queryFn: () => employeesApi.getUserPermissions(employee!.userId),
    enabled: Boolean(employee?.userId),
  });

  useEffect(() => {
    if (!userPerms) return;
    const next: Record<string, OverrideMode> = {};
    for (const ov of userPerms.userOverrides) {
      next[ov.permissionCode] = ov.isGranted ? 'grant' : 'revoke';
    }
    setOverridesMap(next);
  }, [userPerms]);

  const grouped = useMemo(() => {
    const map = new Map<string, PermissionDto[]>();
    for (const perm of catalog ?? []) {
      const list = map.get(perm.module) ?? [];
      list.push(perm);
      map.set(perm.module, list);
    }
    return Array.from(map.entries());
  }, [catalog]);

  const roleDefaultSet = useMemo(
    () => new Set(userPerms?.rolePermissions ?? []),
    [userPerms]
  );

  const handleSave = async () => {
    if (!employee?.userId) return;
    setSaving(true);
    setFeedback(null);

    const payload: PermissionOverrideDto[] = Object.entries(overridesMap)
      .filter(([, mode]) => mode !== 'inherit')
      .map(([permissionCode, mode]) => ({
        permissionCode,
        isGranted: mode === 'grant',
      }));

    try {
      await employeesApi.updateUserPermissions(employee.userId, payload);
      await queryClient.invalidateQueries({ queryKey: ['rbac', 'user', employee.userId] });
      await queryClient.invalidateQueries({ queryKey: ['employees', 'detail', employeeId] });
      setFeedback({
        variant: 'success',
        msg: 'Permissions updated and Redis authorization cache invalidated.',
      });
    } catch (err) {
      setFeedback({
        variant: 'error',
        msg: err instanceof ApiClientError ? err.message : 'Unable to save permissions.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: Math.max(insets.top, spacing.md) + 8,
            paddingBottom: Math.max(insets.bottom, spacing.xl) + 90,
          },
        ]}
      >
        <View style={styles.topBar}>
          <Pressable
            onPress={() => router.back()}
            style={[styles.iconBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <ArrowLeft size={20} color={theme.textPrimary} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={[typography.h1, { color: theme.textPrimary }]}>RBAC Permissions</Text>
            <Text style={[typography.caption, { color: theme.textMuted }]}>
              {employee?.fullName ?? 'Employee'} • Role: {userPerms?.roles.join(', ') ?? '...'}
            </Text>
          </View>
          <ShieldCheck size={24} color={theme.brand.primary} weight="duotone" />
        </View>

        {feedback ? (
          <View style={{ marginBottom: spacing.md }}>
            <StatusFeedbackBanner variant={feedback.variant} message={feedback.msg} />
          </View>
        ) : null}

        {catalogLoading || userPermsLoading ? (
          <View style={{ gap: spacing.md }}>
            <SkeletonBox height={140} />
            <SkeletonBox height={140} />
          </View>
        ) : (
          grouped.map(([moduleName, perms]) => (
            <GlassCard key={moduleName} style={{ marginBottom: spacing.md }}>
              <Text style={[typography.h3, { color: theme.brand.accent, marginBottom: spacing.sm }]}>
                {moduleName}
              </Text>
              <View style={{ gap: spacing.md }}>
                {perms.map((perm) => {
                  const mode = overridesMap[perm.code] ?? 'inherit';
                  const inheritedAllow = roleDefaultSet.has(perm.code);

                  return (
                    <View key={perm.id} style={[styles.permRow, { borderColor: theme.borderSubtle }]}>
                      <Text style={[typography.bodyMedium, { color: theme.textPrimary }]}>
                        {perm.name}
                      </Text>
                      <Text style={[typography.caption, { color: theme.textMuted, marginTop: 2 }]}>
                        {perm.description}
                      </Text>

                      <View style={styles.modeRow}>
                        {(
                          [
                            ['inherit', `Role (${inheritedAllow ? 'Allow' : 'Deny'})`],
                            ['grant', 'Grant'],
                            ['revoke', 'Revoke'],
                          ] as [OverrideMode, string][]
                        ).map(([optKey, optLabel]) => {
                          const active = mode === optKey;
                          const activeBg =
                            optKey === 'grant'
                              ? theme.success
                              : optKey === 'revoke'
                              ? theme.danger
                              : theme.brand.primary;

                          return (
                            <Pressable
                              key={optKey}
                              onPress={() =>
                                setOverridesMap((prev) => ({ ...prev, [perm.code]: optKey }))
                              }
                              style={[
                                styles.modeChip,
                                {
                                  backgroundColor: active ? activeBg : theme.surfaceMuted,
                                  borderColor: active ? activeBg : theme.border,
                                },
                              ]}
                            >
                              <Text
                                style={[
                                  typography.micro,
                                  { color: active ? '#FFFFFF' : theme.textSecondary },
                                ]}
                              >
                                {optLabel}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  );
                })}
              </View>
            </GlassCard>
          ))
        )}
      </ScrollView>

      <View
        style={[
          styles.footer,
          {
            backgroundColor: theme.surface,
            borderTopColor: theme.border,
            paddingBottom: Math.max(insets.bottom, spacing.md),
          },
        ]}
      >
        <PrimaryButton title="Save Permission Overrides" onPress={handleSave} loading={saving} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: spacing.lg },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: radii.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  permRow: {
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
  },
  modeRow: {
    flexDirection: 'row',
    gap: spacing.xs + 2,
    marginTop: spacing.sm,
  },
  modeChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 6,
    borderRadius: radii.sm,
    borderWidth: 1,
  },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopWidth: 1,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
});
