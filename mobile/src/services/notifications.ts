import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { createLocalNotificationService } from './notificationsCore';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

const service = createLocalNotificationService({
  getPermissions: Notifications.getPermissionsAsync,
  requestPermissions: Notifications.requestPermissionsAsync,
  schedule: (payload) => Notifications.scheduleNotificationAsync({
    content: { title: payload.title, body: payload.body, data: payload.data },
    trigger: null,
  }),
  storage: AsyncStorage,
});

export const getNotificationPermission = service.getPermission;
export const requestNotificationPermission = service.requestPermission;
export const notifyImageUploaded = service.notifyImageUploaded;
export const notifyAnalysisTransition = service.notifyAnalysisTransition;

export async function configureNotificationChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    await Notifications.setNotificationChannelAsync('classroom-updates', {
      name: 'Classroom updates',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  } catch {
    // Notification APIs may be unavailable in web or unsupported runtimes.
  }
}
