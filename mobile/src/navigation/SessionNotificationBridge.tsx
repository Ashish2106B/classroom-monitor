import { useCallback, useEffect, useMemo } from 'react';
import { AppState } from 'react-native';
import * as Notifications from 'expo-notifications';
import type { NavigationContainerRef } from '@react-navigation/native';
import { useAuth } from '../state/AuthProvider';
import { createNotificationResponseGate, createSessionNavigationQueue, sessionIdFromNotificationData } from '../services/sessionNavigation';
import { consumeSessionDeepLink, publishSessionDeepLink, subscribeSessionDeepLinks } from '../services/sessionDeepLinks';
import type { RootNavigationParamList } from '../types/navigation';

type Props = {
  navigationRef: NavigationContainerRef<RootNavigationParamList>;
  navigationReady: boolean;
};

export function SessionNotificationBridge({ navigationRef, navigationReady }: Props) {
  const { state } = useAuth();
  const isAuthenticated = state.status === 'authenticated';
  const queue = useMemo(() => createSessionNavigationQueue({
    navigate: (sessionId) => navigationRef.navigate('SessionDetail', { sessionId }),
    getCurrentSessionId: () => {
      const route = navigationRef.getCurrentRoute();
      return route?.name === 'SessionDetail' && typeof route.params?.sessionId === 'string'
        ? route.params.sessionId
        : null;
    },
  }), [navigationRef]);
  const responseGate = useMemo(() => createNotificationResponseGate(), []);

  useEffect(() => {
    queue.setAvailability(navigationReady && navigationRef.isReady(), isAuthenticated);
  }, [isAuthenticated, navigationReady, navigationRef, queue]);

  useEffect(() => subscribeSessionDeepLinks((sessionId) => {
    queue.receive(sessionId);
    consumeSessionDeepLink(sessionId);
  }), [queue]);

  const handleResponse = useCallback((response: Notifications.NotificationResponse) => {
    const request = response.notification.request;
    const key = `${request.identifier}:${response.actionIdentifier}`;
    if (!responseGate(key)) return;
    const sessionId = sessionIdFromNotificationData(request.content.data);
    if (sessionId) publishSessionDeepLink(sessionId);
    void Notifications.clearLastNotificationResponseAsync().catch(() => {});
  }, [responseGate]);

  const readLastResponse = useCallback(async () => {
    try {
      const response = await Notifications.getLastNotificationResponseAsync();
      if (response) handleResponse(response);
    } catch {
      // Notification APIs can be unavailable in web and some preview runtimes.
    }
  }, [handleResponse]);

  useEffect(() => {
    let responseSubscription: Notifications.EventSubscription | null = null;
    try {
      responseSubscription = Notifications.addNotificationResponseReceivedListener(handleResponse);
    } catch {
      // Unsupported runtimes still allow the rest of the application to run.
    }
    void readLastResponse();
    const appStateSubscription = AppState.addEventListener('change', (appState) => {
      if (appState === 'active') void readLastResponse();
    });
    return () => {
      responseSubscription?.remove();
      appStateSubscription.remove();
    };
  }, [handleResponse, readLastResponse]);

  return null;
}
