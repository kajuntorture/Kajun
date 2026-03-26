import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../src/context/AuthContext';
import { conversationsAPI, chatAPI, personasAPI, subscriptionAPI } from '../../src/services/api';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  model: string;
  created_at: string;
}

interface Model {
  id: string;
  name: string;
  provider: string;
  available: boolean;
  description?: string;
}

interface Persona {
  id: string;
  name: string;
  system_prompt: string;
  avatar_color: string;
}

const MODEL_ICONS: Record<string, string> = {
  openai: 'flash',
  anthropic: 'sparkles',
  gemini: 'diamond',
};

export default function ChatScreen() {
  const { user, refreshUser } = useAuth();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [models, setModels] = useState<Model[]>([]);
  const [selectedModel, setSelectedModel] = useState('gpt-5-nano');
  const [showModelPicker, setShowModelPicker] = useState(false);
  const [personas, setPersonas] = useState<Persona[]>([]);
  const [selectedPersona, setSelectedPersona] = useState<Persona | null>(null);
  const [showPersonaPicker, setShowPersonaPicker] = useState(false);
  const flatListRef = useRef<FlatList>(null);

  useEffect(() => {
    loadModels();
    loadPersonas();
  }, []);

  const loadModels = async () => {
    try {
      const response = await subscriptionAPI.getModels();
      setModels(response.data.models);
      // Set default model based on user's tier
      const availableModels = response.data.models.filter((m: Model) => m.available);
      if (availableModels.length > 0) {
        setSelectedModel(availableModels[0].id);
      }
    } catch (error) {
      console.error('Failed to load models:', error);
    }
  };

  const loadPersonas = async () => {
    try {
      const response = await personasAPI.getAll();
      setPersonas(response.data);
      if (response.data.length > 0) {
        setSelectedPersona(response.data[0]);
      }
    } catch (error) {
      console.error('Failed to load personas:', error);
    }
  };

  const startNewConversation = async () => {
    try {
      const response = await conversationsAPI.create('New Chat', selectedModel, selectedPersona?.id);
      setConversationId(response.data.id);
      return response.data.id;
    } catch (error) {
      console.error('Failed to create conversation:', error);
      throw error;
    }
  };

  const sendMessage = async () => {
    if (!input.trim() || isLoading) return;

    const messageText = input.trim();
    setInput('');
    setIsLoading(true);

    try {
      let currentConversationId = conversationId;
      if (!currentConversationId) {
        currentConversationId = await startNewConversation();
      }

      // Optimistically add user message
      const tempUserMessage: Message = {
        id: `temp-${Date.now()}`,
        role: 'user',
        content: messageText,
        model: selectedModel,
        created_at: new Date().toISOString(),
      };
      setMessages(prev => [...prev, tempUserMessage]);

      const response = await chatAPI.send(
        currentConversationId!,
        messageText,
        selectedModel,
        selectedPersona?.id
      );

      // Replace temp message and add assistant response
      setMessages(prev => [
        ...prev.slice(0, -1),
        response.data.user_message,
        response.data.assistant_message,
      ]);

      await refreshUser();
    } catch (error: any) {
      const message = error.response?.data?.detail || 'Failed to send message';
      Alert.alert('Error', message);
      // Remove optimistic message on error
      setMessages(prev => prev.slice(0, -1));
    } finally {
      setIsLoading(false);
    }
  };

  const clearChat = () => {
    setMessages([]);
    setConversationId(null);
  };

  const getModelIcon = (modelId: string) => {
    const model = models.find(m => m.id === modelId);
    return MODEL_ICONS[model?.provider || 'openai'] || 'sparkles';
  };

  const getMessageLimit = () => {
    const limits: Record<string, number> = { free: 5, basic: 100, pro: -1 };
    return limits[user?.subscription_tier || 'free'];
  };

  const renderMessage = ({ item }: { item: Message }) => (
    <View style={[styles.messageContainer, item.role === 'user' ? styles.userMessage : styles.assistantMessage]}>
      {item.role === 'assistant' && (
        <View style={[styles.avatar, { backgroundColor: '#39ff14' }]}>
          <Ionicons name={getModelIcon(item.model) as any} size={16} color="#0a0a0a" />
        </View>
      )}
      <View style={[styles.messageBubble, item.role === 'user' ? styles.userBubble : styles.assistantBubble]}>
        <Text style={[styles.messageText, item.role === 'user' ? styles.userText : styles.assistantText]}>
          {item.content}
        </Text>
      </View>
    </View>
  );

  const selectedModelData = models.find(m => m.id === selectedModel);
  const messageLimit = getMessageLimit();

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Background App Name */}
      <Text style={styles.backgroundText}>AwoKen</Text>
      
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.headerTitle}>AwoKen</Text>
          <Text style={styles.headerSubtitle}>
            {user?.messages_today || 0}{messageLimit !== -1 ? `/${messageLimit}` : ''} messages
          </Text>
        </View>
        <TouchableOpacity style={styles.newChatButton} onPress={clearChat}>
          <Ionicons name="add" size={24} color="#39ff14" />
        </TouchableOpacity>
      </View>

      {/* Free tier warning */}
      {user?.subscription_tier === 'free' && (
        <View style={styles.freeTierWarning}>
          <Ionicons name="warning" size={16} color="#f59e0b" />
          <Text style={styles.freeTierText}>Free tier: Limited to 5 msgs/day & basic model</Text>
        </View>
      )}

      {/* Model & Persona Selector */}
      <View style={styles.selectorRow}>
        <TouchableOpacity
          style={styles.selectorButton}
          onPress={() => setShowModelPicker(!showModelPicker)}
        >
          <Ionicons name={getModelIcon(selectedModel) as any} size={16} color="#39ff14" />
          <Text style={styles.selectorText}>{selectedModelData?.name || selectedModel}</Text>
          <Ionicons name="chevron-down" size={16} color="#555" />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.selectorButton}
          onPress={() => setShowPersonaPicker(!showPersonaPicker)}
        >
          <View style={[styles.personaDot, { backgroundColor: selectedPersona?.avatar_color || '#39ff14' }]} />
          <Text style={styles.selectorText}>{selectedPersona?.name || 'Default'}</Text>
          <Ionicons name="chevron-down" size={16} color="#555" />
        </TouchableOpacity>
      </View>

      {/* Model Picker Dropdown */}
      {showModelPicker && (
        <View style={styles.dropdown}>
          {models.map(model => (
            <TouchableOpacity
              key={model.id}
              style={[styles.dropdownItem, !model.available && styles.dropdownItemDisabled]}
              onPress={() => {
                if (model.available) {
                  setSelectedModel(model.id);
                  setShowModelPicker(false);
                } else {
                  Alert.alert('Upgrade Required', `${model.name} requires ${model.tier_required} tier or higher.`);
                }
              }}
            >
              <Ionicons name={MODEL_ICONS[model.provider] as any} size={18} color={model.available ? '#39ff14' : '#333'} />
              <View style={styles.dropdownItemContent}>
                <Text style={[styles.dropdownText, !model.available && styles.dropdownTextDisabled]}>
                  {model.name}
                </Text>
                {model.description && (
                  <Text style={styles.dropdownDescription}>{model.description}</Text>
                )}
              </View>
              {!model.available && <Ionicons name="lock-closed" size={14} color="#555" />}
            </TouchableOpacity>
          ))}
        </View>
      )}

      {/* Persona Picker Dropdown */}
      {showPersonaPicker && (
        <View style={styles.dropdown}>
          {personas.map(persona => (
            <TouchableOpacity
              key={persona.id}
              style={styles.dropdownItem}
              onPress={() => {
                setSelectedPersona(persona);
                setShowPersonaPicker(false);
              }}
            >
              <View style={[styles.personaDot, { backgroundColor: persona.avatar_color }]} />
              <Text style={styles.dropdownText}>{persona.name}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {/* Messages */}
      <KeyboardAvoidingView
        style={styles.chatContainer}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={90}
      >
        {messages.length === 0 ? (
          <View style={styles.emptyState}>
            <View style={styles.emptyLogoContainer} />
            <Text style={styles.emptyLogo}>AwoKen</Text>
            <Text style={styles.emptyTitle}>Start a conversation</Text>
            <Text style={styles.emptySubtitle}>Ask anything to begin your awakening</Text>
          </View>
        ) : (
          <FlatList
            ref={flatListRef}
            data={messages}
            renderItem={renderMessage}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.messagesList}
            onContentSizeChange={() => flatListRef.current?.scrollToEnd()}
            showsVerticalScrollIndicator={false}
          />
        )}

        {/* Input */}
        <View style={styles.inputContainer}>
          <TextInput
            style={styles.input}
            placeholder="Type a message..."
            placeholderTextColor="#444"
            value={input}
            onChangeText={setInput}
            multiline
            maxLength={user?.subscription_tier === 'free' ? 500 : 8000}
          />
          <TouchableOpacity
            style={[styles.sendButton, (!input.trim() || isLoading) && styles.sendButtonDisabled]}
            onPress={sendMessage}
            disabled={!input.trim() || isLoading}
          >
            {isLoading ? (
              <ActivityIndicator color="#0a0a0a" size="small" />
            ) : (
              <Ionicons name="send" size={20} color="#0a0a0a" />
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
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
    fontSize: 150,
    fontWeight: '900',
    fontStyle: 'italic',
    color: 'rgba(57, 255, 20, 0.02)',
    top: '30%',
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
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#151515',
    zIndex: 1,
  },
  headerLeft: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: '900',
    fontStyle: 'italic',
    color: '#39ff14',
    textShadowColor: '#39ff14',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 15,
    letterSpacing: 2,
    transform: [{ skewX: '-5deg' }],
  },
  headerSubtitle: {
    fontSize: 11,
    color: '#555',
    marginTop: 2,
    fontStyle: 'italic',
  },
  newChatButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'transparent',
    borderWidth: 2,
    borderColor: '#39ff14',
    alignItems: 'center',
    justifyContent: 'center',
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
  selectorRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
    zIndex: 1,
  },
  selectorButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#111',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    gap: 8,
    borderWidth: 1,
    borderColor: '#1a1a1a',
  },
  selectorText: {
    color: '#ddd',
    fontSize: 12,
    fontWeight: '500',
    fontStyle: 'italic',
  },
  personaDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  dropdown: {
    backgroundColor: '#111',
    marginHorizontal: 16,
    borderRadius: 12,
    padding: 8,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: 'rgba(57, 255, 20, 0.2)',
    zIndex: 2,
    maxHeight: 300,
  },
  dropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 8,
    gap: 12,
  },
  dropdownItemDisabled: {
    opacity: 0.5,
  },
  dropdownItemContent: {
    flex: 1,
  },
  dropdownText: {
    color: '#fff',
    fontSize: 14,
    fontStyle: 'italic',
  },
  dropdownTextDisabled: {
    color: '#555',
  },
  dropdownDescription: {
    color: '#555',
    fontSize: 11,
    fontStyle: 'italic',
    marginTop: 2,
  },
  chatContainer: {
    flex: 1,
    zIndex: 1,
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  emptyLogoContainer: {
    width: 80,
    height: 80,
    borderRadius: 24,
    backgroundColor: 'transparent',
    borderWidth: 2,
    borderColor: '#39ff14',
    marginBottom: 16,
    shadowColor: '#39ff14',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 15,
    elevation: 5,
  },
  emptyLogo: {
    fontSize: 42,
    fontWeight: '900',
    fontStyle: 'italic',
    color: '#39ff14',
    textShadowColor: '#39ff14',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 25,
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
    fontStyle: 'italic',
  },
  messagesList: {
    padding: 16,
    paddingBottom: 100,
  },
  messageContainer: {
    flexDirection: 'row',
    marginBottom: 16,
    alignItems: 'flex-start',
  },
  userMessage: {
    justifyContent: 'flex-end',
  },
  assistantMessage: {
    justifyContent: 'flex-start',
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  messageBubble: {
    maxWidth: '80%',
    padding: 12,
    borderRadius: 16,
  },
  userBubble: {
    backgroundColor: '#39ff14',
    borderBottomRightRadius: 4,
  },
  assistantBubble: {
    backgroundColor: '#151515',
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    borderColor: 'rgba(57, 255, 20, 0.1)',
  },
  messageText: {
    fontSize: 15,
    lineHeight: 22,
  },
  userText: {
    color: '#0a0a0a',
  },
  assistantText: {
    color: '#ddd',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 16,
    paddingVertical: 12,
    paddingBottom: 24,
    backgroundColor: '#0a0a0a',
    borderTopWidth: 1,
    borderTopColor: '#151515',
  },
  input: {
    flex: 1,
    backgroundColor: '#111',
    borderRadius: 24,
    paddingHorizontal: 16,
    paddingVertical: 12,
    paddingTop: 12,
    color: '#fff',
    fontSize: 15,
    maxHeight: 120,
    marginRight: 12,
    borderWidth: 1,
    borderColor: '#1a1a1a',
    fontStyle: 'italic',
  },
  sendButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#39ff14',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#39ff14',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 10,
    elevation: 5,
  },
  sendButtonDisabled: {
    backgroundColor: '#222',
    shadowOpacity: 0,
  },
});
