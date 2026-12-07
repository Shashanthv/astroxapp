import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Tabs, useRouter } from 'expo-router';
import { CustomTabBar } from '../../src/components/navigation/CustomTabBar';
import { QuickActionFab, QuickActionItem } from '../../src/components/navigation/QuickActionFab';
import { useAppTheme } from '../../src/theme/ThemeProvider';

export default function TabsLayout() {
  const { theme } = useAppTheme();
  const router = useRouter();

  const handleQuickAction = (action: QuickActionItem) => {
    if (action.id === 'create-lead') {
      router.push('/leads/create');
      return;
    }
    if (action.id === 'add-client') {
      router.push('/clients/create');
      return;
    }
    if (action.id === 'create-quotation') {
      router.push('/quotations/create');
      return;
    }
    if (action.id === 'create-invoice') {
      router.push('/invoices/create');
      return;
    }
    if (action.id === 'schedule-meeting') {
      router.push('/meetings/create');
      return;
    }
    if (action.id === 'create-reminder') {
      router.push('/reminders');
      return;
    }
    if (action.id === 'create-task') {
      router.push('/tasks/create');
      return;
    }
    router.push(action.targetRoute as never);
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <Tabs
        tabBar={(props) => <CustomTabBar {...props} />}
        screenOptions={{
          headerShown: false,
          sceneStyle: { backgroundColor: theme.background },
        }}
      >
        <Tabs.Screen name="index" options={{ title: 'Home' }} />
        <Tabs.Screen name="leads" options={{ title: 'Leads' }} />
        <Tabs.Screen name="clients" options={{ title: 'Clients' }} />
        <Tabs.Screen name="activities" options={{ title: 'Activities' }} />
        <Tabs.Screen name="more" options={{ title: 'More' }} />
      </Tabs>
      <QuickActionFab onSelectAction={handleQuickAction} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});
