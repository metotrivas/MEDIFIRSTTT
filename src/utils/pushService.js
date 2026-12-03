const { Expo } = require('expo-server-sdk');

const expo = new Expo();

// Sends one notification to every push token in the list.
// Invalid tokens are skipped. Errors are logged, not thrown.
exports.sendPushToTokens = async (tokens, { title, body, data = {} }) => {
  const valid = (tokens || []).filter((t) => Expo.isExpoPushToken(t));
  if (valid.length === 0) return;

  const messages = valid.map((to) => ({
    to,
    title,
    body,
    data,
    sound: 'default',
    priority: 'high',
    channelId: 'alerts',
  }));

  for (const chunk of expo.chunkPushNotifications(messages)) {
    try {
      const tickets = await expo.sendPushNotificationsAsync(chunk);
      tickets.forEach((t) => {
        if (t.status === 'error') console.log('Push error:', t.message, t.details);
      });
    } catch (err) {
      console.log('Push send failed:', err.message);
    }
  }
};