import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { paymentsAPI } from '../src/services/api';
import { useAuth } from '../src/context/AuthContext';

export default function PaymentSuccessScreen() {
  const { session_id } = useLocalSearchParams<{ session_id: string }>();
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [tier, setTier] = useState<string | null>(null);
  const { refreshUser } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (session_id) {
      pollPaymentStatus(session_id);
    } else {
      setStatus('error');
    }
  }, [session_id]);

  const pollPaymentStatus = async (sessionId: string, attempts = 0) => {
    const maxAttempts = 10;
    const pollInterval = 2000;

    if (attempts >= maxAttempts) {
      setStatus('error');
      return;
    }

    try {
      const response = await paymentsAPI.getStatus(sessionId);
      
      if (response.data.payment_status === 'paid') {
        setStatus('success');
        setTier(response.data.tier);
        await refreshUser();
        
        // Redirect to chat after 3 seconds
        setTimeout(() => {
          router.replace('/(tabs)/chat');
        }, 3000);
        return;
      } else if (response.data.status === 'expired') {
        setStatus('error');
        return;
      }

      // Continue polling
      setTimeout(() => pollPaymentStatus(sessionId, attempts + 1), pollInterval);
    } catch (error) {
      console.error('Error checking payment status:', error);
      setTimeout(() => pollPaymentStatus(sessionId, attempts + 1), pollInterval);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Background App Name */}
      <Text style={styles.backgroundText}>AwoKen</Text>
      
      <View style={styles.content}>
        {status === 'loading' && (
          <>
            <ActivityIndicator size="large" color="#39ff14" />
            <Text style={styles.title}>Processing Payment...</Text>
            <Text style={styles.subtitle}>Please wait while we confirm your payment</Text>
          </>
        )}

        {status === 'success' && (
          <>
            <View style={styles.successIcon}>
              <Ionicons name="checkmark" size={48} color="#0a0a0a" />
            </View>
            <Text style={styles.title}>Payment Successful!</Text>
            <Text style={styles.subtitle}>
              Welcome to {tier?.charAt(0).toUpperCase()}{tier?.slice(1)} tier!
            </Text>
            <Text style={styles.redirectText}>Redirecting to chat...</Text>
          </>
        )}

        {status === 'error' && (
          <>
            <View style={styles.errorIcon}>
              <Ionicons name="close" size={48} color="#fff" />
            </View>
            <Text style={styles.title}>Payment Failed</Text>
            <Text style={styles.subtitle}>Something went wrong. Please try again.</Text>
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0a0a0a',
  },
  backgroundText: {
    position: 'absolute',
    fontSize: 120,
    fontWeight: '900',
    fontStyle: 'italic',
    color: 'rgba(57, 255, 20, 0.02)',
    top: '30%',
    alignSelf: 'center',
    transform: [{ rotate: '-15deg' }, { skewX: '-5deg' }],
    letterSpacing: 8,
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  successIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#39ff14',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
    shadowColor: '#39ff14',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 20,
    elevation: 10,
  },
  errorIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#ef4444',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  title: {
    fontSize: 28,
    fontWeight: '900',
    fontStyle: 'italic',
    color: '#fff',
    marginBottom: 12,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 16,
    color: '#888',
    textAlign: 'center',
    fontStyle: 'italic',
  },
  redirectText: {
    fontSize: 14,
    color: '#39ff14',
    marginTop: 24,
    fontStyle: 'italic',
  },
});
