import React, { useEffect } from 'react';
import { View, Text, StyleSheet, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '../src/context/AuthContext';

export default function Index() {
  const { user, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading) {
      if (user) {
        router.replace('/(tabs)/chat');
      } else {
        router.replace('/(auth)/login');
      }
    }
  }, [user, isLoading]);

  return (
    <View style={styles.container}>
      {/* Background App Name */}
      <Text style={styles.backgroundText}>AwoKen</Text>
      <Text style={styles.backgroundText2}>AwoKen</Text>
      
      {/* Main Content */}
      <Text style={styles.logo}>AwoKen</Text>
      <Text style={styles.subtitle}>Ultimate AI Chat Experience</Text>
      <ActivityIndicator size="large" color="#39ff14" style={styles.loader} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0f0f0f',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  backgroundText: {
    position: 'absolute',
    fontSize: 120,
    fontWeight: 'bold',
    color: 'rgba(57, 255, 20, 0.03)',
    top: '15%',
    transform: [{ rotate: '-15deg' }],
  },
  backgroundText2: {
    position: 'absolute',
    fontSize: 120,
    fontWeight: 'bold',
    color: 'rgba(57, 255, 20, 0.03)',
    bottom: '15%',
    transform: [{ rotate: '-15deg' }],
  },
  logo: {
    fontSize: 52,
    fontWeight: 'bold',
    color: '#39ff14',
    marginBottom: 8,
    textShadowColor: '#39ff14',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 20,
    letterSpacing: 2,
  },
  subtitle: {
    fontSize: 16,
    color: '#888',
    marginBottom: 32,
  },
  loader: {
    marginTop: 20,
  },
});
