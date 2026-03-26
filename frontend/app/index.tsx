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
      <View style={styles.logoContainer}>
        {/* Empty spooky container */}
      </View>
      <Text style={styles.logo}>AwoKen</Text>
      <Text style={styles.subtitle}>Ultimate AI Chat Experience</Text>
      <ActivityIndicator size="large" color="#39ff14" style={styles.loader} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0a0a0a',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  backgroundText: {
    position: 'absolute',
    fontSize: 120,
    fontWeight: '900',
    fontStyle: 'italic',
    color: 'rgba(57, 255, 20, 0.03)',
    top: '15%',
    transform: [{ rotate: '-15deg' }, { skewX: '-5deg' }],
    letterSpacing: 8,
  },
  backgroundText2: {
    position: 'absolute',
    fontSize: 120,
    fontWeight: '900',
    fontStyle: 'italic',
    color: 'rgba(57, 255, 20, 0.03)',
    bottom: '15%',
    transform: [{ rotate: '-15deg' }, { skewX: '-5deg' }],
    letterSpacing: 8,
  },
  logoContainer: {
    width: 100,
    height: 100,
    borderRadius: 30,
    backgroundColor: 'transparent',
    borderWidth: 3,
    borderColor: '#39ff14',
    marginBottom: 24,
    shadowColor: '#39ff14',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 20,
    elevation: 10,
  },
  logo: {
    fontSize: 56,
    fontWeight: '900',
    fontStyle: 'italic',
    color: '#39ff14',
    marginBottom: 8,
    textShadowColor: '#39ff14',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 30,
    letterSpacing: 4,
    transform: [{ skewX: '-5deg' }],
  },
  subtitle: {
    fontSize: 14,
    color: '#666',
    marginBottom: 32,
    fontStyle: 'italic',
    letterSpacing: 2,
  },
  loader: {
    marginTop: 20,
  },
});
