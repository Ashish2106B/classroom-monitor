import { useMemo, useState } from 'react';
import { ActivityIndicator, AppState, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import type { ImagePickerAsset } from 'expo-image-picker';
import { useAuth } from '../state/AuthProvider';
import { getApiBaseUrl } from '../services/apiClient';
import { createImageUploadWorkflow } from '../services/imageUploadWorkflow';
import { canUploadSessionImages } from '../services/imagePermissions';
import { imagePicker } from '../services/imagePicker';
import { uploadSessionImage } from '../services/imagesApi';
import { AuthenticatedImagePreview } from './AuthenticatedImagePreview';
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
          <Text style={styles.subheading}>Private photos attached to this session.</Text>
        </View>
        {refreshing && <ActivityIndicator size="small" color={colors.primary} />}
      </View>

      {canUpload && (
        <View style={styles.uploadCard}>
          <View style={styles.uploadHeading}><View style={styles.uploadIcon}><Text style={styles.uploadIconText}>＋</Text></View><View style={styles.headingCopy}><Text style={styles.cardTitle}>Add a classroom photo</Text><Text style={styles.helper}>JPEG, PNG, or WebP · up to 10 MiB</Text></View></View>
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
              {__DEV__ && uploadState.diagnosticMessage && (
                <Text style={styles.diagnosticText}>Development detail: {uploadState.diagnosticMessage}</Text>
              )}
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
        <ScrollView horizontal nestedScrollEnabled showsHorizontalScrollIndicator={false} directionalLockEnabled contentContainerStyle={styles.imageGallery}>
          {images.map((image) => (
            <View key={image.id} style={styles.imageCard}>
              {token && apiBaseUrl
                ? <AuthenticatedImagePreview image={image} token={token} onUnauthorized={signOut} />
                : <View style={styles.imagePlaceholder}><Text style={styles.helper}>Image unavailable</Text></View>}
              <Text numberOfLines={1} style={styles.fileName}>{image.originalName}</Text>
              <Text style={styles.helper}>{image.mimeType.replace('image/', '').toUpperCase()} · {formatSize(image.fileSizeBytes)}</Text>
              <Text style={styles.helper}>Uploaded {formatDate(image.uploadedAt)}</Text>
            </View>
          ))}
        </ScrollView>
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
  heading: { color: colors.ink, fontSize: 17, fontWeight: '800' },
  subheading: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  uploadCard: { gap: 12, padding: 15, borderWidth: 1, borderColor: colors.border, borderRadius: 19, backgroundColor: colors.surface, elevation: 1 },
  uploadHeading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  uploadIcon: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: colors.primarySoft },
  uploadIconText: { color: colors.primary, fontSize: 21, fontWeight: '600' },
  cardTitle: { color: colors.ink, fontSize: 13, fontWeight: '800' },
  helper: { color: colors.muted, fontSize: 10, lineHeight: 16 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  button: { minHeight: 40, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 13, borderRadius: 12, backgroundColor: colors.primary },
  secondaryButton: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background },
  disabledButton: { opacity: 0.5 },
  pressed: { opacity: 0.78 },
  buttonText: { color: colors.surface, fontSize: 12, fontWeight: '700' },
  secondaryButtonText: { color: colors.ink },
  previewCard: { gap: 8, padding: 11, borderWidth: 1, borderColor: colors.border, borderRadius: 15, backgroundColor: colors.background },
  lifecycleLabel: { color: colors.primary, fontSize: 12, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.6 },
  previewImage: { width: '100%', height: 190, borderRadius: 10, backgroundColor: colors.border },
  fileName: { color: colors.ink, fontSize: 13, fontWeight: '700' },
  errorText: { color: colors.danger, fontSize: 12, lineHeight: 18 },
  diagnosticText: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  successText: { color: colors.success, fontSize: 11, lineHeight: 17, fontWeight: '700' },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  feedback: { alignItems: 'flex-start', gap: 8, paddingVertical: 6 },
  imageGallery: { gap: 10, paddingRight: 20 },
  imageCard: { width: 255, gap: 6, padding: 10, borderWidth: 1, borderColor: colors.border, borderRadius: 17, backgroundColor: colors.surface, elevation: 1 },
  imagePlaceholder: { width: '100%', height: 100, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background },
});
