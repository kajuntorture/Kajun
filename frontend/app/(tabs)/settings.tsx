import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  ActivityIndicator,
  Linking,
  Platform,
  Image,
  ImageBackground,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../src/context/AuthContext';
import { subscriptionAPI, paymentsAPI } from '../../src/services/api';

interface Tier {
  id: string;
  name: string;
  price: number;
  features: string[];
  limitations?: string[];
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

    // For free tier, just downgrade
    if (tierId === 'free') {
      Alert.alert(
        'Downgrade to Free',
        'Are you sure you want to downgrade? You will lose access to premium features.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Downgrade',
            style: 'destructive',
            onPress: async () => {
              setIsLoading(true);
              try {
                await subscriptionAPI.update('free');
                await refreshUser();
                Alert.alert('Success', 'Downgraded to Free tier');
              } catch (error) {
                Alert.alert('Error', 'Failed to update subscription');
              } finally {
                setIsLoading(false);
              }
            },
          },
        ]
      );
      return;
    }

    // For paid tiers, use Stripe checkout
    setSelectedTier(tierId);
    setIsLoading(true);

    try {
      // Get origin URL dynamically - no hardcoded fallback for production safety
      const originUrl = Platform.OS === 'web'
        ? window.location.origin
        : process.env.EXPO_PUBLIC_BACKEND_URL;

      const response = await paymentsAPI.createCheckout(tierId, originUrl);
      
      if (response.data.url) {
        // Open Stripe checkout
        if (Platform.OS === 'web') {
          window.location.href = response.data.url;
        } else {
          await Linking.openURL(response.data.url);
        }
      }
    } catch (error: any) {
      const message = error.response?.data?.detail || 'Failed to create checkout session';
      Alert.alert('Error', message);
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
      free: '#555',
      basic: '#39ff14',
      pro: '#ff1493',
    };
    return colors[tierId] || '#555';
  };

  const getMessageLimit = () => {
    const limits: Record<string, string> = { free: '5', basic: '100', pro: 'Unlimited' };
    return limits[user?.subscription_tier || 'free'];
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
          <Text style={styles.sectionTitle}>PROFILE</Text>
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
          <Text style={styles.sectionTitle}>TODAY'S USAGE</Text>
          <View style={styles.usageCard}>
            <View style={styles.usageItem}>
              <Ionicons name="chatbubbles" size={24} color="#39ff14" />
              <View style={styles.usageInfo}>
                <Text style={styles.usageValue}>
                  {user?.messages_today || 0} / {getMessageLimit()}
                </Text>
                <Text style={styles.usageLabel}>Messages sent today</Text>
              </View>
            </View>
            {user?.subscription_tier === 'free' && (
              <View style={styles.upgradePrompt}>
                <Ionicons name="warning" size={16} color="#f59e0b" />
                <Text style={styles.upgradePromptText}>Upgrade for more messages!</Text>
              </View>
            )}
          </View>
        </View>

        {/* Subscription Plans */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>SUBSCRIPTION PLANS</Text>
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
                    <Text style={styles.currentBadgeText}>CURRENT</Text>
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
                {tier.limitations && tier.limitations.map((limitation, index) => (
                  <View key={`lim-${index}`} style={styles.featureItem}>
                    <Ionicons name="close-circle" size={16} color="#ef4444" />
                    <Text style={styles.limitationText}>{limitation}</Text>
                  </View>
                ))}
              </View>
              {user?.subscription_tier !== tier.id && (
                <TouchableOpacity
                  style={[
                    styles.subscribeButton,
                    tier.id === 'pro' && styles.subscribeButtonPro,
                    tier.id === 'free' && styles.subscribeButtonFree,
                  ]}
                  onPress={() => handleSubscribe(tier.id)}
                  disabled={isLoading}
                >
                  {isLoading && selectedTier === tier.id ? (
                    <ActivityIndicator color="#0a0a0a" size="small" />
                  ) : (
                    <Text style={[
                      styles.subscribeButtonText,
                      tier.id === 'free' && styles.subscribeButtonTextFree,
                    ]}>
                      {tier.price === 0 ? 'DOWNGRADE' : `UPGRADE TO ${tier.name.toUpperCase()}`}
                    </Text>
                  )}
                </TouchableOpacity>
              )}
            </View>
          ))}
        </View>

        {/* Actions */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>ACCOUNT</Text>
          <TouchableOpacity style={styles.actionItem} onPress={handleLogout}>
            <Ionicons name="log-out-outline" size={22} color="#ef4444" />
            <Text style={styles.actionTextDanger}>Logout</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.footer}>
          <View style={styles.footerLogoContainer} />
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
    backgroundColor: '#0a0a0a',
    overflow: 'hidden',
  },
  backgroundText: {
    position: 'absolute',
    fontSize: 120,
    fontWeight: '900',
    fontStyle: 'italic',
    color: 'rgba(57, 255, 20, 0.02)',
    top: '40%',
    alignSelf: 'center',
    transform: [{ rotate: '-15deg' }, { skewX: '-5deg' }],
    letterSpacing: 8,
    zIndex: 0,
  },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#151515',
    zIndex: 1,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: '700',
    fontStyle: 'italic',
    color: '#fff',
    letterSpacing: 1,
  },
  content: {
    flex: 1,
    zIndex: 1,
  },
  section: {
    padding: 16,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    fontStyle: 'italic',
    color: '#39ff14',
    marginBottom: 12,
    letterSpacing: 2,
  },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#111',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#1a1a1a',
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
    fontWeight: '900',
    fontStyle: 'italic',
    color: '#0a0a0a',
  },
  profileInfo: {
    flex: 1,
  },
  profileName: {
    fontSize: 18,
    fontWeight: '700',
    fontStyle: 'italic',
    color: '#fff',
    marginBottom: 4,
  },
  profileEmail: {
    fontSize: 13,
    color: '#666',
    marginBottom: 8,
    fontStyle: 'italic',
  },
  tierBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  tierBadgeText: {
    fontSize: 10,
    fontWeight: '900',
    fontStyle: 'italic',
    color: '#0a0a0a',
    letterSpacing: 1,
  },
  usageCard: {
    backgroundColor: '#111',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#1a1a1a',
  },
  usageItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  usageInfo: {
    marginLeft: 16,
  },
  usageValue: {
    fontSize: 22,
    fontWeight: '900',
    fontStyle: 'italic',
    color: '#39ff14',
  },
  usageLabel: {
    fontSize: 12,
    color: '#555',
    fontStyle: 'italic',
  },
  upgradePrompt: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#1a1a1a',
    gap: 8,
  },
  upgradePromptText: {
    color: '#f59e0b',
    fontSize: 12,
    fontStyle: 'italic',
  },
  tierCard: {
    backgroundColor: '#111',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#1a1a1a',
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
    fontWeight: '700',
    fontStyle: 'italic',
    color: '#fff',
    marginBottom: 4,
  },
  tierPrice: {
    fontSize: 14,
    color: '#39ff14',
    fontWeight: '600',
    fontStyle: 'italic',
  },
  currentBadge: {
    backgroundColor: '#39ff14',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  currentBadgeText: {
    fontSize: 10,
    fontWeight: '900',
    fontStyle: 'italic',
    color: '#0a0a0a',
    letterSpacing: 1,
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
    fontSize: 13,
    color: '#bbb',
    marginLeft: 8,
    fontStyle: 'italic',
  },
  limitationText: {
    fontSize: 13,
    color: '#666',
    marginLeft: 8,
    fontStyle: 'italic',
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
  subscribeButtonFree: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: '#555',
  },
  subscribeButtonText: {
    color: '#0a0a0a',
    fontSize: 13,
    fontWeight: '900',
    fontStyle: 'italic',
    letterSpacing: 1,
  },
  subscribeButtonTextFree: {
    color: '#666',
  },
  actionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#111',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#1a1a1a',
  },
  actionTextDanger: {
    fontSize: 16,
    color: '#ef4444',
    marginLeft: 12,
    fontWeight: '600',
    fontStyle: 'italic',
  },
  footer: {
    alignItems: 'center',
    padding: 32,
  },
  footerLogoContainer: {
    width: 50,
    height: 50,
    borderRadius: 15,
    backgroundColor: 'transparent',
    borderWidth: 2,
    borderColor: '#39ff14',
    marginBottom: 12,
    shadowColor: '#39ff14',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 3,
  },
  footerLogo: {
    fontSize: 24,
    fontWeight: '900',
    fontStyle: 'italic',
    color: '#39ff14',
    textShadowColor: '#39ff14',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 15,
    letterSpacing: 2,
    marginBottom: 4,
    transform: [{ skewX: '-5deg' }],
  },
  footerText: {
    fontSize: 12,
    color: '#555',
    marginBottom: 4,
    fontStyle: 'italic',
  },
  footerSubtext: {
    fontSize: 11,
    color: '#333',
    fontStyle: 'italic',
  },
});
