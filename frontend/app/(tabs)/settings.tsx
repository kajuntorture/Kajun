import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../src/context/AuthContext';
import { subscriptionAPI } from '../../src/services/api';

interface Tier {
  id: string;
  name: string;
  price: number;
  features: string[];
}

export default function SettingsScreen() {
  const { user, logout, refreshUser } = useAuth();
  const [tiers, setTiers] = useState<Tier[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedTier, setSelectedTier] = useState<string | null>(null);

  useEffect(() => {
    loadTiers();
  }, []);

  const loadTiers = async () => {
    try {
      const response = await subscriptionAPI.getTiers();
      setTiers(response.data.tiers);
    } catch (error) {
      console.error('Failed to load tiers:', error);
    }
  };

  const handleSubscribe = async (tierId: string) => {
    if (tierId === user?.subscription_tier) return;

    setSelectedTier(tierId);
    setIsLoading(true);

    try {
      await subscriptionAPI.update(tierId);
      await refreshUser();
      Alert.alert('Success', `Subscription updated to ${tierId.charAt(0).toUpperCase() + tierId.slice(1)}!`);
    } catch (error) {
      Alert.alert('Error', 'Failed to update subscription');
    } finally {
      setIsLoading(false);
      setSelectedTier(null);
    }
  };

  const handleLogout = () => {
    Alert.alert(
      'Logout',
      'Are you sure you want to logout?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Logout',
          style: 'destructive',
          onPress: logout,
        },
      ]
    );
  };

  const getTierBadgeColor = (tierId: string) => {
    const colors: Record<string, string> = {
      free: '#666',
      basic: '#39ff14',
      pro: '#ff1493',
    };
    return colors[tierId] || '#666';
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Background App Name */}
      <Text style={styles.backgroundText}>AwoKen</Text>
      
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Settings</Text>
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {/* Profile Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Profile</Text>
          <View style={styles.profileCard}>
            <View style={styles.profileAvatar}>
              <Text style={styles.profileInitial}>
                {user?.name?.charAt(0).toUpperCase() || 'U'}
              </Text>
            </View>
            <View style={styles.profileInfo}>
              <Text style={styles.profileName}>{user?.name}</Text>
              <Text style={styles.profileEmail}>{user?.email}</Text>
              <View style={[styles.tierBadge, { backgroundColor: getTierBadgeColor(user?.subscription_tier || 'free') }]}>
                <Text style={styles.tierBadgeText}>
                  {user?.subscription_tier?.toUpperCase()}
                </Text>
              </View>
            </View>
          </View>
        </View>

        {/* Usage Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Today's Usage</Text>
          <View style={styles.usageCard}>
            <View style={styles.usageItem}>
              <Ionicons name="chatbubbles" size={24} color="#39ff14" />
              <View style={styles.usageInfo}>
                <Text style={styles.usageValue}>{user?.messages_today || 0}</Text>
                <Text style={styles.usageLabel}>Messages sent</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Subscription Plans */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Subscription Plans</Text>
          {tiers.map((tier) => (
            <View
              key={tier.id}
              style={[
                styles.tierCard,
                user?.subscription_tier === tier.id && styles.tierCardActive,
              ]}
            >
              <View style={styles.tierHeader}>
                <View>
                  <Text style={styles.tierName}>{tier.name}</Text>
                  <Text style={styles.tierPrice}>
                    {tier.price === 0 ? 'Free' : `$${tier.price}/month`}
                  </Text>
                </View>
                {user?.subscription_tier === tier.id && (
                  <View style={styles.currentBadge}>
                    <Text style={styles.currentBadgeText}>Current</Text>
                  </View>
                )}
              </View>
              <View style={styles.tierFeatures}>
                {tier.features.map((feature, index) => (
                  <View key={index} style={styles.featureItem}>
                    <Ionicons name="checkmark-circle" size={16} color="#39ff14" />
                    <Text style={styles.featureText}>{feature}</Text>
                  </View>
                ))}
              </View>
              {user?.subscription_tier !== tier.id && (
                <TouchableOpacity
                  style={[
                    styles.subscribeButton,
                    tier.id === 'pro' && styles.subscribeButtonPro,
                  ]}
                  onPress={() => handleSubscribe(tier.id)}
                  disabled={isLoading}
                >
                  {isLoading && selectedTier === tier.id ? (
                    <ActivityIndicator color="#0f0f0f" size="small" />
                  ) : (
                    <Text style={styles.subscribeButtonText}>
                      {tier.price === 0 ? 'Switch to Free' : `Upgrade to ${tier.name}`}
                    </Text>
                  )}
                </TouchableOpacity>
              )}
            </View>
          ))}
        </View>

        {/* Actions */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Account</Text>
          <TouchableOpacity style={styles.actionItem} onPress={handleLogout}>
            <Ionicons name="log-out-outline" size={22} color="#ef4444" />
            <Text style={styles.actionTextDanger}>Logout</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerLogo}>AwoKen</Text>
          <Text style={styles.footerText}>v1.0</Text>
          <Text style={styles.footerSubtext}>Powered by GPT, Claude & Gemini</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0f0f0f',
    overflow: 'hidden',
  },
  backgroundText: {
    position: 'absolute',
    fontSize: 120,
    fontWeight: 'bold',
    color: 'rgba(57, 255, 20, 0.02)',
    top: '40%',
    alignSelf: 'center',
    transform: [{ rotate: '-15deg' }],
    zIndex: 0,
  },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#1a1a1a',
    zIndex: 1,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#fff',
  },
  content: {
    flex: 1,
    zIndex: 1,
  },
  section: {
    padding: 16,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#39ff14',
    marginBottom: 12,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1a1a1a',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(57, 255, 20, 0.1)',
  },
  profileAvatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#39ff14',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 16,
  },
  profileInitial: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#0f0f0f',
  },
  profileInfo: {
    flex: 1,
  },
  profileName: {
    fontSize: 18,
    fontWeight: '600',
    color: '#fff',
    marginBottom: 4,
  },
  profileEmail: {
    fontSize: 14,
    color: '#888',
    marginBottom: 8,
  },
  tierBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  tierBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0f0f0f',
  },
  usageCard: {
    backgroundColor: '#1a1a1a',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(57, 255, 20, 0.1)',
  },
  usageItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  usageInfo: {
    marginLeft: 16,
  },
  usageValue: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#39ff14',
  },
  usageLabel: {
    fontSize: 13,
    color: '#666',
  },
  tierCard: {
    backgroundColor: '#1a1a1a',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#2a2a2a',
  },
  tierCardActive: {
    borderColor: '#39ff14',
  },
  tierHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  tierName: {
    fontSize: 18,
    fontWeight: '600',
    color: '#fff',
    marginBottom: 4,
  },
  tierPrice: {
    fontSize: 14,
    color: '#39ff14',
    fontWeight: '500',
  },
  currentBadge: {
    backgroundColor: '#39ff14',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  currentBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0f0f0f',
  },
  tierFeatures: {
    marginBottom: 16,
  },
  featureItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  featureText: {
    fontSize: 14,
    color: '#ccc',
    marginLeft: 8,
  },
  subscribeButton: {
    backgroundColor: '#39ff14',
    borderRadius: 8,
    padding: 12,
    alignItems: 'center',
  },
  subscribeButtonPro: {
    backgroundColor: '#ff1493',
  },
  subscribeButtonText: {
    color: '#0f0f0f',
    fontSize: 14,
    fontWeight: '600',
  },
  actionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1a1a1a',
    borderRadius: 12,
    padding: 16,
  },
  actionTextDanger: {
    fontSize: 16,
    color: '#ef4444',
    marginLeft: 12,
    fontWeight: '500',
  },
  footer: {
    alignItems: 'center',
    padding: 32,
  },
  footerLogo: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#39ff14',
    textShadowColor: '#39ff14',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 15,
    letterSpacing: 1,
    marginBottom: 4,
  },
  footerText: {
    fontSize: 14,
    color: '#666',
    marginBottom: 4,
  },
  footerSubtext: {
    fontSize: 12,
    color: '#444',
  },
});
