import type { UserRole } from '../types/domain';
import type { AppTabParamList } from '../types/navigation';

export type AppTabName = keyof AppTabParamList;

export function getTabsForRole(role: UserRole): AppTabName[] {
  return role === 'MONITOR'
    ? ['Dashboard', 'Profile']
    : ['Dashboard', 'Sessions', 'Profile'];
}
