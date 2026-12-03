import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  ScrollView, Alert, KeyboardAvoidingView, Platform, ActivityIndicator, StatusBar,
} from 'react-native';
import { useDispatch, useSelector } from 'react-redux';
import { Ionicons } from '@expo/vector-icons';
import * as Notifications from 'expo-notifications';
import { clearError, setGuestMode, registerUser } from '../../store/authSlice';
import api from '../../api/axiosConfig';

const RED = '#e74c3c';
const DARK = '#0f172a';
const BORDER = '#e2e8f0';

// Saves this phone's push token on the server so admin broadcasts can reach it.
// Failures are ignored, so a notification problem never blocks registration.
const registerPushToken = async () => {
  try {
    const { status } = await Notifications.requestPermissionsAsync();
    if (status !== 'granted') return;
    const { data: token } = await Notifications.getExpoPushTokenAsync({
      projectId: 'c319c309-f2b5-44ce-9f53-4d63591209bc',
    });
    await api.post('/user/push-token', { token });
    console.log('Push token saved:', token);
  } catch (e) {
    console.log('Push token failed:', e?.message || e);
  }
};

const RULES = {
  firstName:       { validate: v => v.trim().length >= 2, error: 'First name required.' },
  lastName:        { validate: v => v.trim().length >= 2, error: 'Last name required.' },
  email:           { validate: v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()), error: 'Enter a valid email.' },
  password:        { validate: v => v.length >= 6, error: (v) => v.length === 0 ? 'Password is required.' : 'At least 6 characters required.' },
  confirmPassword: { validate: (v, form) => v.length === 0 || v === form.password, error: 'Password does not match.' },
};

export default function RegisterScreen({ navigation }) {
  const dispatch = useDispatch();
  const { loading: reduxLoading, error } = useSelector((state) => state.auth);
  const [showPassword, setShowPassword] = useState(false);
  const [touched, setTouched] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    firstName: '', lastName: '', email: '', phoneNumber: '',
    password: '', confirmPassword: '',
  });

  const set = (key, val) => setForm(prev => ({ ...prev, [key]: val }));
  const touch = (key) => setTouched(prev => ({ ...prev, [key]: true }));
  const hasError = (key) => touched[key] && !RULES[key].validate(form[key], form);
  const getError = (key) => {
    const e = RULES[key].error;
    return typeof e === 'function' ? e(form[key], form) : e;
  };

  const allValid = () =>
    ['firstName', 'lastName', 'email', 'password', 'confirmPassword'].every(k => RULES[k].validate(form[k], form));

  const handleRegister = async () => {
    setTouched(Object.keys(RULES).reduce((a, k) => ({ ...a, [k]: true }), {}));
    if (!allValid()) {
      Alert.alert('Incomplete Fields', 'All fields are required to proceed creating an account.');
      return;
    }
    setSubmitting(true);
    try {
      await dispatch(registerUser({
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        email: form.email.trim(),
        password: form.password,
        phoneNumber: form.phoneNumber ? form.phoneNumber.trim() : undefined,
      })).unwrap();
      dispatch(clearError());
      registerPushToken();
    } catch (err) {
      const msg = typeof err === 'string' ? err : (err?.message || 'Registration failed.');
      Alert.alert('Registration Failed', msg);
    } finally {
      setSubmitting(false);
    }
  };

  const goBack = () => {
    if (navigation.canGoBack()) navigation.goBack();
    else dispatch(setGuestMode());
  };

  const isLoading = submitting || reduxLoading;

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <StatusBar barStyle="light-content" backgroundColor={RED} />

      <View style={styles.header}>
        {Platform.OS === 'android' && <View style={{ height: StatusBar.currentHeight || 0 }} />}
        <View style={styles.hdrRow}>
          <TouchableOpacity onPress={goBack} hitSlop={10} activeOpacity={0.7}>
            <Ionicons name="chevron-back" size={24} color="#fff" />
          </TouchableOpacity>
          <View style={styles.hdrTextWrap}>
            <Text style={styles.hdrTitle}>Create Account</Text>
            <Text style={styles.hdrSub}>Join MediFirst, it's completely free</Text>
          </View>
          <View style={{ width: 24 }} />
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <View style={styles.iconBadge}>
            <Ionicons name="person-add" size={22} color={RED} />
          </View>
          <Text style={styles.cardTitle}>Register</Text>
          <Text style={styles.cardSub}>Fill in your details below</Text>

          {!!error && (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle" size={16} color={RED} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          <Text style={styles.label}>Email Address</Text>
          <View style={[styles.inputRow, hasError('email') && styles.inputRowError]}>
            <Ionicons name="mail-outline" size={18} color="#94a3b8" />
            <TextInput
              style={styles.input}
              placeholder="Enter email address"
              placeholderTextColor="#94a3b8"
              value={form.email}
              onChangeText={v => set('email', v)}
              onBlur={() => touch('email')}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>
          {hasError('email') && <Text style={styles.fieldError}>{RULES.email.error}</Text>}

          <Text style={styles.label}>First Name</Text>
          <View style={[styles.inputRow, hasError('firstName') && styles.inputRowError]}>
            <Ionicons name="person-outline" size={18} color="#94a3b8" />
            <TextInput
              style={styles.input}
              placeholder="Enter first name"
              placeholderTextColor="#94a3b8"
              value={form.firstName}
              onChangeText={v => set('firstName', v)}
              onBlur={() => touch('firstName')}
              autoCapitalize="words"
              autoCorrect={false}
            />
          </View>
          {hasError('firstName') && <Text style={styles.fieldError}>{RULES.firstName.error}</Text>}

          <Text style={styles.label}>Last Name</Text>
          <View style={[styles.inputRow, hasError('lastName') && styles.inputRowError]}>
            <Ionicons name="person-outline" size={18} color="#94a3b8" />
            <TextInput
              style={styles.input}
              placeholder="Enter last name"
              placeholderTextColor="#94a3b8"
              value={form.lastName}
              onChangeText={v => set('lastName', v)}
              onBlur={() => touch('lastName')}
              autoCapitalize="words"
              autoCorrect={false}
            />
          </View>
          {hasError('lastName') && <Text style={styles.fieldError}>{RULES.lastName.error}</Text>}

          <Text style={styles.label}>Phone Number</Text>
          <View style={styles.inputRow}>
            <Ionicons name="call-outline" size={18} color="#94a3b8" />
            <TextInput
              style={styles.input}
              placeholder="Optional"
              placeholderTextColor="#94a3b8"
              value={form.phoneNumber}
              onChangeText={v => set('phoneNumber', v)}
              keyboardType="phone-pad"
              autoCorrect={false}
            />
          </View>

          <Text style={styles.label}>Password</Text>
          <View style={[styles.inputRow, hasError('password') && styles.inputRowError]}>
            <Ionicons name="lock-closed-outline" size={18} color="#94a3b8" />
            <TextInput
              style={styles.input}
              placeholder="Enter password"
              placeholderTextColor="#94a3b8"
              value={form.password}
              onChangeText={v => set('password', v)}
              onBlur={() => touch('password')}
              secureTextEntry={!showPassword}
              autoCorrect={false}
            />
            <TouchableOpacity onPress={() => setShowPassword(!showPassword)} hitSlop={10}>
              <Ionicons name={showPassword ? 'eye-outline' : 'eye-off-outline'} size={18} color="#94a3b8" />
            </TouchableOpacity>
          </View>
          {hasError('password') && <Text style={styles.fieldError}>{getError('password')}</Text>}

          <Text style={styles.label}>Confirm Password</Text>
          <View style={[styles.inputRow, hasError('confirmPassword') && styles.inputRowError]}>
            <Ionicons name="lock-closed-outline" size={18} color="#94a3b8" />
            <TextInput
              style={styles.input}
              placeholder="Re-enter password"
              placeholderTextColor="#94a3b8"
              value={form.confirmPassword}
              onChangeText={v => set('confirmPassword', v)}
              onBlur={() => touch('confirmPassword')}
              secureTextEntry={!showPassword}
              autoCorrect={false}
            />
          </View>
          {hasError('confirmPassword') && form.confirmPassword.length > 0 && (
            <Text style={styles.fieldError}>{getError('confirmPassword')}</Text>
          )}

          <TouchableOpacity
            style={[styles.primaryBtn, isLoading && styles.btnOff]}
            onPress={handleRegister}
            disabled={isLoading}
            activeOpacity={0.85}
          >
            {isLoading
              ? <ActivityIndicator color="#fff" />
              : <Text style={styles.primaryBtnText}>Create Account</Text>}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.secondaryBtn}
            onPress={() => { dispatch(clearError()); navigation.navigate('Login'); }}
            activeOpacity={0.8}
          >
            <Text style={styles.secondaryBtnText}>Already have an account? Sign In</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#f5f6f8' },

  header: {
    backgroundColor: RED,
    elevation: 6,
    shadowColor: '#c0392b',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    paddingBottom: 16,
    paddingHorizontal: 16,
  },
  hdrRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 16 },
  hdrTextWrap: { flex: 1, alignItems: 'center' },
  hdrTitle: { fontSize: 18, fontWeight: '900', color: '#fff', letterSpacing: 0.5 },
  hdrSub: { fontSize: 12, color: 'rgba(255,255,255,0.75)', marginTop: 2, fontStyle: 'italic', textAlign: 'center' },

  scroll: { flexGrow: 1, padding: 16, paddingTop: 20 },

  card: {
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 20,
    borderWidth: 1,
    borderColor: BORDER,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  iconBadge: {
    width: 44, height: 44, borderRadius: 12, backgroundColor: '#fdecea',
    justifyContent: 'center', alignItems: 'center', marginBottom: 14,
  },
  cardTitle: { fontSize: 20, fontWeight: '900', color: DARK, marginBottom: 2 },
  cardSub: { fontSize: 13, color: '#64748b', marginBottom: 18 },

  errorBox: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: '#fdecea', padding: 12, borderRadius: 10, marginBottom: 14,
    borderLeftWidth: 4, borderLeftColor: RED,
  },
  errorText: { color: '#b91c1c', fontSize: 13, flex: 1 },

  label: { fontSize: 12, fontWeight: '800', color: '#334155', textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 6 },
  inputRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: '#f8fafc', borderRadius: 10, marginBottom: 12,
    paddingHorizontal: 12, borderWidth: 1, borderColor: '#cbd5e1',
  },
  inputRowError: { borderColor: RED },
  input: { flex: 1, paddingVertical: 12, fontSize: 14, color: DARK },

  fieldError: { fontSize: 11.5, color: RED, marginTop: -6, marginBottom: 10, paddingLeft: 4 },

  primaryBtn: {
    backgroundColor: RED, borderRadius: 10, paddingVertical: 14,
    alignItems: 'center', justifyContent: 'center', marginTop: 6,
  },
  primaryBtnText: { color: '#fff', fontSize: 14, fontWeight: '800' },
  btnOff: { opacity: 0.6 },

  secondaryBtn: {
    borderRadius: 10, paddingVertical: 13, alignItems: 'center',
    borderWidth: 1, borderColor: '#cbd5e1', marginTop: 10, backgroundColor: '#fff',
  },
  secondaryBtnText: { fontSize: 13.5, fontWeight: '700', color: '#64748b' },
});