import React, { useEffect } from 'react';
import { Provider, useDispatch, useSelector } from 'react-redux';
import { PersistGate } from 'redux-persist/integration/react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { ActivityIndicator, View, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { store, persistor } from './src/store/store';
import AppNavigator from './src/navigation/AppNavigator';
import { setGuestMode, logout } from './src/store/authSlice';
import api, { setUnauthorizedHandler } from './src/api/axiosConfig';
import MaintenanceGate from './src/components/MaintenanceGate';

// Shows notifications while the app is open, not only when it is closed.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

// Saves this phone's push token on the server so admin broadcasts can reach it.
// Failures are ignored, so a notification problem never blocks the app.
const registerPushToken = async () => {
  try {
    const { status } = await Notifications.requestPermissionsAsync();
    if (status !== 'granted') return;
    const projectId = Constants.expoConfig?.extra?.eas?.projectId;
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    await api.post('/user/push-token', { token });
    console.log('Push token saved:', token);
  } catch (e) {
    console.log('Push token failed:', e?.message || e);
  }
};

function AppContent() {
  const dispatch = useDispatch();
  const { isAuthenticated } = useSelector((state) => state.auth);

  // If the server rejects the login token (account deleted or reset), log out.
  useEffect(() => {
    setUnauthorizedHandler(() => dispatch(logout()));
  }, [dispatch]);

  // On every app open, check the saved login still belongs to an existing account.
  // A deleted account gets a 401, and the handler above logs it out.
  useEffect(() => {
    (async () => {
      try {
        const token = await AsyncStorage.getItem('token');
        if (token) await api.get('/auth/me');
      } catch (_) {
        // Network errors are ignored here. A 401 is handled by the handler above.
      }
    })();
  }, []);

  // Creates the Android notification channels, then asks for permission.
  // The backend must send with channelId 'alerts' to use the high-priority channel.
  useEffect(() => {
    (async () => {
      try {
        if (Platform.OS === 'android') {
          await Notifications.setNotificationChannelAsync('alerts', {
            name: 'Emergency alerts',
            importance: Notifications.AndroidImportance.MAX,
            lightColor: '#e74c3c',
            vibrationPattern: [0, 250, 250, 250],
          });
          await Notifications.setNotificationChannelAsync('default', {
            name: 'Default',
            importance: Notifications.AndroidImportance.MAX,
            lightColor: '#e74c3c',
            vibrationPattern: [0, 250, 250, 250],
          });
        }
        await Notifications.requestPermissionsAsync();
      } catch (_) {
        // Notifications are optional. The app still works if this fails.
      }
    })();
  }, []);

  // Saves the push token for users who are already logged in when the app opens.
  useEffect(() => {
    if (isAuthenticated) registerPushToken();
  }, [isAuthenticated]);

  useEffect(() => {
    // If not authenticated, set guest mode automatically
    if (!isAuthenticated) {
      dispatch(setGuestMode());
    }
  }, []);

  // AppNavigator already has NavigationContainer inside it.
  // MaintenanceGate shows a notice to regular users while maintenance mode is on.
  return (
    <MaintenanceGate>
      <AppNavigator />
    </MaintenanceGate>
  );
}

export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <Provider store={store}>
        <PersistGate
          loading={
            <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#e74c3c' }}>
              <ActivityIndicator size="large" color="#fff" />
            </View>
          }
          persistor={persistor}
        >
          <AppContent />
        </PersistGate>
      </Provider>
    </GestureHandlerRootView>
  );
}