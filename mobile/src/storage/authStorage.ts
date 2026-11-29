import * as SecureStore from 'expo-secure-store';

const accessTokenKey = 'classroom-monitor.access-token';

export async function getAccessToken(): Promise<string | null> {
  return SecureStore.getItemAsync(accessTokenKey);
}

export async function saveAccessToken(token: string): Promise<void> {
  if (typeof token !== 'string' || token.trim().length === 0) {
    throw new Error('A valid access token is required.');
  }
  await SecureStore.setItemAsync(accessTokenKey, token);
}

export async function clearAccessToken(): Promise<void> {
  await SecureStore.deleteItemAsync(accessTokenKey);
}
