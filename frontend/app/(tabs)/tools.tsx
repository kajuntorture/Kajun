import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  ActivityIndicator,
  Modal,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Speech from 'expo-speech';
import { aiAPI } from '../../src/services/api';
import { useAuth } from '../../src/context/AuthContext';

interface AIMode {
  id: string;
  name: string;
  description: string;
  icon: string;
  available: boolean;
}

const LANGUAGES = [
  { code: 'python', name: 'Python' },
  { code: 'javascript', name: 'JavaScript' },
  { code: 'typescript', name: 'TypeScript' },
  { code: 'java', name: 'Java' },
  { code: 'csharp', name: 'C#' },
  { code: 'cpp', name: 'C++' },
  { code: 'go', name: 'Go' },
  { code: 'rust', name: 'Rust' },
  { code: 'swift', name: 'Swift' },
  { code: 'kotlin', name: 'Kotlin' },
];

const TRANSLATE_LANGUAGES = [
  'English', 'Spanish', 'French', 'German', 'Italian', 'Portuguese',
  'Chinese', 'Japanese', 'Korean', 'Arabic', 'Hindi', 'Russian'
];

export default function ToolsScreen() {
  const { user } = useAuth();
  const [modes, setModes] = useState<AIMode[]>([]);
  const [selectedMode, setSelectedMode] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [input, setInput] = useState('');
  const [result, setResult] = useState<any>(null);
  const [showResult, setShowResult] = useState(false);
  const [selectedLanguage, setSelectedLanguage] = useState('python');
  const [targetLanguage, setTargetLanguage] = useState('Spanish');
  const [isSpeaking, setIsSpeaking] = useState(false);

  useEffect(() => {
    loadModes();
  }, []);

  const loadModes = async () => {
    try {
      const response = await aiAPI.getModes();
      setModes(response.data.modes);
    } catch (error) {
      console.error('Failed to load AI modes:', error);
    }
  };

  const handleModeSelect = (mode: AIMode) => {
    if (!mode.available) {
      Alert.alert('Upgrade Required', `${mode.name} requires a higher subscription tier.`);
      return;
    }
    setSelectedMode(mode.id);
    setInput('');
    setResult(null);
    setShowResult(false);
  };

  const executeAITask = async () => {
    if (!input.trim() || !selectedMode) return;

    setIsLoading(true);
    setResult(null);

    try {
      let response;
      switch (selectedMode) {
        case 'code':
          response = await aiAPI.generateCode(input, selectedLanguage, 'gpt-5.2');
          setResult({
            type: 'code',
            code: response.data.code,
            language: response.data.language,
            explanation: response.data.explanation,
          });
          break;
        case 'summarize':
          response = await aiAPI.summarize(input);
          setResult({
            type: 'text',
            content: response.data.summary,
            meta: `Original: ${response.data.original_length} chars → Summary: ${response.data.summary_length} chars`,
          });
          break;
        case 'translate':
          response = await aiAPI.translate(input, targetLanguage);
          setResult({
            type: 'text',
            content: response.data.translation,
            meta: `Translated to ${response.data.target_language}`,
          });
          break;
        default:
          Alert.alert('Error', 'Unknown mode selected');
          return;
      }
      setShowResult(true);
    } catch (error: any) {
      const message = error.response?.data?.detail || 'Failed to process request';
      Alert.alert('Error', message);
    } finally {
      setIsLoading(false);
    }
  };

  const speakText = async (text: string) => {
    if (isSpeaking) {
      await Speech.stop();
      setIsSpeaking(false);
      return;
    }

    setIsSpeaking(true);
    Speech.speak(text, {
      language: 'en-US',
      pitch: 1.0,
      rate: 0.9,
      onDone: () => setIsSpeaking(false),
      onError: () => setIsSpeaking(false),
    });
  };

  const copyToClipboard = (text: string) => {
    // For web, use navigator clipboard
    if (Platform.OS === 'web' && navigator.clipboard) {
      navigator.clipboard.writeText(text);
      Alert.alert('Copied', 'Content copied to clipboard');
    } else {
      Alert.alert('Copy', 'Content ready to copy');
    }
  };

  const getModeIcon = (iconName: string) => {
    const iconMap: Record<string, string> = {
      'chatbubbles': 'chatbubbles',
      'document-text': 'document-text',
      'code-slash': 'code-slash',
      'language': 'language',
      'brush': 'brush',
      'image': 'image',
    };
    return iconMap[iconName] || 'sparkles';
  };

  const renderModeContent = () => {
    switch (selectedMode) {
      case 'code':
        return (
          <View>
            <Text style={styles.inputLabel}>PROGRAMMING LANGUAGE</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.languageScroll}>
              {LANGUAGES.map(lang => (
                <TouchableOpacity
                  key={lang.code}
                  style={[styles.languageChip, selectedLanguage === lang.code && styles.languageChipSelected]}
                  onPress={() => setSelectedLanguage(lang.code)}
                >
                  <Text style={[styles.languageChipText, selectedLanguage === lang.code && styles.languageChipTextSelected]}>
                    {lang.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <Text style={styles.inputLabel}>DESCRIBE WHAT YOU WANT TO BUILD</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              placeholder="e.g., A function that sorts an array of objects by date..."
              placeholderTextColor="#444"
              value={input}
              onChangeText={setInput}
              multiline
              numberOfLines={4}
            />
          </View>
        );
      case 'translate':
        return (
          <View>
            <Text style={styles.inputLabel}>TARGET LANGUAGE</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.languageScroll}>
              {TRANSLATE_LANGUAGES.map(lang => (
                <TouchableOpacity
                  key={lang}
                  style={[styles.languageChip, targetLanguage === lang && styles.languageChipSelected]}
                  onPress={() => setTargetLanguage(lang)}
                >
                  <Text style={[styles.languageChipText, targetLanguage === lang && styles.languageChipTextSelected]}>
                    {lang}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <Text style={styles.inputLabel}>TEXT TO TRANSLATE</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              placeholder="Enter text to translate..."
              placeholderTextColor="#444"
              value={input}
              onChangeText={setInput}
              multiline
              numberOfLines={4}
            />
          </View>
        );
      case 'summarize':
        return (
          <View>
            <Text style={styles.inputLabel}>TEXT TO SUMMARIZE</Text>
            <TextInput
              style={[styles.input, styles.textAreaLarge]}
              placeholder="Paste long text here to get a concise summary..."
              placeholderTextColor="#444"
              value={input}
              onChangeText={setInput}
              multiline
              numberOfLines={8}
            />
          </View>
        );
      default:
        return null;
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Background */}
      <Text style={styles.backgroundText}>AwoKen</Text>

      <View style={styles.header}>
        <Text style={styles.headerTitle}>AI Tools</Text>
        <Text style={styles.headerSubtitle}>Powered by advanced AI</Text>
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {/* Mode Selection */}
        {!selectedMode ? (
          <View style={styles.modesGrid}>
            {modes.map(mode => (
              <TouchableOpacity
                key={mode.id}
                style={[styles.modeCard, !mode.available && styles.modeCardLocked]}
                onPress={() => handleModeSelect(mode)}
              >
                <View style={[styles.modeIcon, mode.available ? styles.modeIconAvailable : styles.modeIconLocked]}>
                  <Ionicons name={getModeIcon(mode.icon) as any} size={28} color={mode.available ? '#39ff14' : '#555'} />
                </View>
                <Text style={[styles.modeName, !mode.available && styles.modeNameLocked]}>{mode.name}</Text>
                <Text style={styles.modeDescription}>{mode.description}</Text>
                {!mode.available && (
                  <View style={styles.lockBadge}>
                    <Ionicons name="lock-closed" size={12} color="#f59e0b" />
                    <Text style={styles.lockBadgeText}>UPGRADE</Text>
                  </View>
                )}
              </TouchableOpacity>
            ))}
          </View>
        ) : (
          <View style={styles.toolContent}>
            <TouchableOpacity style={styles.backButton} onPress={() => setSelectedMode(null)}>
              <Ionicons name="arrow-back" size={20} color="#39ff14" />
              <Text style={styles.backButtonText}>Back to Tools</Text>
            </TouchableOpacity>

            <Text style={styles.toolTitle}>
              {modes.find(m => m.id === selectedMode)?.name}
            </Text>

            {renderModeContent()}

            <TouchableOpacity
              style={[styles.executeButton, (!input.trim() || isLoading) && styles.executeButtonDisabled]}
              onPress={executeAITask}
              disabled={!input.trim() || isLoading}
            >
              {isLoading ? (
                <ActivityIndicator color="#0a0a0a" />
              ) : (
                <>
                  <Ionicons name="flash" size={20} color="#0a0a0a" />
                  <Text style={styles.executeButtonText}>EXECUTE</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        )}

        {/* Voice Controls */}
        {result && (
          <View style={styles.voiceControls}>
            <TouchableOpacity
              style={[styles.voiceButton, isSpeaking && styles.voiceButtonActive]}
              onPress={() => speakText(result.content || result.code || '')}
            >
              <Ionicons name={isSpeaking ? 'stop' : 'volume-high'} size={24} color={isSpeaking ? '#0a0a0a' : '#39ff14'} />
              <Text style={[styles.voiceButtonText, isSpeaking && styles.voiceButtonTextActive]}>
                {isSpeaking ? 'STOP' : 'SPEAK'}
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>

      {/* Result Modal */}
      <Modal
        visible={showResult && result !== null}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowResult(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Result</Text>
              <TouchableOpacity onPress={() => setShowResult(false)}>
                <Ionicons name="close" size={24} color="#555" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody}>
              {result?.type === 'code' ? (
                <View>
                  <View style={styles.codeHeader}>
                    <Text style={styles.codeLanguage}>{result.language.toUpperCase()}</Text>
                    <TouchableOpacity onPress={() => copyToClipboard(result.code)}>
                      <Ionicons name="copy-outline" size={20} color="#39ff14" />
                    </TouchableOpacity>
                  </View>
                  <View style={styles.codeBlock}>
                    <Text style={styles.codeText}>{result.code}</Text>
                  </View>
                  <Text style={styles.explanationLabel}>EXPLANATION</Text>
                  <Text style={styles.explanationText}>{result.explanation}</Text>
                </View>
              ) : (
                <View>
                  {result?.meta && <Text style={styles.metaText}>{result.meta}</Text>}
                  <Text style={styles.resultText}>{result?.content}</Text>
                </View>
              )}
            </ScrollView>

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.actionButton}
                onPress={() => copyToClipboard(result?.content || result?.code || '')}
              >
                <Ionicons name="copy-outline" size={20} color="#39ff14" />
                <Text style={styles.actionButtonText}>COPY</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.actionButton, isSpeaking && styles.actionButtonActive]}
                onPress={() => speakText(result?.content || result?.code || '')}
              >
                <Ionicons name={isSpeaking ? 'stop' : 'volume-high'} size={20} color={isSpeaking ? '#0a0a0a' : '#39ff14'} />
                <Text style={[styles.actionButtonText, isSpeaking && styles.actionButtonTextActive]}>
                  {isSpeaking ? 'STOP' : 'SPEAK'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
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
    top: '35%',
    alignSelf: 'center',
    transform: [{ rotate: '-15deg' }, { skewX: '-5deg' }],
    letterSpacing: 8,
  },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#151515',
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: '700',
    fontStyle: 'italic',
    color: '#fff',
    letterSpacing: 1,
  },
  headerSubtitle: {
    fontSize: 12,
    color: '#39ff14',
    marginTop: 4,
    fontStyle: 'italic',
  },
  content: {
    flex: 1,
    padding: 16,
  },
  modesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  modeCard: {
    width: '47%',
    backgroundColor: '#111',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#1a1a1a',
    alignItems: 'center',
  },
  modeCardLocked: {
    opacity: 0.6,
  },
  modeIcon: {
    width: 56,
    height: 56,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  modeIconAvailable: {
    backgroundColor: 'rgba(57, 255, 20, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(57, 255, 20, 0.3)',
  },
  modeIconLocked: {
    backgroundColor: '#1a1a1a',
  },
  modeName: {
    fontSize: 15,
    fontWeight: '700',
    fontStyle: 'italic',
    color: '#fff',
    marginBottom: 4,
  },
  modeNameLocked: {
    color: '#666',
  },
  modeDescription: {
    fontSize: 11,
    color: '#555',
    textAlign: 'center',
    fontStyle: 'italic',
  },
  lockBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    marginTop: 8,
    gap: 4,
  },
  lockBadgeText: {
    fontSize: 9,
    color: '#f59e0b',
    fontWeight: '700',
    fontStyle: 'italic',
  },
  toolContent: {
    flex: 1,
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    gap: 8,
  },
  backButtonText: {
    color: '#39ff14',
    fontSize: 14,
    fontStyle: 'italic',
  },
  toolTitle: {
    fontSize: 28,
    fontWeight: '900',
    fontStyle: 'italic',
    color: '#39ff14',
    marginBottom: 24,
    textShadowColor: '#39ff14',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 15,
    transform: [{ skewX: '-5deg' }],
  },
  inputLabel: {
    fontSize: 11,
    fontWeight: '700',
    fontStyle: 'italic',
    color: '#39ff14',
    marginBottom: 8,
    letterSpacing: 2,
  },
  languageScroll: {
    marginBottom: 16,
  },
  languageChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#111',
    borderWidth: 1,
    borderColor: '#1a1a1a',
    marginRight: 8,
  },
  languageChipSelected: {
    backgroundColor: 'rgba(57, 255, 20, 0.15)',
    borderColor: '#39ff14',
  },
  languageChipText: {
    color: '#666',
    fontSize: 12,
    fontStyle: 'italic',
  },
  languageChipTextSelected: {
    color: '#39ff14',
  },
  input: {
    backgroundColor: '#111',
    borderRadius: 12,
    padding: 16,
    color: '#fff',
    fontSize: 15,
    borderWidth: 1,
    borderColor: '#1a1a1a',
    fontStyle: 'italic',
  },
  textArea: {
    height: 120,
    textAlignVertical: 'top',
  },
  textAreaLarge: {
    height: 200,
    textAlignVertical: 'top',
  },
  executeButton: {
    flexDirection: 'row',
    backgroundColor: '#39ff14',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 24,
    gap: 8,
    shadowColor: '#39ff14',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 15,
    elevation: 8,
  },
  executeButtonDisabled: {
    backgroundColor: '#333',
    shadowOpacity: 0,
  },
  executeButtonText: {
    color: '#0a0a0a',
    fontSize: 16,
    fontWeight: '900',
    fontStyle: 'italic',
    letterSpacing: 2,
  },
  voiceControls: {
    marginTop: 24,
    alignItems: 'center',
  },
  voiceButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#111',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 30,
    borderWidth: 1,
    borderColor: '#39ff14',
    gap: 8,
  },
  voiceButtonActive: {
    backgroundColor: '#39ff14',
  },
  voiceButtonText: {
    color: '#39ff14',
    fontSize: 14,
    fontWeight: '700',
    fontStyle: 'italic',
  },
  voiceButtonTextActive: {
    color: '#0a0a0a',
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
    maxHeight: '85%',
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
  },
  modalBody: {
    padding: 16,
    maxHeight: 400,
  },
  codeHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  codeLanguage: {
    fontSize: 11,
    fontWeight: '700',
    color: '#39ff14',
    letterSpacing: 2,
  },
  codeBlock: {
    backgroundColor: '#0a0a0a',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#1a1a1a',
  },
  codeText: {
    color: '#39ff14',
    fontSize: 13,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    lineHeight: 20,
  },
  explanationLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#39ff14',
    letterSpacing: 2,
    marginTop: 16,
    marginBottom: 8,
  },
  explanationText: {
    color: '#bbb',
    fontSize: 14,
    lineHeight: 22,
    fontStyle: 'italic',
  },
  metaText: {
    fontSize: 12,
    color: '#39ff14',
    marginBottom: 12,
    fontStyle: 'italic',
  },
  resultText: {
    color: '#fff',
    fontSize: 15,
    lineHeight: 24,
  },
  modalActions: {
    flexDirection: 'row',
    padding: 16,
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: '#1a1a1a',
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0a0a0a',
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#39ff14',
    gap: 8,
  },
  actionButtonActive: {
    backgroundColor: '#39ff14',
  },
  actionButtonText: {
    color: '#39ff14',
    fontSize: 13,
    fontWeight: '700',
    fontStyle: 'italic',
  },
  actionButtonTextActive: {
    color: '#0a0a0a',
  },
});
