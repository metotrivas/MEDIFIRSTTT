import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, Linking, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import api from '../api/axiosConfig';

const C = {
  primary: '#27ae60',
  gray: '#64748b',
  text: '#0f172a',
  muted: '#94a3b8',
  border: '#e2e8f0',
  card: '#ffffff',
  danger: '#e74c3c',
};

const cleanNumber = (n = '') => String(n).replace(/[^\d+]/g, '');

// Shows meters under 1 km, kilometers above that. Same format as the hospital list.
const formatDistance = (m) => {
  if (m === null || m === undefined || Number.isNaN(m)) return null;
  if (m < 1000) return `${Math.round(m)} m away`;
  return `${(m / 1000).toFixed(1)} km away`;
};

// Opens a call, SMS, or map directly. canOpenURL can return false on Android 11+ even when the app exists.
const openLink = async (url, failText) => {
  try {
    await Linking.openURL(url);
  } catch {
    Alert.alert('Could not open', failText);
  }
};

function ActionButton({ label, icon, onPress }) {
  return (
    <TouchableOpacity style={styles.actionBtn} onPress={onPress} activeOpacity={0.8}>
      <Ionicons name={icon} size={15} color={C.text} />
      <Text style={styles.actionText}>{label}</Text>
    </TouchableOpacity>
  );
}

export default function BarangayCard({ latitude, longitude }) {
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (latitude == null || longitude == null) return;
    let active = true;
    (async () => {
      setLoading(true);
      setError('');
      try {
        const res = await api.get('/barangays/nearest', { params: { lat: latitude, lng: longitude } });
        if (active) setList(res.data?.barangays || []);
      } catch (e) {
        if (active) setError(e?.response?.data?.message || 'Could not load barangays.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [latitude, longitude]);

  if (latitude == null || longitude == null) return null;
  if (!loading && !error && list.length === 0) return null;

  const noNumber = (b) =>
    Alert.alert('No number saved', `${b.name} has no phone number yet. Ask the admin to add it.`);

  // Call: opens the phone dialer with the barangay number.
  const callBarangay = (b) => {
    const num = cleanNumber(b.phone);
    if (!num) return noNumber(b);
    openLink(`tel:${num}`, 'Calling is not available on this phone.');
  };

  // Text: opens the messages app to this barangay with an empty message box, so you type your own text.
  const textBarangay = (b) => {
    const num = cleanNumber(b.phone);
    if (!num) return noNumber(b);
    openLink(`sms:${num}`, 'No messages app found on this phone.');
  };

  // Directions: opens Google Maps with directions to the barangay's saved coordinates.
  const directionsTo = (b) => {
    if (!Number.isFinite(b.latitude) || !Number.isFinite(b.longitude)) {
      return Alert.alert('No location saved', `${b.name} has no map location yet.`);
    }
    openLink(
      `https://www.google.com/maps/dir/?api=1&destination=${b.latitude},${b.longitude}&travelmode=driving`,
      'Could not open Google Maps.'
    );
  };

  return (
    <>
      <Text style={styles.sectionTitle}>Available Barangay</Text>

      {loading && <ActivityIndicator color={C.danger} style={{ marginVertical: 12 }} />}

      {!loading && !!error && <Text style={styles.errorText}>{error}</Text>}

      {!loading && list.map((b, i) => {
        const dist = formatDistance(b.distanceMeters);
        return (
          <View key={b._id || i} style={styles.card}>
            <View style={styles.cardTop}>
              <Ionicons name="location" size={22} color="green" style={{ marginRight: 10 }} />
              <View style={{ flex: 1 }}>
                <Text style={styles.cardName} numberOfLines={2}>{b.name}</Text>
                <View style={styles.badgeRow}>
                  {!!dist && <Text style={styles.distText}>{dist}</Text>}
                  {b.containsYou && (
                    <View style={styles.tagPill}>
                      <Text style={styles.tagPillText}>Your barangay</Text>
                    </View>
                  )}
                  {b.approximate && (
                    <View style={styles.tagPill}>
                      <Text style={styles.tagPillText}>Nearest hall</Text>
                    </View>
                  )}
                </View>
                {!!b.city && <InfoLine icon="location-outline" text={b.city} />}
                <InfoLine icon="call-outline" text={b.phone || 'No number saved yet'} />
              </View>
            </View>

            <View style={styles.cardActions}>
              <ActionButton label="Call" icon="call-outline" onPress={() => callBarangay(b)} />
              <ActionButton label="Text" icon="chatbubble-outline" onPress={() => textBarangay(b)} />
              <ActionButton label="Directions" icon="navigate-outline" onPress={() => directionsTo(b)} />
            </View>
          </View>
        );
      })}
    </>
  );
}

// One line with a small icon on the left, same as the hospital card.
function InfoLine({ text, icon }) {
  return (
    <View style={styles.infoLine}>
      <Ionicons name={icon} size={13} color={C.gray} style={{ marginTop: 3 }} />
      <Text style={styles.infoText} numberOfLines={2}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  sectionTitle: { fontSize: 16, fontWeight: '900', color: C.text, letterSpacing: 0.2, marginHorizontal: 16, marginTop: 6, marginBottom: 10 },
  errorText: { fontSize: 12, color: C.danger, marginHorizontal: 16, marginBottom: 10 },

  card: {
    backgroundColor: C.card,
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: C.border,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  cardTop: { flexDirection: 'row', gap: 12 },
  cardName: { fontSize: 14, fontWeight: '900', color: C.text, marginBottom: 6, letterSpacing: 0.2 },

  badgeRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 6 },
  distText: { fontSize: 12, fontWeight: '500', color: C.text },
  tagPill: { backgroundColor: '#f8fafc', borderWidth: 1, borderColor: C.border, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  tagPillText: { fontSize: 11, fontWeight: '700', color: C.text },

  infoLine: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginTop: 3 },
  infoText: { flex: 1, fontSize: 13, color: C.text, fontWeight: '500', lineHeight: 20 },

  cardActions: { flexDirection: 'row', gap: 8, marginTop: 12 },
  actionBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5,
    paddingVertical: 9, borderRadius: 10, borderWidth: 1, borderColor: C.border, backgroundColor: '#fff',
  },
  actionText: { fontSize: 13, fontWeight: '700', color: C.text },
});