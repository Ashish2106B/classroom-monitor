import { Linking } from 'react-native';
import type { LinkingOptions } from '@react-navigation/native';
import { parseSessionDeepLink, isValidSessionId } from './sessionNavigation';
import type { RootNavigationParamList } from '../types/navigation';

type Listener = (sessionId: string) => void;
let pendingSessionId: string | null = null;
const listeners = new Set<Listener>();

export function publishSessionDeepLink(sessionId: string): void {
  if (!isValidSessionId(sessionId)) return;
  pendingSessionId = sessionId;
  for (const listener of listeners) listener(sessionId);
}

export function subscribeSessionDeepLinks(listener: Listener): () => void {
  listeners.add(listener);
  if (pendingSessionId) listener(pendingSessionId);
  return () => { listeners.delete(listener); };
}

export function consumeSessionDeepLink(sessionId: string): void {
  if (pendingSessionId === sessionId) pendingSessionId = null;
}

export const sessionLinking: LinkingOptions<RootNavigationParamList> = {
  prefixes: ['classroommonitor://'],
  config: {
    screens: {
      Login: 'login',
      Main: {
        screens: {
          Dashboard: 'dashboard',
          Sessions: 'sessions',
          Profile: 'profile',
        },
      },
      SessionDetail: 'session/:sessionId',
    },
  },
  async getInitialURL() {
    const url = await Linking.getInitialURL();
    const sessionId = parseSessionDeepLink(url ?? null);
    if (sessionId) {
      publishSessionDeepLink(sessionId);
      return null;
    }
    return url;
  },
  subscribe(listener) {
    const subscription = Linking.addEventListener('url', ({ url }) => {
      const sessionId = parseSessionDeepLink(url);
      if (sessionId) publishSessionDeepLink(sessionId);
      else listener(url);
    });
    return () => subscription.remove();
  },
  filter: (url) => !/classroommonitor:\/\/{1,2}session\//i.test(url) || parseSessionDeepLink(url) !== null,
};
