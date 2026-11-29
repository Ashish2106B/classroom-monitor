import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { ApiError, safeTransportDiagnostic } from '../services/apiClient';
import { createImageRenderError, getSessionImagePreview } from '../services/imagesApi';
import type { SessionImage } from '../types/domain';
import { colors } from '../theme';

export function AuthenticatedImagePreview({
  image,
  token,
  onUnauthorized,
}: {
  image: SessionImage;
  token: string;
  onUnauthorized: () => void | Promise<void>;
}) {
  const [retry, setRetry] = useState(0);
  const [source, setSource] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setSource(null);
    setError(null);
    setLoading(true);
    getSessionImagePreview(token, image, onUnauthorized)
      .then((dataUri) => { if (active) setSource(dataUri); })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof ApiError
          ? cause
          : new ApiError('Image preview is unavailable.', 'network', null, safeTransportDiagnostic(cause), 'preview-client'));
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [image.id, image.mimeType, onUnauthorized, retry, token]);

  if (source) {
    return (
      <Image
        accessibilityLabel={`Uploaded image ${image.originalName}`}
        source={{ uri: source }}
        style={styles.image}
        resizeMode="cover"
        onError={(event) => {
          setSource(null);
          setError(createImageRenderError(event.nativeEvent.error));
        }}
      />
    );
  }

  return (
    <View style={styles.placeholder}>
      {loading ? <ActivityIndicator size="small" color={colors.primary} /> : (
        <>
          <Text style={styles.message}>
            {error?.status === 401 ? 'Your sign-in expired.'
              : error?.status === 403 || error?.status === 404 ? 'This image is no longer available to your account.'
                : 'Image preview unavailable.'}
          </Text>
          {error?.status !== 401 && (
            <Pressable accessibilityRole="button" onPress={() => setRetry((value) => value + 1)}>
              <Text style={styles.retry}>Retry preview</Text>
            </Pressable>
          )}
          {__DEV__ && error?.diagnosticStage && (
            <Text selectable style={styles.diagnostic}>
              Preview diagnostic: {error.diagnosticStage}; HTTP {error.status ?? 'no response'}; {error.diagnosticMessage ?? 'no additional details'}
            </Text>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  image: { width: '100%', height: 170, borderRadius: 10, backgroundColor: colors.background },
  placeholder: { width: '100%', height: 170, alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 10, backgroundColor: colors.background },
  message: { color: colors.muted, fontSize: 12 },
  retry: { color: colors.primary, fontSize: 12, fontWeight: '700' },
  diagnostic: { maxWidth: '100%', color: colors.muted, fontSize: 10, textAlign: 'center' },
});
