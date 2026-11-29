import { useMemo, useState } from 'react';
import { ActivityIndicator, AppState, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import type { ImagePickerAsset } from 'expo-image-picker';
import { useAuth } from '../state/AuthProvider';
import { getApiBaseUrl } from '../services/apiClient';
import { createImageUploadWorkflow } from '../services/imageUploadWorkflow';
import { canUploadSessionImages } from '../services/imagePermissions';
import { imagePicker } from '../services/imagePicker';
import { getImageFileUrl, uploadSessionImage } from '../services/imagesApi';
import { validateImageAsset } from '../services/imageValidation';
import { notifyImageUploaded } from '../services/notifications';
import type { ImageUploadState } from '../types/imageUpload';
import type { ApiError } from '../services/apiClient';
import type { SessionImage } from '../types/domain';
import { colors } from '../theme';

type Props = {
  sessionId: string;
  images: SessionImage[];
  loading: boolean;
  refreshing: boolean;
  error: ApiError | null;
  refresh: () => Promise<void>;
  refreshAfterUpload: () => Promise<void>;
};
type PickerSource = 'camera' | 'gallery';

const initialUploadState: ImageUploadState = { status: 'selected', message: null, image: null };

function formatSize(size: number | null | undefined): string {
  if (typeof size !== 'number') return 'Size unavailable';
  if (size < 1024 * 1024) return `${Math.max(1, Math.round(size / 1024))} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

export function SessionImagesPanel({ sessionId, images, loading, refreshing, error, refresh, refreshAfterUpload }: Props) {
  const { state: authState, signOut } = useAuth();
  const isFocused = useIsFocused();
  const [selectedAsset, setSelectedAsset] = useState<ImagePickerAsset | null>(null);
  const [uploadState, setUploadState] = useState<ImageUploadState>(initialUploadState);
  const [pickerBusy, setPickerBusy] = useState(false);
  const [unavailableImages, setUnavailableImages] = useState<Set<string>>(() => new Set());

  const workflow = useMemo(() => createImageUploadWorkflow({
    upload: uploadSessionImage,
    onState: setUploadState,
    onUploaded: refreshAfterUpload,
  }), [refreshAfterUpload]);

  const authenticated = authState.status === 'authenticated' ? authState : null;
  const token = authenticated?.token ?? null;
  const user = authenticated?.user ?? null;
  const canUpload = canUploadSessionImages(user);
  const apiBaseUrl = getApiBaseUrl();

  async function chooseImage(source: PickerSource) {
    if (pickerBusy || uploadState.status === 'uploading') return;
    setPickerBusy(true);
    setUploadState((previous) => ({ ...previous, message: null }));
    try {
      const result = source === 'camera' ? await imagePicker.takePhoto() : await imagePicker.choosePhoto();
      if (result.kind === 'selected') {
        setSelectedAsset(result.asset);
        setUploadState({ status: 'selected', message: null, image: null });
      } else if (result.kind === 'permission-denied') {
        setUploadState((previous) => ({
          ...previous,
          message: source === 'camera'
            ? 'Camera permission was denied. Allow camera access in device settings to take a photo.'
            : 'Photo library permission was denied. Allow photo access in device settings to choose an image.',
        }));
      } else if (result.kind === 'unavailable') {
        setUploadState((previous) => ({
          ...previous,
          message: source === 'camera' ? 'Camera is unavailable on this device.' : 'The photo library could not be opened.',
        }));
      }
    } finally {
      setPickerBusy(false);
    }
  }

  async function uploadSelectedImage() {
    if (!selectedAsset || !token || !canUpload) return;
    const uploaded = await workflow.submit(selectedAsset, sessionId, token, signOut);
    if (uploaded) {
      await notifyImageUploaded({
        sessionId,
        imageId: uploaded.id,
        isViewingSession: isFocused && AppState.currentState === 'active',
      });
    }
  }

  const selectedValidation = selectedAsset ? validateImageAsset(selectedAsset) : null;
  const selectedFilename = selectedValidation?.valid
    ? selectedValidation.image.fileName
    : selectedAsset?.fileName ?? 'Selected image';
  const selectedFormat = selectedValidation?.valid
    ? selectedValidation.image.mimeType.replace('image/', '').toUpperCase()
    : selectedAsset?.mimeType ?? 'Format unavailable';

  return (
    <View style={styles.section}>
      <View style={styles.sectionHeading}>
        <View style={styles.headingCopy}>
          <Text style={styles.heading}>Session images</Text>
          <Text style={styles.subheading}>Private photos attached to this training session.</Text>
        </View>
        {refreshing && <ActivityIndicator size="small" color={colors.primary} />}
      </View>

      {canUpload && (
        <View style={styles.uploadCard}>
          <Text style={styles.cardTitle}>Add a classroom photo</Text>
          <Text style={styles.helper}>Choose a JPEG, PNG, or WebP image up to 10 MiB.</Text>
          <View style={styles.actions}>
            <ActionButton label="Take photo" disabled={pickerBusy || uploadState.status === 'uploading'} onPress={() => { void chooseImage('camera'); }} />
            <ActionButton label="Choose photo" secondary disabled={pickerBusy || uploadState.status === 'uploading'} onPress={() => { void chooseImage('gallery'); }} />
          </View>
          {pickerBusy && <Text style={styles.helper}>Opening image picker…</Text>}

          {selectedAsset && (
            <View style={styles.previewCard}>
              <Text style={styles.lifecycleLabel}>{uploadState.status === 'selected' ? 'Selected' : uploadState.status === 'validating' ? 'Validating' : uploadState.status === 'uploading' ? 'Uploading' : uploadState.status === 'uploaded' ? 'Uploaded' : 'Failed'}</Text>
              <Image
                accessibilityLabel="Selected image preview"
                source={{ uri: selectedAsset.uri }}
                style={styles.previewImage}
                resizeMode="cover"
                onError={() => setUploadState((previous) => ({
                  ...previous,
                  status: 'failed',
                  message: 'This photo is no longer available. Select it again.',
                }))}
              />
              <Text numberOfLines={1} style={styles.fileName}>{selectedFilename}</Text>
              <Text style={styles.helper}>{selectedFormat} · {formatSize(selectedAsset.fileSize)}</Text>
              {selectedAsset.fileSize == null && <Text style={styles.helper}>The server will enforce the 10 MiB size limit.</Text>}
              {uploadState.message && <Text accessibilityRole="alert" style={styles.errorText}>{uploadState.message}</Text>}
              {uploadState.status === 'uploading' && (
                <View style={styles.progressRow}><ActivityIndicator size="small" color={colors.primary} /><Text style={styles.helper}>Uploading securely…</Text></View>
              )}
              {uploadState.status === 'uploaded' && <Text style={styles.successText}>Upload complete. This image is now saved to the session.</Text>}
              <View style={styles.actions}>
                {uploadState.status !== 'uploaded' && (
                  <ActionButton
                    label={uploadState.status === 'failed' ? 'Retry upload' : 'Validate and upload'}
                    disabled={uploadState.status === 'uploading' || pickerBusy || !token}
                    onPress={() => { void uploadSelectedImage(); }}
                  />
                )}
                <ActionButton
                  label="Cancel"
                  secondary
                  disabled={uploadState.status === 'uploading' || pickerBusy}
                  onPress={() => { setSelectedAsset(null); setUploadState(initialUploadState); }}
                />
              </View>
            </View>
          )}
          {!selectedAsset && uploadState.message && <Text accessibilityRole="alert" style={styles.errorText}>{uploadState.message}</Text>}
        </View>
      )}

      {loading ? (
        <View style={styles.feedback}><ActivityIndicator color={colors.primary} /><Text style={styles.helper}>Loading uploaded images…</Text></View>
      ) : error ? (
        <View style={styles.feedback}>
          <Text style={styles.errorText}>{error.status === 403 ? 'You do not have access to these images.' : error.status === 404 ? 'This session’s images are unavailable.' : error.kind === 'network' ? 'Could not reach the server to load images.' : 'Uploaded images could not be loaded.'}</Text>
          {error.status !== 401 && <ActionButton label="Retry" secondary onPress={() => { void refresh(); }} />}
        </View>
      ) : images.length === 0 ? (
        <View style={styles.feedback}><Text style={styles.helper}>No uploaded images for this session yet.</Text></View>
      ) : (
        <View style={styles.imageList}>
          {images.map((image) => (
            <View key={image.id} style={styles.imageCard}>
              {unavailableImages.has(image.id) ? (
                <View style={styles.imagePlaceholder}>
                  <Text style={styles.helper}>Image preview unavailable</Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setUnavailableImages((previous) => {
                      const next = new Set(previous);
                      next.delete(image.id);
                      return next;
                    })}
                  >
                    <Text style={styles.retryText}>Retry preview</Text>
                  </Pressable>
                </View>
              ) : token && apiBaseUrl ? (
                <Image
                  accessibilityLabel={`Uploaded image ${image.originalName}`}
                  source={{ uri: getImageFileUrl(image.id), headers: { Authorization: `Bearer ${token}` } }}
                  style={styles.serverImage}
                  resizeMode="cover"
                  onError={() => setUnavailableImages((previous) => new Set(previous).add(image.id))}
                />
              ) : <View style={styles.imagePlaceholder}><Text style={styles.helper}>Image unavailable</Text></View>}
              <Text numberOfLines={1} style={styles.fileName}>{image.originalName}</Text>
              <Text style={styles.helper}>{image.mimeType.replace('image/', '').toUpperCase()} · {formatSize(image.fileSizeBytes)}</Text>
              <Text style={styles.helper}>Uploaded {formatDate(image.uploadedAt)}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

function ActionButton({ label, onPress, disabled = false, secondary = false }: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  secondary?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.button, secondary && styles.secondaryButton, disabled && styles.disabledButton, pressed && !disabled && styles.pressed]}
    >
      <Text style={[styles.buttonText, secondary && styles.secondaryButtonText]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { gap: 13, paddingTop: 5 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  headingCopy: { flex: 1, gap: 4 },
  heading: { color: colors.ink, fontSize: 19, fontWeight: '800' },
  subheading: { color: colors.muted, fontSize: 12, lineHeight: 17 },
  uploadCard: { gap: 10, padding: 15, borderWidth: 1, borderColor: colors.border, borderRadius: 15, backgroundColor: colors.surface },
  cardTitle: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  helper: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  retryText: { color: colors.primary, fontSize: 12, fontWeight: '700' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  button: { minHeight: 42, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 14, borderRadius: 11, backgroundColor: colors.primary },
  secondaryButton: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  disabledButton: { opacity: 0.5 },
  pressed: { opacity: 0.78 },
  buttonText: { color: colors.surface, fontSize: 12, fontWeight: '700' },
  secondaryButtonText: { color: colors.ink },
  previewCard: { gap: 8, padding: 11, borderRadius: 12, backgroundColor: colors.background },
  lifecycleLabel: { color: colors.primary, fontSize: 12, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.6 },
  previewImage: { width: '100%', height: 190, borderRadius: 10, backgroundColor: colors.border },
  fileName: { color: colors.ink, fontSize: 13, fontWeight: '700' },
  errorText: { color: colors.danger, fontSize: 12, lineHeight: 18 },
  successText: { color: '#16734D', fontSize: 12, lineHeight: 18 },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  feedback: { alignItems: 'flex-start', gap: 8, paddingVertical: 6 },
  imageList: { gap: 11 },
  imageCard: { gap: 5, padding: 10, borderWidth: 1, borderColor: colors.border, borderRadius: 13, backgroundColor: colors.surface },
  serverImage: { width: '100%', height: 190, borderRadius: 9, backgroundColor: colors.background },
  imagePlaceholder: { width: '100%', height: 100, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background },
});
