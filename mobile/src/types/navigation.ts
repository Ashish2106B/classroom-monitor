import type { NavigatorScreenParams } from '@react-navigation/native';

export type AppTabParamList = {
  Dashboard: undefined;
  Sessions: undefined;
  Profile: undefined;
};

export type AuthStackParamList = {
  Login: undefined;
  Registration: undefined;
};

export type AuthenticatedStackParamList = {
  Main: NavigatorScreenParams<AppTabParamList> | undefined;
  SessionDetail: { sessionId: string };
};

export type RootNavigationParamList = AuthStackParamList & AuthenticatedStackParamList;
