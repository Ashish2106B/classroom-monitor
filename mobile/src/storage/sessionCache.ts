import AsyncStorage from '@react-native-async-storage/async-storage';
import { createSessionCache } from './sessionCacheCore';

export const sessionCache = createSessionCache(AsyncStorage);
