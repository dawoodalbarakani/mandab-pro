import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { I18nManager } from 'react-native';
import { getDirection } from '@mandab/i18n';
const locale = 'ar' as const;
I18nManager.allowRTL(true);
I18nManager.forceRTL(getDirection(locale) === 'rtl');
export default function RootLayout() {
  return (
    <>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#F4F7F8' } }} />
    </>
  );
}
