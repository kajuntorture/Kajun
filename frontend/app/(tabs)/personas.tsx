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

const AVATAR_COLORS = ['#6366f1', '#ec4899', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#84cc16'];

export default function PersonasScreen() {
  const { user } = useAuth();
  const [personas, setPersonas] = useState<Persona[]>([]);
  const [models, setModels] = useState<Model[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newPersona, setNewPersona] = useState({
    name: '',
    system_prompt: '',
    model_preference: 'gpt-5.2',
    avatar_color: '#6366f1',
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
        model_preference: 'gpt-5.2',
        avatar_color: '#6366f1',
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
    const limit = getPersonaLimit();
    return limit === -1 || personas.length < limit;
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
      <TouchableOpacity
        style={styles.deleteButton}
        onPress={() => deletePersona(item.id)}
      >
        <Ionicons name="trash-outline" size={18} color="#666" />
      </TouchableOpacity>
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>AI Personas</Text>
          <Text style={styles.headerSubtitle}>
            {personas.length}{getPersonaLimit() !== -1 ? `/${getPersonaLimit()}` : ''} personas
          </Text>
        </View>
        <TouchableOpacity
          style={[styles.addButton, !canCreatePersona() && styles.addButtonDisabled]}
          onPress={() => canCreatePersona() ? setShowCreateModal(true) : Alert.alert('Limit Reached', 'Upgrade your plan to create more personas')}
        >
          <Ionicons name="add" size={24} color="#fff" />
        </TouchableOpacity>
      </View>

      {isLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#6366f1" />
        </View>
      ) : personas.length === 0 ? (
        <View style={styles.emptyState}>
          <Ionicons name="people-outline" size={64} color="#333" />
          <Text style={styles.emptyTitle}>No personas yet</Text>
          <Text style={styles.emptySubtitle}>Create custom AI assistants with unique personalities</Text>
          <TouchableOpacity style={styles.createButton} onPress={() => setShowCreateModal(true)}>
            <Text style={styles.createButtonText}>Create Persona</Text>
          </TouchableOpacity>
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
                <Ionicons name="close" size={24} color="#666" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
              <Text style={styles.inputLabel}>Name</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g., Creative Writer"
                placeholderTextColor="#666"
                value={newPersona.name}
                onChangeText={(text) => setNewPersona(prev => ({ ...prev, name: text }))}
              />

              <Text style={styles.inputLabel}>System Prompt</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                placeholder="Describe how this AI should behave..."
                placeholderTextColor="#666"
                value={newPersona.system_prompt}
                onChangeText={(text) => setNewPersona(prev => ({ ...prev, system_prompt: text }))}
                multiline
                numberOfLines={4}
              />

              <Text style={styles.inputLabel}>Preferred Model</Text>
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

              <Text style={styles.inputLabel}>Avatar Color</Text>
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
                      <Ionicons name="checkmark" size={16} color="#fff" />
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
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.submitButtonText}>Create Persona</Text>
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
    backgroundColor: '#0f0f0f',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#1a1a1a',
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
  addButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#6366f1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addButtonDisabled: {
    backgroundColor: '#333',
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
    textAlign: 'center',
  },
  createButton: {
    backgroundColor: '#6366f1',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
    marginTop: 24,
  },
  createButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  listContent: {
    padding: 16,
  },
  personaCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#1a1a1a',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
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
    fontWeight: 'bold',
    color: '#fff',
  },
  personaContent: {
    flex: 1,
  },
  personaName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#fff',
    marginBottom: 4,
  },
  personaPrompt: {
    fontSize: 13,
    color: '#888',
    marginBottom: 8,
  },
  personaModel: {
    fontSize: 11,
    color: '#6366f1',
  },
  deleteButton: {
    padding: 8,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#1a1a1a',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '90%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#2a2a2a',
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#fff',
  },
  modalBody: {
    padding: 16,
  },
  inputLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#fff',
    marginBottom: 8,
    marginTop: 16,
  },
  input: {
    backgroundColor: '#0f0f0f',
    borderRadius: 12,
    padding: 16,
    color: '#fff',
    fontSize: 16,
    borderWidth: 1,
    borderColor: '#2a2a2a',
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
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: '#0f0f0f',
    borderWidth: 1,
    borderColor: '#2a2a2a',
  },
  modelOptionSelected: {
    backgroundColor: 'rgba(99, 102, 241, 0.2)',
    borderColor: '#6366f1',
  },
  modelOptionText: {
    color: '#888',
    fontSize: 13,
  },
  modelOptionTextSelected: {
    color: '#6366f1',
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
    backgroundColor: '#6366f1',
    margin: 16,
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  submitButtonDisabled: {
    opacity: 0.7,
  },
  submitButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});
