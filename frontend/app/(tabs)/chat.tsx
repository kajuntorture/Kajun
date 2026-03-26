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
}

interface Persona {
  id: string;
  name: string;
  system_prompt: string;
  avatar_color: string;
}

const MODEL_ICONS: Record<string, string> = {
  openai: 'logo-electron',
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
  const [selectedModel, setSelectedModel] = useState('gpt-5.2');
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

  const renderMessage = ({ item }: { item: Message }) => (
    <View style={[styles.messageContainer, item.role === 'user' ? styles.userMessage : styles.assistantMessage]}>
      {item.role === 'assistant' && (
        <View style={[styles.avatar, { backgroundColor: selectedPersona?.avatar_color || '#6366f1' }]}>
          <Ionicons name={getModelIcon(item.model) as any} size={16} color="#fff" />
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

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.headerTitle}>AI Studio</Text>
          <Text style={styles.headerSubtitle}>
            {user?.messages_today || 0} messages today
          </Text>
        </View>
        <TouchableOpacity style={styles.newChatButton} onPress={clearChat}>
          <Ionicons name="add" size={24} color="#6366f1" />
        </TouchableOpacity>
      </View>

      {/* Model & Persona Selector */}
      <View style={styles.selectorRow}>
        <TouchableOpacity
          style={styles.selectorButton}
          onPress={() => setShowModelPicker(!showModelPicker)}
        >
          <Ionicons name={getModelIcon(selectedModel) as any} size={16} color="#6366f1" />
          <Text style={styles.selectorText}>{selectedModelData?.name || selectedModel}</Text>
          <Ionicons name="chevron-down" size={16} color="#666" />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.selectorButton}
          onPress={() => setShowPersonaPicker(!showPersonaPicker)}
        >
          <View style={[styles.personaDot, { backgroundColor: selectedPersona?.avatar_color || '#6366f1' }]} />
          <Text style={styles.selectorText}>{selectedPersona?.name || 'Default'}</Text>
          <Ionicons name="chevron-down" size={16} color="#666" />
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
                  Alert.alert('Upgrade Required', 'This model requires a higher subscription tier.');
                }
              }}
            >
              <Ionicons name={MODEL_ICONS[model.provider] as any} size={18} color={model.available ? '#6366f1' : '#444'} />
              <Text style={[styles.dropdownText, !model.available && styles.dropdownTextDisabled]}>
                {model.name}
              </Text>
              {!model.available && <Ionicons name="lock-closed" size={14} color="#666" />}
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
            <Ionicons name="chatbubbles-outline" size={64} color="#333" />
            <Text style={styles.emptyTitle}>Start a conversation</Text>
            <Text style={styles.emptySubtitle}>Ask anything to get started</Text>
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
            placeholderTextColor="#666"
            value={input}
            onChangeText={setInput}
            multiline
            maxLength={4000}
          />
          <TouchableOpacity
            style={[styles.sendButton, (!input.trim() || isLoading) && styles.sendButtonDisabled]}
            onPress={sendMessage}
            disabled={!input.trim() || isLoading}
          >
            {isLoading ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <Ionicons name="send" size={20} color="#fff" />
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
    backgroundColor: '#0f0f0f',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#1a1a1a',
  },
  headerLeft: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#fff',
  },
  headerSubtitle: {
    fontSize: 12,
    color: '#666',
    marginTop: 2,
  },
  newChatButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#1a1a1a',
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectorRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
  },
  selectorButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1a1a1a',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    gap: 8,
  },
  selectorText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '500',
  },
  personaDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  dropdown: {
    backgroundColor: '#1a1a1a',
    marginHorizontal: 16,
    borderRadius: 12,
    padding: 8,
    marginBottom: 8,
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
  dropdownText: {
    color: '#fff',
    fontSize: 14,
    flex: 1,
  },
  dropdownTextDisabled: {
    color: '#666',
  },
  chatContainer: {
    flex: 1,
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#fff',
    marginTop: 16,
  },
  emptySubtitle: {
    fontSize: 14,
    color: '#666',
    marginTop: 8,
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
    backgroundColor: '#6366f1',
    borderBottomRightRadius: 4,
  },
  assistantBubble: {
    backgroundColor: '#1a1a1a',
    borderBottomLeftRadius: 4,
  },
  messageText: {
    fontSize: 15,
    lineHeight: 22,
  },
  userText: {
    color: '#fff',
  },
  assistantText: {
    color: '#e0e0e0',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 16,
    paddingVertical: 12,
    paddingBottom: 24,
    backgroundColor: '#0f0f0f',
    borderTopWidth: 1,
    borderTopColor: '#1a1a1a',
  },
  input: {
    flex: 1,
    backgroundColor: '#1a1a1a',
    borderRadius: 24,
    paddingHorizontal: 16,
    paddingVertical: 12,
    paddingTop: 12,
    color: '#fff',
    fontSize: 15,
    maxHeight: 120,
    marginRight: 12,
  },
  sendButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#6366f1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendButtonDisabled: {
    backgroundColor: '#333',
  },
});
