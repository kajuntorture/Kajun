import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  FlatList,
  Alert,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { conversationsAPI } from '../../src/services/api';
import { useAuth } from '../../src/context/AuthContext';

interface Conversation {
  id: string;
  title: string;
  model: string;
  last_message: string | null;
  created_at: string;
  updated_at: string;
}

const MODEL_ICONS: Record<string, string> = {
  'gpt': 'flash',
  'claude': 'sparkles',
  'gemini': 'diamond',
};

export default function HistoryScreen() {
  const { user } = useAuth();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const router = useRouter();

  useEffect(() => {
    loadConversations();
  }, []);

  const loadConversations = async (refresh = false) => {
    if (refresh) setIsRefreshing(true);
    else setIsLoading(true);

    try {
      const response = await conversationsAPI.getAll();
      setConversations(response.data);
    } catch (error) {
      console.error('Failed to load conversations:', error);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  const deleteConversation = async (id: string) => {
    Alert.alert(
      'Delete Conversation',
      'Are you sure you want to delete this conversation?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await conversationsAPI.delete(id);
              setConversations(prev => prev.filter(c => c.id !== id));
            } catch (error) {
              Alert.alert('Error', 'Failed to delete conversation');
            }
          },
        },
      ]
    );
  };

  const getModelIcon = (model: string) => {
    if (model.includes('gpt')) return MODEL_ICONS['gpt'];
    if (model.includes('claude')) return MODEL_ICONS['claude'];
    if (model.includes('gemini')) return MODEL_ICONS['gemini'];
    return 'sparkles';
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));

    if (days === 0) return 'Today';
    if (days === 1) return 'Yesterday';
    if (days < 7) return `${days} days ago`;
    return date.toLocaleDateString();
  };

  const openConversation = (conversation: Conversation) => {
    router.push({
      pathname: '/chat/[id]',
      params: { id: conversation.id, model: conversation.model },
    });
  };

  const renderConversation = ({ item }: { item: Conversation }) => (
    <TouchableOpacity
      style={styles.conversationCard}
      onPress={() => openConversation(item)}
      onLongPress={() => deleteConversation(item.id)}
    >
      <View style={styles.conversationIcon}>
        <Ionicons name={getModelIcon(item.model) as any} size={20} color="#39ff14" />
      </View>
      <View style={styles.conversationContent}>
        <Text style={styles.conversationTitle} numberOfLines={1}>
          {item.title || 'New Chat'}
        </Text>
        <Text style={styles.conversationPreview} numberOfLines={1}>
          {item.last_message || 'No messages yet'}
        </Text>
        <Text style={styles.conversationDate}>{formatDate(item.updated_at)}</Text>
      </View>
      <TouchableOpacity
        style={styles.deleteButton}
        onPress={() => deleteConversation(item.id)}
      >
        <Ionicons name="trash-outline" size={18} color="#555" />
      </TouchableOpacity>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Background App Name */}
      <Text style={styles.backgroundText}>AwoKen</Text>
      
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Chat History</Text>
        <TouchableOpacity onPress={() => loadConversations(true)}>
          <Ionicons name="refresh" size={24} color="#39ff14" />
        </TouchableOpacity>
      </View>

      {/* Free tier warning */}
      {user?.subscription_tier === 'free' && (
        <View style={styles.freeTierWarning}>
          <Ionicons name="warning" size={16} color="#f59e0b" />
          <Text style={styles.freeTierText}>Free tier: Only last 3 conversations saved</Text>
        </View>
      )}

      {isLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#39ff14" />
        </View>
      ) : conversations.length === 0 ? (
        <View style={styles.emptyState}>
          <View style={styles.emptyLogoContainer} />
          <Text style={styles.emptyLogo}>AwoKen</Text>
          <Text style={styles.emptyTitle}>No conversations yet</Text>
          <Text style={styles.emptySubtitle}>Start chatting to see your history here</Text>
        </View>
      ) : (
        <FlatList
          data={conversations}
          renderItem={renderConversation}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={() => loadConversations(true)}
              tintColor="#39ff14"
            />
          }
          showsVerticalScrollIndicator={false}
        />
      )}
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
    top: '35%',
    alignSelf: 'center',
    transform: [{ rotate: '-15deg' }, { skewX: '-5deg' }],
    letterSpacing: 8,
    zIndex: 0,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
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
  freeTierWarning: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 8,
  },
  freeTierText: {
    color: '#f59e0b',
    fontSize: 12,
    fontStyle: 'italic',
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    zIndex: 1,
  },
  emptyLogoContainer: {
    width: 70,
    height: 70,
    borderRadius: 20,
    backgroundColor: 'transparent',
    borderWidth: 2,
    borderColor: '#39ff14',
    marginBottom: 16,
    shadowColor: '#39ff14',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
    elevation: 5,
  },
  emptyLogo: {
    fontSize: 36,
    fontWeight: '900',
    fontStyle: 'italic',
    color: '#39ff14',
    textShadowColor: '#39ff14',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 20,
    letterSpacing: 3,
    marginBottom: 16,
    transform: [{ skewX: '-5deg' }],
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '600',
    fontStyle: 'italic',
    color: '#fff',
  },
  emptySubtitle: {
    fontSize: 13,
    color: '#555',
    marginTop: 8,
    textAlign: 'center',
    fontStyle: 'italic',
  },
  listContent: {
    padding: 16,
    zIndex: 1,
  },
  conversationCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#111',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#1a1a1a',
  },
  conversationIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: 'rgba(57, 255, 20, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  conversationContent: {
    flex: 1,
  },
  conversationTitle: {
    fontSize: 15,
    fontWeight: '600',
    fontStyle: 'italic',
    color: '#fff',
    marginBottom: 4,
  },
  conversationPreview: {
    fontSize: 12,
    color: '#666',
    marginBottom: 4,
    fontStyle: 'italic',
  },
  conversationDate: {
    fontSize: 10,
    color: '#39ff14',
    fontStyle: 'italic',
  },
  deleteButton: {
    padding: 8,
  },
});
