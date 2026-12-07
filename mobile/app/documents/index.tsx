import React, { useState } from 'react';
import {
  Alert,
  FlatList,
  Image,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as DocumentPicker from 'expo-document-picker';
import {
  ArrowLeft,
  CloudArrowUp,
  DownloadSimple,
  Eye,
  File,
  FilePdf,
  FolderOpen,
  Image as ImageIcon,
  MagnifyingGlass,
  PencilSimple,
  Trash,
  X,
} from 'phosphor-react-native';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { radii, spacing, typography } from '../../src/theme/tokens';
import { useAuthStore } from '../../src/store/authStore';
import { PERMISSIONS } from '../../src/types/api';
import { ApiClientError } from '../../src/api/client';
import { crmApi } from '../../src/api/crmApi';
import { documentsApi } from '../../src/api/documentsApi';
import {
  DOCUMENT_FOLDERS,
  DocumentDto,
  DocumentFolderCategoryEnum,
} from '../../src/types/documents';
import {
  downloadAndShareDocument,
  downloadDocumentToCache,
} from '../../src/utils/fileDownloader';
import { GlassCard } from '../../src/components/ui/GlassCard';
import { PrimaryButton } from '../../src/components/ui/PrimaryButton';
import { SkeletonBox } from '../../src/components/ui/SkeletonBox';
import { StatusFeedbackBanner } from '../../src/components/ui/StatusFeedbackBanner';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function DocumentsManagerScreen() {
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{
    entityType?: string;
    entityId?: string;
    folderCategory?: DocumentFolderCategoryEnum;
  }>();

  const hasPermission = useAuthStore((s) => s.hasPermission);
  const canUpload =
    hasPermission(PERMISSIONS.DOCUMENTS_UPLOAD) || hasPermission(PERMISSIONS.DOCUMENTS_MANAGE);
  const canManage = hasPermission(PERMISSIONS.DOCUMENTS_MANAGE);

  const [tabMode, setTabMode] = useState<'browse' | 'history'>('browse');
  const [search, setSearch] = useState('');
  const [folderFilter, setFolderFilter] = useState<DocumentFolderCategoryEnum | undefined>(
    params.folderCategory
  );
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Upload modal
  const [uploadOpen, setUploadOpen] = useState(false);
  const [pickedFile, setPickedFile] = useState<DocumentPicker.DocumentPickerAsset | null>(null);
  const [uploadFolder, setUploadFolder] = useState<DocumentFolderCategoryEnum>(
    params.folderCategory ?? 'CompanyDocuments'
  );
  const [uploadEntityType, setUploadEntityType] = useState<string | null>(params.entityType ?? null);
  const [uploadEntityId, setUploadEntityId] = useState<string | null>(params.entityId ?? null);
  const [uploadEntityLabel, setUploadEntityLabel] = useState<string | null>(null);
  const [uploadDescription, setUploadDescription] = useState('');
  const [uploading, setUploading] = useState(false);

  // Preview image modal
  const [previewImage, setPreviewImage] = useState<{ uri: string; title: string } | null>(null);

  // Rename modal
  const [renameTarget, setRenameTarget] = useState<DocumentDto | null>(null);
  const [renameName, setRenameName] = useState('');
  const [renameDesc, setRenameDesc] = useState('');
  const [savingRename, setSavingRename] = useState(false);

  const { data: browseData, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: [
      'documents',
      { folderFilter, search, entityType: params.entityType, entityId: params.entityId },
    ],
    queryFn: () =>
      documentsApi.list({
        folderCategory: folderFilter,
        entityType: params.entityType,
        entityId: params.entityId,
        search: search.trim() || undefined,
        page: 1,
        pageSize: 60,
      }),
    enabled: tabMode === 'browse',
  });

  const {
    data: historyData,
    isLoading: historyLoading,
    isFetching: historyFetching,
    refetch: refetchHistory,
  } = useQuery({
    queryKey: ['documents', 'history'],
    queryFn: () => documentsApi.history(50),
    enabled: tabMode === 'history',
  });

  const { data: clientsData } = useQuery({
    queryKey: ['clients', 'doc-picker'],
    queryFn: () => crmApi.listClients({ pageSize: 40 }),
    enabled: uploadOpen,
  });

  const { data: leadsData } = useQuery({
    queryKey: ['leads', 'doc-picker'],
    queryFn: () => crmApi.listLeads({ pageSize: 40 }),
    enabled: uploadOpen,
  });

  const invalidateDocs = async () => {
    await queryClient.invalidateQueries({ queryKey: ['documents'] });
  };

  const handlePickFile = async () => {
    const res = await DocumentPicker.getDocumentAsync({
      type: '*/*',
      copyToCacheDirectory: true,
      multiple: false,
    });
    if (!res.canceled && res.assets.length > 0) {
      setPickedFile(res.assets[0]);
    }
  };

  const handleUpload = async () => {
    if (!pickedFile) {
      setBanner({ type: 'error', message: 'Select a file to upload.' });
      return;
    }

    setUploading(true);
    setBanner(null);
    try {
      await documentsApi.upload({
        uri: pickedFile.uri,
        name: pickedFile.name,
        mimeType: pickedFile.mimeType ?? 'application/octet-stream',
        folderCategory: uploadFolder,
        entityType: uploadEntityType,
        entityId: uploadEntityId,
        description: uploadDescription,
      });
      setPickedFile(null);
      setUploadDescription('');
      setUploadOpen(false);
      setBanner({ type: 'success', message: 'Document uploaded securely to Google Drive.' });
      await invalidateDocs();
    } catch (err) {
      setBanner({
        type: 'error',
        message:
          err instanceof ApiClientError
            ? err.message
            : 'Upload failed. Verify Google Drive backend configuration.',
      });
    } finally {
      setUploading(false);
    }
  };

  const handlePreview = async (doc: DocumentDto) => {
    setBusyId(doc.id);
    setBanner(null);
    try {
      if (doc.mimeType.startsWith('image/')) {
        const uri = await downloadDocumentToCache(doc.id, doc.fileName, doc.mimeType, true);
        if (uri) {
          setPreviewImage({ uri, title: doc.fileName });
        }
      } else {
        await downloadAndShareDocument(doc.id, doc.fileName, doc.mimeType);
      }
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : 'Unable to preview document.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDownloadShare = async (doc: DocumentDto) => {
    setBusyId(doc.id);
    setBanner(null);
    try {
      await downloadAndShareDocument(doc.id, doc.fileName, doc.mimeType);
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : 'Unable to download document.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleRenameSubmit = async () => {
    if (!renameTarget || !renameName.trim()) return;
    setSavingRename(true);
    setBanner(null);
    try {
      await documentsApi.rename(renameTarget.id, {
        fileName: renameName.trim(),
        description: renameDesc.trim() || null,
      });
      setRenameTarget(null);
      setBanner({ type: 'success', message: 'Document updated.' });
      await invalidateDocs();
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : 'Unable to rename document.',
      });
    } finally {
      setSavingRename(false);
    }
  };

  const confirmDelete = (doc: DocumentDto) => {
    Alert.alert('Delete Document', `Delete "${doc.fileName}" from Google Drive and database?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          setBusyId(doc.id);
          try {
            await documentsApi.remove(doc.id);
            setBanner({ type: 'success', message: 'Document deleted.' });
            await invalidateDocs();
          } catch (err) {
            setBanner({
              type: 'error',
              message: err instanceof ApiClientError ? err.message : 'Delete failed.',
            });
          } finally {
            setBusyId(null);
          }
        },
      },
    ]);
  };

  const renderIcon = (mime: string) => {
    if (mime === 'application/pdf') return <FilePdf size={22} color={theme.danger} weight="duotone" />;
    if (mime.startsWith('image/'))
      return <ImageIcon size={22} color={theme.brand.accent} weight="duotone" />;
    return <File size={22} color={theme.brand.primary} weight="duotone" />;
  };

  const items = tabMode === 'browse' ? browseData?.items ?? [] : historyData ?? [];

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.headerArea, { paddingTop: Math.max(insets.top, spacing.md) + 8 }]}>
        <View style={styles.topBar}>
          <Pressable
            onPress={() => router.back()}
            style={[styles.iconBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <ArrowLeft size={20} color={theme.textPrimary} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={[typography.h1, { color: theme.textPrimary }]}>Documents</Text>
            <Text style={[typography.caption, { color: theme.textMuted }]}>
              Google Drive • {params.entityType ? `${params.entityType} files` : 'Company Vault'}
            </Text>
          </View>
          {canUpload ? (
            <Pressable
              onPress={() => setUploadOpen(true)}
              style={[styles.uploadBtn, { backgroundColor: theme.brand.primary }]}
            >
              <CloudArrowUp size={18} color="#FFFFFF" weight="bold" />
              <Text style={[typography.caption, { color: '#FFFFFF' }]}>Upload</Text>
            </Pressable>
          ) : null}
        </View>

        <View style={[styles.modeSwitch, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          {(['browse', 'history'] as const).map((m) => {
            const active = tabMode === m;
            return (
              <Pressable
                key={m}
                onPress={() => setTabMode(m)}
                style={[styles.modeBtn, { backgroundColor: active ? theme.brand.primary : 'transparent' }]}
              >
                <Text
                  style={[
                    typography.caption,
                    { color: active ? '#FFFFFF' : theme.textSecondary, fontWeight: '600' },
                  ]}
                >
                  {m === 'browse' ? 'Browse Files' : 'Upload History'}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {tabMode === 'browse' ? (
          <>
            <View style={[styles.searchBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <MagnifyingGlass size={18} color={theme.textMuted} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Search filenames or descriptions..."
                placeholderTextColor={theme.textMuted}
                style={[styles.searchInput, { color: theme.textPrimary }]}
              />
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              {([undefined, ...DOCUMENT_FOLDERS] as const).map((f) => {
                const selected = folderFilter === f;
                return (
                  <Pressable
                    key={f ?? 'All'}
                    onPress={() => setFolderFilter(f)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: selected ? theme.brand.primary : theme.surface,
                        borderColor: selected ? theme.brand.primary : theme.border,
                      },
                    ]}
                  >
                    <Text style={[typography.caption, { color: selected ? '#FFFFFF' : theme.textSecondary }]}>
                      {f ?? 'All Folders'}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </>
        ) : null}
      </View>

      {banner ? (
        <View style={{ paddingHorizontal: spacing.lg, marginBottom: spacing.sm }}>
          <StatusFeedbackBanner variant={banner.type} message={banner.message} />
        </View>
      ) : null}
      {error ? (
        <View style={{ paddingHorizontal: spacing.lg, marginBottom: spacing.sm }}>
          <StatusFeedbackBanner variant="error" message={(error as Error).message} />
        </View>
      ) : null}

      {(tabMode === 'browse' ? isLoading : historyLoading) ? (
        <View style={{ padding: spacing.lg, gap: spacing.md }}>
          <SkeletonBox height={96} />
          <SkeletonBox height={96} />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          refreshControl={
            <RefreshControl
              refreshing={tabMode === 'browse' ? isFetching : historyFetching}
              onRefresh={() => {
                if (tabMode === 'browse') refetch();
                else refetchHistory();
              }}
            />
          }
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <GlassCard style={{ alignItems: 'center', paddingVertical: spacing.xl }}>
              <FolderOpen size={34} color={theme.textMuted} />
              <Text style={[typography.h3, { color: theme.textPrimary, marginTop: spacing.sm }]}>
                No documents found
              </Text>
              <Text style={[typography.caption, { color: theme.textMuted, marginTop: 4 }]}>
                Upload PDFs, images, videos, DOCX, XLSX, or ZIP archives.
              </Text>
            </GlassCard>
          }
          renderItem={({ item }) => {
            const busy = busyId === item.id;
            return (
              <GlassCard style={{ marginBottom: spacing.sm }}>
                <View style={styles.docHead}>
                  <View style={[styles.docIcon, { backgroundColor: theme.surfaceMuted }]}>
                    {renderIcon(item.mimeType)}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[typography.h3, { color: theme.textPrimary }]} numberOfLines={1}>
                      {item.fileName}
                    </Text>
                    <Text style={[typography.caption, { color: theme.textSecondary }]}>
                      {item.folderCategory} • v{item.version} • {formatBytes(item.fileSizeBytes)}
                    </Text>
                  </View>
                </View>

                {item.description ? (
                  <Text style={[typography.caption, { color: theme.textMuted, marginTop: 6 }]}>
                    {item.description}
                  </Text>
                ) : null}

                <Text style={[typography.caption, { color: theme.textMuted, marginTop: 6 }]}>
                  Uploaded by {item.uploadedByEmployeeName} •{' '}
                  {new Date(item.createdAtUtc).toLocaleString('en-IN')}
                </Text>

                <View style={styles.actionRow}>
                  <Pressable
                    disabled={busy}
                    onPress={() => handlePreview(item)}
                    style={[styles.actionBtn, { backgroundColor: theme.surfaceMuted, borderColor: theme.border }]}
                  >
                    <Eye size={15} color={theme.brand.accent} />
                    <Text style={[typography.caption, { color: theme.textPrimary }]}>Preview</Text>
                  </Pressable>
                  <Pressable
                    disabled={busy}
                    onPress={() => handleDownloadShare(item)}
                    style={[styles.actionBtn, { backgroundColor: theme.surfaceMuted, borderColor: theme.border }]}
                  >
                    <DownloadSimple size={15} color={theme.brand.primary} />
                    <Text style={[typography.caption, { color: theme.textPrimary }]}>Share</Text>
                  </Pressable>
                  {canManage ? (
                    <>
                      <Pressable
                        disabled={busy}
                        onPress={() => {
                          setRenameTarget(item);
                          setRenameName(item.fileName);
                          setRenameDesc(item.description ?? '');
                        }}
                        style={[styles.smallSquare, { backgroundColor: theme.surfaceMuted, borderColor: theme.border }]}
                      >
                        <PencilSimple size={15} color={theme.textPrimary} />
                      </Pressable>
                      <Pressable
                        disabled={busy}
                        onPress={() => confirmDelete(item)}
                        style={[styles.smallSquare, { backgroundColor: theme.surfaceMuted, borderColor: theme.border }]}
                      >
                        <Trash size={15} color={theme.danger} />
                      </Pressable>
                    </>
                  ) : null}
                </View>
              </GlassCard>
            );
          }}
        />
      )}

      {/* Upload Modal */}
      <Modal visible={uploadOpen} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <ScrollView
            style={[styles.modalSheet, { backgroundColor: theme.surface, borderColor: theme.border, maxHeight: '88%' }]}
          >
            <View style={styles.rowBetween}>
              <Text style={[typography.h2, { color: theme.textPrimary }]}>Upload Document</Text>
              <Pressable onPress={() => setUploadOpen(false)}>
                <X size={22} color={theme.textPrimary} />
              </Pressable>
            </View>

            <Pressable
              onPress={handlePickFile}
              style={[styles.pickFileBox, { backgroundColor: theme.surfaceMuted, borderColor: theme.border }]}
            >
              <CloudArrowUp size={24} color={theme.brand.primary} />
              <Text style={[typography.body, { color: theme.textPrimary, marginTop: 4 }]} numberOfLines={1}>
                {pickedFile ? pickedFile.name : 'Tap to pick PDF, Image, Video, DOCX, XLSX, ZIP'}
              </Text>
              {pickedFile?.size ? (
                <Text style={[typography.caption, { color: theme.textMuted }]}>
                  {formatBytes(pickedFile.size)}
                </Text>
              ) : null}
            </Pressable>

            <Text style={[typography.caption, { color: theme.textSecondary, marginTop: spacing.md }]}>
              Folder Category
            </Text>
            <View style={styles.wrapChips}>
              {DOCUMENT_FOLDERS.map((f) => {
                const active = uploadFolder === f;
                return (
                  <Pressable
                    key={f}
                    onPress={() => setUploadFolder(f)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? theme.brand.primary : theme.surfaceMuted,
                        borderColor: active ? theme.brand.primary : theme.border,
                      },
                    ]}
                  >
                    <Text style={[typography.caption, { color: active ? '#FFFFFF' : theme.textSecondary }]}>
                      {f}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={[typography.caption, { color: theme.textSecondary, marginTop: spacing.md }]}>
              Attach to Client or Lead (Optional)
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 6 }}>
              {(clientsData?.items ?? []).slice(0, 12).map((c) => {
                const selected = uploadEntityType === 'Client' && uploadEntityId === c.id;
                return (
                  <Pressable
                    key={c.id}
                    onPress={() => {
                      if (selected) {
                        setUploadEntityType(null);
                        setUploadEntityId(null);
                        setUploadEntityLabel(null);
                      } else {
                        setUploadEntityType('Client');
                        setUploadEntityId(c.id);
                        setUploadEntityLabel(c.businessName);
                        setUploadFolder('Clients');
                      }
                    }}
                    style={[
                      styles.chip,
                      {
                        marginRight: spacing.xs,
                        backgroundColor: selected ? theme.brand.primary : theme.surfaceMuted,
                        borderColor: selected ? theme.brand.primary : theme.border,
                      },
                    ]}
                  >
                    <Text style={[typography.caption, { color: selected ? '#FFFFFF' : theme.textPrimary }]}>
                      Client: {c.businessName}
                    </Text>
                  </Pressable>
                );
              })}
              {(leadsData?.items ?? []).slice(0, 12).map((l) => {
                const selected = uploadEntityType === 'Lead' && uploadEntityId === l.id;
                return (
                  <Pressable
                    key={l.id}
                    onPress={() => {
                      if (selected) {
                        setUploadEntityType(null);
                        setUploadEntityId(null);
                        setUploadEntityLabel(null);
                      } else {
                        setUploadEntityType('Lead');
                        setUploadEntityId(l.id);
                        setUploadEntityLabel(l.businessName);
                        setUploadFolder('Leads');
                      }
                    }}
                    style={[
                      styles.chip,
                      {
                        marginRight: spacing.xs,
                        backgroundColor: selected ? theme.brand.accent : theme.surfaceMuted,
                        borderColor: selected ? theme.brand.accent : theme.border,
                      },
                    ]}
                  >
                    <Text style={[typography.caption, { color: selected ? '#FFFFFF' : theme.textPrimary }]}>
                      Lead: {l.businessName}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            {uploadEntityLabel ? (
              <Text style={[typography.caption, { color: theme.brand.primary, marginTop: 4 }]}>
                Attached to {uploadEntityType}: {uploadEntityLabel}
              </Text>
            ) : null}

            <Text style={[typography.caption, { color: theme.textSecondary, marginTop: spacing.md }]}>
              Description (Optional)
            </Text>
            <TextInput
              value={uploadDescription}
              onChangeText={setUploadDescription}
              placeholder="Contract addendum, campaign creative, GST doc..."
              placeholderTextColor={theme.textMuted}
              style={[
                styles.input,
                {
                  color: theme.textPrimary,
                  borderColor: theme.border,
                  backgroundColor: theme.surfaceMuted,
                  marginBottom: spacing.md,
                },
              ]}
            />

            <PrimaryButton title="Upload to Google Drive" loading={uploading} onPress={handleUpload} />
            <View style={{ height: 24 }} />
          </ScrollView>
        </View>
      </Modal>

      {/* Rename Modal */}
      <Modal visible={renameTarget !== null} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={styles.rowBetween}>
              <Text style={[typography.h2, { color: theme.textPrimary }]}>Rename Document</Text>
              <Pressable onPress={() => setRenameTarget(null)}>
                <X size={22} color={theme.textPrimary} />
              </Pressable>
            </View>
            <Text style={[typography.caption, { color: theme.textSecondary, marginTop: spacing.sm }]}>
              File Name
            </Text>
            <TextInput
              value={renameName}
              onChangeText={setRenameName}
              style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}
            />
            <Text style={[typography.caption, { color: theme.textSecondary, marginTop: spacing.sm }]}>
              Description
            </Text>
            <TextInput
              value={renameDesc}
              onChangeText={setRenameDesc}
              style={[
                styles.input,
                {
                  color: theme.textPrimary,
                  borderColor: theme.border,
                  backgroundColor: theme.surfaceMuted,
                  marginBottom: spacing.md,
                },
              ]}
            />
            <PrimaryButton title="Save Changes" loading={savingRename} onPress={handleRenameSubmit} />
          </View>
        </View>
      </Modal>

      {/* Image Preview Modal */}
      <Modal visible={previewImage !== null} transparent animationType="fade">
        <View style={styles.previewBackdrop}>
          <View style={[styles.previewBar, { paddingTop: Math.max(insets.top, spacing.md) }]}>
            <Text style={[typography.h3, { color: '#FFFFFF', flex: 1 }]} numberOfLines={1}>
              {previewImage?.title}
            </Text>
            <Pressable onPress={() => setPreviewImage(null)} style={styles.previewClose}>
              <X size={24} color="#FFFFFF" />
            </Pressable>
          </View>
          {previewImage ? (
            <Image source={{ uri: previewImage.uri }} style={styles.previewImg} resizeMode="contain" />
          ) : null}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  headerArea: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: radii.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  uploadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    height: 40,
    borderRadius: radii.md,
  },
  modeSwitch: {
    flexDirection: 'row',
    borderRadius: radii.md,
    borderWidth: 1,
    padding: 3,
    marginBottom: spacing.xs,
  },
  modeBtn: {
    flex: 1,
    height: 32,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: spacing.md,
    height: 42,
    borderRadius: radii.md,
    borderWidth: 1,
    marginBottom: spacing.xs,
  },
  searchInput: { flex: 1, fontSize: 14 },
  chips: { gap: spacing.xs, paddingBottom: 4 },
  wrapChips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: 6 },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.full,
    borderWidth: 1,
  },
  listContent: { paddingHorizontal: spacing.lg, paddingBottom: 40 },
  docHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  docIcon: {
    width: 42,
    height: 42,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionRow: { flexDirection: 'row', gap: spacing.xs, marginTop: spacing.md },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    height: 36,
    borderRadius: radii.md,
    borderWidth: 1,
  },
  smallSquare: {
    width: 36,
    height: 36,
    borderRadius: radii.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    borderWidth: 1,
    padding: spacing.lg,
  },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pickFileBox: {
    marginTop: spacing.md,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderStyle: 'dashed',
    padding: spacing.lg,
    alignItems: 'center',
  },
  input: {
    marginTop: 6,
    borderRadius: radii.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    height: 44,
    fontSize: 15,
  },
  previewBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.92)',
  },
  previewBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  previewClose: { padding: 8 },
  previewImg: { flex: 1, width: '100%' },
});
