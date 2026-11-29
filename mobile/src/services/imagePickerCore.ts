import type { ImagePickerAsset, ImagePickerOptions, ImagePickerResult } from 'expo-image-picker';

type PermissionResult = { granted: boolean };
export type PickerDependencies = {
  requestCameraPermissionsAsync: () => Promise<PermissionResult>;
  requestMediaLibraryPermissionsAsync: () => Promise<PermissionResult>;
  launchCameraAsync: (options?: ImagePickerOptions) => Promise<ImagePickerResult>;
  launchImageLibraryAsync: (options?: ImagePickerOptions) => Promise<ImagePickerResult>;
};

export type ImageSelectionResult =
  | { kind: 'selected'; asset: ImagePickerAsset }
  | { kind: 'cancelled' }
  | { kind: 'permission-denied' }
  | { kind: 'unavailable' };

export function createImagePicker(dependencies: PickerDependencies) {
  async function select(
    permission: () => Promise<PermissionResult>,
    launch: (options?: ImagePickerOptions) => Promise<ImagePickerResult>,
  ): Promise<ImageSelectionResult> {
    try {
      const permissionResult = await permission();
      if (!permissionResult.granted) return { kind: 'permission-denied' };
      const result = await launch({
        mediaTypes: ['images'],
        allowsEditing: false,
        allowsMultipleSelection: false,
        quality: 1,
      });
      if (result.canceled) return { kind: 'cancelled' };
      const asset = result.assets?.[0];
      return asset ? { kind: 'selected', asset } : { kind: 'unavailable' };
    } catch {
      return { kind: 'unavailable' };
    }
  }

  return {
    takePhoto: () => select(dependencies.requestCameraPermissionsAsync, dependencies.launchCameraAsync),
    choosePhoto: () => select(dependencies.requestMediaLibraryPermissionsAsync, dependencies.launchImageLibraryAsync),
  };
}
