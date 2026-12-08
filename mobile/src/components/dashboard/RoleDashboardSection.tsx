import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
  Briefcase,
  CalendarBlank,
  CheckSquare,
  Code,
  FilmStrip,
  FolderOpen,
  MapPin,
  Megaphone,
  PaintBrush,
  PhoneCall,
  ShareNetwork,
  Sparkle,
} from 'phosphor-react-native';
import { useAppTheme } from '../../theme/ThemeProvider';
import { radii, spacing, typography } from '../../theme/tokens';
import { AuthUserDto, DashboardSummaryDto } from '../../types/api';
import { operationsApi } from '../../api/operationsApi';
import { crmApi } from '../../api/crmApi';
import { influencersApi } from '../../api/influencersApi';
import { GlassCard } from '../ui/GlassCard';

export type EmployeeWorkspaceRole =
  | 'executive'
  | 'field_work'
  | 'web_developer'
  | 'telecalling'
  | 'social_media'
  | 'graphic_designer'
  | 'video_editor'
  | 'influencer_manager';

interface RolePresetMeta {
  id: EmployeeWorkspaceRole;
  label: string;
  subtitle: string;
}

export const ROLE_PRESETS: RolePresetMeta[] = [
  { id: 'executive', label: 'Executive', subtitle: 'Full business & revenue suite' },
  { id: 'field_work', label: 'Field Work', subtitle: 'Site visits, client check-ins & field tasks' },
  { id: 'web_developer', label: 'Web Dev', subtitle: 'Sprint tasks, builds & client sites' },
  { id: 'telecalling', label: 'Telecalling', subtitle: 'Lead calls, follow-ups & callbacks' },
  { id: 'social_media', label: 'Social Media', subtitle: 'Content calendar, posts & creator briefs' },
  { id: 'graphic_designer', label: 'Graphic Design', subtitle: 'Design briefs, creatives & Drive assets' },
  { id: 'video_editor', label: 'Video Editor', subtitle: 'Reels, video edits & render deadlines' },
  { id: 'influencer_manager', label: 'Influencer', subtitle: 'Creator roster, deliverables & payouts' },
];

export function detectWorkspaceRole(user: AuthUserDto | null): EmployeeWorkspaceRole {
  if (!user) return 'executive';
  const hay = `${user.designation ?? ''} ${user.department ?? ''} ${user.roles.join(' ')}`.toLowerCase();

  if (hay.includes('field') || hay.includes('site') || hay.includes('visit')) return 'field_work';
  if (hay.includes('web') || hay.includes('develop') || hay.includes('engineer') || hay.includes('tech')) return 'web_developer';
  if (hay.includes('tele') || hay.includes('call') || hay.includes('sales')) return 'telecalling';
  if (hay.includes('social') || hay.includes('smm') || hay.includes('content')) return 'social_media';
  if (hay.includes('graphic') || hay.includes('design') || hay.includes('ui')) return 'graphic_designer';
  if (hay.includes('video') || hay.includes('editor') || hay.includes('motion') || hay.includes('reel')) return 'video_editor';
  if (hay.includes('influencer') || hay.includes('creator') || hay.includes('kol')) return 'influencer_manager';
  if (user.roles.some((r) => r.toLowerCase() === 'admin' || r.toLowerCase() === 'manager')) return 'executive';
  return 'field_work';
}

interface RoleDashboardSectionProps {
  user: AuthUserDto | null;
  isAdmin: boolean;
  summary?: DashboardSummaryDto;
}

export function RoleDashboardSection({ user, isAdmin, summary }: RoleDashboardSectionProps) {
  const { theme } = useAppTheme();
  const router = useRouter();
  const detected = useMemo(() => detectWorkspaceRole(user), [user]);
  const [selectedRole, setSelectedRole] = useState<EmployeeWorkspaceRole | null>(null);
  const activeRole = selectedRole ?? detected;

  const { data: tasksData } = useQuery({
    queryKey: ['dashboard', 'role-tasks'],
    queryFn: () => operationsApi.listTasks({ pageSize: 12 }),
    enabled: Boolean(user),
  });

  const { data: influencersData } = useQuery({
    queryKey: ['dashboard', 'role-influencers'],
    queryFn: () => influencersApi.list(),
    enabled: Boolean(user),
  });

  const { data: leadsData } = useQuery({
    queryKey: ['dashboard', 'role-leads'],
    queryFn: () => crmApi.listLeads({ pageSize: 10 }),
    enabled: Boolean(user) && activeRole === 'telecalling',
  });

  const meta = ROLE_PRESETS.find((r) => r.id === activeRole) ?? ROLE_PRESETS[0];
  const openTasks = (tasksData?.items ?? []).filter((t) => t.status !== 'Completed');
  const activeInfluencers = influencersData ?? [];
  const pendingDeliverables = activeInfluencers.reduce((acc, i) => acc + i.pendingTasks, 0);

  const renderRoleIcon = () => {
    const color = theme.brand.primary;
    switch (activeRole) {
      case 'field_work':
        return <MapPin size={18} color={color} weight="bold" />;
      case 'web_developer':
        return <Code size={18} color={color} weight="bold" />;
      case 'telecalling':
        return <PhoneCall size={18} color={color} weight="bold" />;
      case 'social_media':
        return <ShareNetwork size={18} color={color} weight="bold" />;
      case 'graphic_designer':
        return <PaintBrush size={18} color={color} weight="bold" />;
      case 'video_editor':
        return <FilmStrip size={18} color={color} weight="bold" />;
      case 'influencer_manager':
        return <Megaphone size={18} color={color} weight="bold" />;
      default:
        return <Sparkle size={18} color={color} weight="bold" />;
    }
  };

  const quickActions = useMemo(() => {
    switch (activeRole) {
      case 'field_work':
        return [
          { label: 'Log Visit / Meeting', route: '/meetings/create', icon: CalendarBlank },
          { label: 'Add Field Lead', route: '/leads/create', icon: Briefcase },
          { label: 'My Tasks', route: '/tasks', icon: CheckSquare },
          { label: 'New Client', route: '/clients/create', icon: Briefcase },
        ];
      case 'web_developer':
        return [
          { label: 'New Dev Task', route: '/tasks/create', icon: Code },
          { label: 'All Tasks', route: '/tasks', icon: CheckSquare },
          { label: 'Client Assets', route: '/documents', icon: FolderOpen },
          { label: 'Sprint Meeting', route: '/meetings/create', icon: CalendarBlank },
        ];
      case 'telecalling':
        return [
          { label: 'New Lead', route: '/leads/create', icon: PhoneCall },
          { label: 'Set Callback', route: '/reminders', icon: CalendarBlank },
          { label: 'Book Meeting', route: '/meetings/create', icon: CalendarBlank },
          { label: 'My Tasks', route: '/tasks', icon: CheckSquare },
        ];
      case 'social_media':
        return [
          { label: 'Influencer Hub', route: '/influencers', icon: Megaphone },
          { label: 'Content Task', route: '/tasks/create', icon: CheckSquare },
          { label: 'Drive Assets', route: '/documents', icon: FolderOpen },
          { label: 'Set Reminder', route: '/reminders', icon: CalendarBlank },
        ];
      case 'graphic_designer':
        return [
          { label: 'Design Tasks', route: '/tasks', icon: PaintBrush },
          { label: 'Upload Creative', route: '/documents', icon: FolderOpen },
          { label: 'New Brief Task', route: '/tasks/create', icon: CheckSquare },
          { label: 'Catalogue', route: '/services', icon: Briefcase },
        ];
      case 'video_editor':
        return [
          { label: 'Edit Queue', route: '/tasks', icon: FilmStrip },
          { label: 'Influencer Reels', route: '/influencers', icon: Megaphone },
          { label: 'Upload Render', route: '/documents', icon: FolderOpen },
          { label: 'New Task', route: '/tasks/create', icon: CheckSquare },
        ];
      case 'influencer_manager':
        return [
          { label: 'Add Influencer', route: '/influencers/create', icon: Megaphone },
          { label: 'Creator Hub', route: '/influencers', icon: Megaphone },
          { label: 'Assign Task', route: '/tasks/create', icon: CheckSquare },
          { label: 'Payout Reminder', route: '/reminders', icon: CalendarBlank },
        ];
      default:
        return [
          { label: 'Influencer Hub', route: '/influencers', icon: Megaphone },
          { label: 'Tasks', route: '/tasks', icon: CheckSquare },
          { label: 'Reminders', route: '/reminders', icon: CalendarBlank },
          { label: 'Documents', route: '/documents', icon: FolderOpen },
        ];
    }
  }, [activeRole]);

  return (
    <View style={{ marginBottom: spacing.md }}>
      <GlassCard>
        <View style={styles.headerRow}>
          <View style={[styles.badgeIcon, { backgroundColor: theme.brand.primarySoft }]}>
            {renderRoleIcon()}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[typography.micro, { color: theme.brand.accent }]}>
              ROLE WORKSPACE • {(user?.designation || meta.label).toUpperCase()}
            </Text>
            <Text style={[typography.h3, { color: theme.textPrimary }]}>{meta.label} Hub</Text>
            <Text style={[typography.caption, { color: theme.textMuted }]}>{meta.subtitle}</Text>
          </View>
        </View>

        {isAdmin ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 6, marginTop: spacing.sm }}
          >
            {ROLE_PRESETS.map((r) => {
              const active = activeRole === r.id;
              return (
                <Pressable
                  key={r.id}
                  onPress={() => setSelectedRole(r.id)}
                  style={[
                    styles.rolePill,
                    {
                      backgroundColor: active ? theme.brand.primary : theme.surfaceMuted,
                      borderColor: active ? theme.brand.primary : theme.border,
                    },
                  ]}
                >
                  <Text style={[typography.micro, { color: active ? '#FFFFFF' : theme.textSecondary }]}>
                    {r.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        {/* Role-Specific Metrics */}
        <View style={styles.statGrid}>
          {activeRole === 'telecalling' ? (
            <>
              <View style={[styles.statBox, { backgroundColor: theme.surfaceMuted }]}>
                <Text style={[typography.h2, { color: theme.textPrimary }]}>
                  {summary?.kpis.newLeads ?? leadsData?.items.length ?? 0}
                </Text>
                <Text style={[typography.micro, { color: theme.textMuted }]}>New Leads</Text>
              </View>
              <View style={[styles.statBox, { backgroundColor: theme.surfaceMuted }]}>
                <Text style={[typography.h2, { color: theme.brand.accent }]}>
                  {summary?.kpis.qualifiedLeads ?? 0}
                </Text>
                <Text style={[typography.micro, { color: theme.textMuted }]}>Qualified</Text>
              </View>
              <View style={[styles.statBox, { backgroundColor: theme.surfaceMuted }]}>
                <Text style={[typography.h2, { color: theme.success }]}>
                  {summary?.kpis.convertedLeads ?? 0}
                </Text>
                <Text style={[typography.micro, { color: theme.textMuted }]}>Converted</Text>
              </View>
            </>
          ) : activeRole === 'influencer_manager' || activeRole === 'social_media' || activeRole === 'video_editor' ? (
            <>
              <View style={[styles.statBox, { backgroundColor: theme.surfaceMuted }]}>
                <Text style={[typography.h2, { color: theme.textPrimary }]}>{activeInfluencers.length}</Text>
                <Text style={[typography.micro, { color: theme.textMuted }]}>Influencers</Text>
              </View>
              <View style={[styles.statBox, { backgroundColor: theme.surfaceMuted }]}>
                <Text style={[typography.h2, { color: theme.brand.accent }]}>{pendingDeliverables}</Text>
                <Text style={[typography.micro, { color: theme.textMuted }]}>Deliverables</Text>
              </View>
              <View style={[styles.statBox, { backgroundColor: theme.surfaceMuted }]}>
                <Text style={[typography.h2, { color: theme.textPrimary }]}>{openTasks.length}</Text>
                <Text style={[typography.micro, { color: theme.textMuted }]}>Open Tasks</Text>
              </View>
            </>
          ) : (
            <>
              <View style={[styles.statBox, { backgroundColor: theme.surfaceMuted }]}>
                <Text style={[typography.h2, { color: theme.textPrimary }]}>{openTasks.length}</Text>
                <Text style={[typography.micro, { color: theme.textMuted }]}>Open Tasks</Text>
              </View>
              <View style={[styles.statBox, { backgroundColor: theme.surfaceMuted }]}>
                <Text style={[typography.h2, { color: theme.brand.accent }]}>
                  {summary?.upcomingMeetings.length ?? 0}
                </Text>
                <Text style={[typography.micro, { color: theme.textMuted }]}>Meetings</Text>
              </View>
              <View style={[styles.statBox, { backgroundColor: theme.surfaceMuted }]}>
                <Text style={[typography.h2, { color: theme.textPrimary }]}>
                  {summary?.kpis.activeClients ?? 0}
                </Text>
                <Text style={[typography.micro, { color: theme.textMuted }]}>Clients</Text>
              </View>
            </>
          )}
        </View>

        {/* Role Quick Actions */}
        <View style={styles.actionsWrap}>
          {quickActions.map((qa) => {
            const Icon = qa.icon;
            return (
              <Pressable
                key={qa.label}
                onPress={() => router.push(qa.route as never)}
                style={[styles.qaBtn, { backgroundColor: theme.surfaceMuted, borderColor: theme.borderSubtle }]}
              >
                <Icon size={15} color={theme.brand.primary} weight="bold" />
                <Text style={[typography.caption, { color: theme.textPrimary }]} numberOfLines={1}>
                  {qa.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Live Action Queue */}
        {activeRole === 'influencer_manager' && activeInfluencers.length > 0 ? (
          <View style={{ marginTop: spacing.md }}>
            <Text style={[typography.micro, { color: theme.textMuted, marginBottom: 4 }]}>
              ACTIVE CREATORS & DELIVERABLES
            </Text>
            {activeInfluencers.slice(0, 3).map((inf) => (
              <Pressable
                key={inf.id}
                onPress={() => router.push(`/influencers/${inf.id}` as never)}
                style={[styles.queueRow, { borderTopColor: theme.borderSubtle }]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[typography.bodyMedium, { color: theme.textPrimary }]}>
                    {inf.name} ({inf.handle})
                  </Text>
                  <Text style={[typography.caption, { color: theme.textMuted }]}>
                    {inf.platform} • {inf.pendingTasks} pending deliverables
                  </Text>
                </View>
                <Text style={[typography.caption, { color: theme.brand.primary }]}>Open</Text>
              </Pressable>
            ))}
          </View>
        ) : activeRole === 'telecalling' && (leadsData?.items.length ?? 0) > 0 ? (
          <View style={{ marginTop: spacing.md }}>
            <Text style={[typography.micro, { color: theme.textMuted, marginBottom: 4 }]}>
              CALL & FOLLOW-UP QUEUE
            </Text>
            {(leadsData?.items ?? []).slice(0, 3).map((lead) => (
              <Pressable
                key={lead.id}
                onPress={() => router.push(`/leads/${lead.id}`)}
                style={[styles.queueRow, { borderTopColor: theme.borderSubtle }]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[typography.bodyMedium, { color: theme.textPrimary }]}>{lead.businessName}</Text>
                  <Text style={[typography.caption, { color: theme.textMuted }]}>
                    {lead.contactPerson} • {lead.phoneNumber} • {lead.status}
                  </Text>
                </View>
                <Text style={[typography.caption, { color: theme.brand.primary }]}>Call</Text>
              </Pressable>
            ))}
          </View>
        ) : openTasks.length > 0 ? (
          <View style={{ marginTop: spacing.md }}>
            <Text style={[typography.micro, { color: theme.textMuted, marginBottom: 4 }]}>
              PRIORITY TASK QUEUE
            </Text>
            {openTasks.slice(0, 3).map((t) => (
              <Pressable
                key={t.id}
                onPress={() => router.push(`/tasks/${t.id}`)}
                style={[styles.queueRow, { borderTopColor: theme.borderSubtle }]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[typography.bodyMedium, { color: theme.textPrimary }]}>{t.title}</Text>
                  <Text style={[typography.caption, { color: theme.textMuted }]}>
                    {t.priority} • {t.status}
                    {t.dueDateUtc ? ` • Due ${t.dueDateUtc.slice(0, 10)}` : ''}
                  </Text>
                </View>
                <Text style={[typography.caption, { color: theme.brand.primary }]}>View</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </GlassCard>
    </View>
  );
}

const styles = StyleSheet.create({
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  badgeIcon: {
    width: 38,
    height: 38,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rolePill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: radii.full, borderWidth: 1 },
  statGrid: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  statBox: { flex: 1, borderRadius: radii.md, padding: spacing.sm, alignItems: 'center' },
  actionsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.md },
  qaBtn: {
    width: '48.8%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: radii.md,
    borderWidth: 1,
  },
  queueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderTopWidth: 1,
  },
});
