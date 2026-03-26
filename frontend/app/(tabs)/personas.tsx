import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  FlatList,
  Alert,
  ActivityIndicator,
  Modal,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { personasAPI, subscriptionAPI } from '../../src/services/api';
import { useAuth } from '../../src/context/AuthContext';

interface Persona {
  id: string;
  user_id: string;
  name: string;
  system_prompt: string;
  model_preference: string;
  avatar_color: string;
  created_at: string;
}

interface Model {
  id: string;
  name: string;
  provider: string;
  available: boolean;
}

const AVATAR_COLORS = ['#39ff14', '#ec4899', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#84cc16'];

export default function PersonasScreen() {
  const { user } = useAuth();
  const [personas, setPersonas] = useState<Persona[]>([]);
  const [models, setModels] = useState<Model[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newPersona, setNewPersona] = useState({
    name: '',
    system_prompt: '',
    model_preference: 'gpt-5-nano',
    avatar_color: '#39ff14',
  });
  const [isCreating, setIsCreating] = useState(false);

  useEffect(() => {
    loadPersonas();
    loadModels();
  }, []);

  const loadPersonas = async () => {
    setIsLoading(true);
    try {
      const response = await personasAPI.getAll();
      setPersonas(response.data);
    } catch (error) {
      console.error('Failed to load personas:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const loadModels = async () => {
    try {
      const response = await subscriptionAPI.getModels();
      setModels(response.data.models.filter((m: Model) => m.available));
    } catch (error) {
      console.error('Failed to load models:', error);
    }
  };

  const createPersona = async () => {
    if (!newPersona.name.trim() || !newPersona.system_prompt.trim()) {
      Alert.alert('Error', 'Please fill in all fields');
      return;
    }

    setIsCreating(true);
    try {
      await personasAPI.create(
        newPersona.name,
        newPersona.system_prompt,
        newPersona.model_preference,
        newPersona.avatar_color
      );
      await loadPersonas();
      setShowCreateModal(false);
      setNewPersona({
        name: '',
        system_prompt: '',
        model_preference: 'gpt-5-nano',
        avatar_color: '#39ff14',
      });
    } catch (error: any) {
      const message = error.response?.data?.detail || 'Failed to create persona';
      Alert.alert('Error', message);
    } finally {
      setIsCreating(false);
    }
  };

  const deletePersona = async (id: string) => {
    Alert.alert(
      'Delete Persona',
      'Are you sure you want to delete this persona?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await personasAPI.delete(id);
              setPersonas(prev => prev.filter(p => p.id !== id));
            } catch (error) {
              Alert.alert('Error', 'Failed to delete persona');
            }
          },
        },
      ]
    );
  };

  const getPersonaLimit = () => {
    const limits: Record<string, number> = {
      free: 1,
      basic: 5,
      pro: -1,
    };
    return limits[user?.subscription_tier || 'free'];
  };

  const canCreatePersona = () => {
    if (user?.subscription_tier === 'free') return false;
    const limit = getPersonaLimit();
    return limit === -1 || personas.length < limit;
  };

  const handleCreatePress = () => {
    if (user?.subscription_tier === 'free') {
      Alert.alert('Upgrade Required', 'Free tier users cannot create custom personas. Upgrade to Basic or Pro to create custom AI assistants.');
      return;
    }
    if (!canCreatePersona()) {
      Alert.alert('Limit Reached', 'Upgrade your plan to create more personas');
      return;
    }
    setShowCreateModal(true);
  };

  const renderPersona = ({ item }: { item: Persona }) => (
    <View style={styles.personaCard}>
      <View style={[styles.personaAvatar, { backgroundColor: item.avatar_color }]}>
        <Text style={styles.personaInitial}>{item.name.charAt(0).toUpperCase()}</Text>
      </View>
      <View style={styles.personaContent}>
        <Text style={styles.personaName}>{item.name}</Text>
        <Text style={styles.personaPrompt} numberOfLines={2}>
          {item.system_prompt}
        </Text>
        <Text style={styles.personaModel}>
          Model: {models.find(m => m.id === item.model_preference)?.name || item.model_preference}
        </Text>
      </View>
      {user?.subscription_tier !== 'free' && (
        <TouchableOpacity
          style={styles.deleteButton}
          onPress={() => deletePersona(item.id)}
        >
          <Ionicons name="trash-outline" size={18} color="#555" />
        </TouchableOpacity>
      )}
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Background App Name */}
      <Text style={styles.backgroundText}>AwoKen</Text>
      
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>AI Personas</Text>
          <Text style={styles.headerSubtitle}>
            {personas.length}{getPersonaLimit() !== -1 ? `/${getPersonaLimit()}` : ''} personas
          </Text>
        </View>
        <TouchableOpacity
          style={[styles.addButton, user?.subscription_tier === 'free' && styles.addButtonDisabled]}
          onPress={handleCreatePress}
        >
          <Ionicons name="add" size={24} color="#0a0a0a" />
        </TouchableOpacity>
      </View>

      {/* Free tier warning */}
      {user?.subscription_tier === 'free' && (
        <View style={styles.freeTierWarning}>
          <Ionicons name="lock-closed" size={16} color="#f59e0b" />
          <Text style={styles.freeTierText}>Upgrade to create custom personas</Text>
        </View>
      )}

      {isLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#39ff14" />
        </View>
      ) : personas.length === 0 ? (
        <View style={styles.emptyState}>
          <View style={styles.emptyLogoContainer} />
          <Text style={styles.emptyLogo}>AwoKen</Text>
          <Text style={styles.emptyTitle}>No personas yet</Text>
          <Text style={styles.emptySubtitle}>
            {user?.subscription_tier === 'free'
              ? 'Upgrade to create custom AI assistants'
              : 'Create custom AI assistants with unique personalities'}
          </Text>
          {user?.subscription_tier !== 'free' && (
            <TouchableOpacity style={styles.createButton} onPress={handleCreatePress}>
              <Text style={styles.createButtonText}>CREATE PERSONA</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : (
        <FlatList
          data={personas}
          renderItem={renderPersona}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        />
      )}

      {/* Create Modal */}
      <Modal
        visible={showCreateModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowCreateModal(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Create Persona</Text>
              <TouchableOpacity onPress={() => setShowCreateModal(false)}>
                <Ionicons name="close" size={24} color="#555" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
              <Text style={styles.inputLabel}>NAME</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g., Creative Writer"
                placeholderTextColor="#444"
                value={newPersona.name}
                onChangeText={(text) => setNewPersona(prev => ({ ...prev, name: text }))}
              />

              <Text style={styles.inputLabel}>SYSTEM PROMPT</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                placeholder="Describe how this AI should behave..."
                placeholderTextColor="#444"
                value={newPersona.system_prompt}
                onChangeText={(text) => setNewPersona(prev => ({ ...prev, system_prompt: text }))}
                multiline
                numberOfLines={4}
              />

              <Text style={styles.inputLabel}>PREFERRED MODEL</Text>
              <View style={styles.modelGrid}>
                {models.map(model => (
                  <TouchableOpacity
                    key={model.id}
                    style={[
                      styles.modelOption,
                      newPersona.model_preference === model.id && styles.modelOptionSelected,
                    ]}
                    onPress={() => setNewPersona(prev => ({ ...prev, model_preference: model.id }))}
                  >
                    <Text style={[
                      styles.modelOptionText,
                      newPersona.model_preference === model.id && styles.modelOptionTextSelected,
                    ]}>
                      {model.name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.inputLabel}>AVATAR COLOR</Text>
              <View style={styles.colorGrid}>
                {AVATAR_COLORS.map(color => (
                  <TouchableOpacity
                    key={color}
                    style={[
                      styles.colorOption,
                      { backgroundColor: color },
                      newPersona.avatar_color === color && styles.colorOptionSelected,
                    ]}
                    onPress={() => setNewPersona(prev => ({ ...prev, avatar_color: color }))}
                  >
                    {newPersona.avatar_color === color && (
                      <Ionicons name="checkmark" size={16} color="#0a0a0a" />
                    )}
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>

            <TouchableOpacity
              style={[styles.submitButton, isCreating && styles.submitButtonDisabled]}
              onPress={createPersona}
              disabled={isCreating}
            >
              {isCreating ? (
                <ActivityIndicator color="#0a0a0a" />
              ) : (
                <Text style={styles.submitButtonText}>CREATE PERSONA</Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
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
  headerSubtitle: {
    fontSize: 11,
    color: '#39ff14',
    marginTop: 2,
    fontStyle: 'italic',
  },
  addButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#39ff14',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#39ff14',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 10,
    elevation: 5,
  },
  addButtonDisabled: {
    backgroundColor: '#333',
    shadowOpacity: 0,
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
  createButton: {
    backgroundColor: '#39ff14',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
    marginTop: 24,
    shadowColor: '#39ff14',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 10,
    elevation: 5,
  },
  createButtonText: {
    color: '#0a0a0a',
    fontSize: 14,
    fontWeight: '900',
    fontStyle: 'italic',
    letterSpacing: 2,
  },
  listContent: {
    padding: 16,
    zIndex: 1,
  },
  personaCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#111',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#1a1a1a',
  },
  personaAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  personaInitial: {
    fontSize: 20,
    fontWeight: '900',
    fontStyle: 'italic',
    color: '#0a0a0a',
  },
  personaContent: {
    flex: 1,
  },
  personaName: {
    fontSize: 15,
    fontWeight: '700',
    fontStyle: 'italic',
    color: '#fff',
    marginBottom: 4,
  },
  personaPrompt: {
    fontSize: 12,
    color: '#666',
    marginBottom: 8,
    fontStyle: 'italic',
  },
  personaModel: {
    fontSize: 10,
    color: '#39ff14',
    fontStyle: 'italic',
  },
  deleteButton: {
    padding: 8,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.9)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#111',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '90%',
    borderTopWidth: 2,
    borderTopColor: '#39ff14',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#1a1a1a',
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    fontStyle: 'italic',
    color: '#fff',
    letterSpacing: 1,
  },
  modalBody: {
    padding: 16,
  },
  inputLabel: {
    fontSize: 11,
    fontWeight: '700',
    fontStyle: 'italic',
    color: '#39ff14',
    marginBottom: 8,
    marginTop: 16,
    letterSpacing: 2,
  },
  input: {
    backgroundColor: '#0a0a0a',
    borderRadius: 12,
    padding: 16,
    color: '#fff',
    fontSize: 15,
    borderWidth: 1,
    borderColor: '#1a1a1a',
    fontStyle: 'italic',
  },
  textArea: {
    height: 100,
    textAlignVertical: 'top',
  },
  modelGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  modelOption: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#0a0a0a',
    borderWidth: 1,
    borderColor: '#1a1a1a',
  },
  modelOptionSelected: {
    backgroundColor: 'rgba(57, 255, 20, 0.15)',
    borderColor: '#39ff14',
  },
  modelOptionText: {
    color: '#666',
    fontSize: 12,
    fontStyle: 'italic',
  },
  modelOptionTextSelected: {
    color: '#39ff14',
  },
  colorGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  colorOption: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorOptionSelected: {
    borderWidth: 3,
    borderColor: '#fff',
  },
  submitButton: {
    backgroundColor: '#39ff14',
    margin: 16,
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    shadowColor: '#39ff14',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 10,
    elevation: 5,
  },
  submitButtonDisabled: {
    opacity: 0.7,
  },
  submitButtonText: {
    color: '#0a0a0a',
    fontSize: 14,
    fontWeight: '900',
    fontStyle: 'italic',
    letterSpacing: 2,
  },
});
