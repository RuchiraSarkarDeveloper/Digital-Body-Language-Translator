import { useState, useCallback } from 'react';
import { Header } from './components/Header';
import { MessageComposer } from './components/MessageComposer';
import { MessageDisplay } from './components/MessageDisplay';
import { SettingsPanel } from './components/SettingsPanel';
import { UserPreferences } from './types/behavioral';
import { loadPreferences } from './store/preferencesStore';

interface Message {
  id: string;
  content: string;
  cues: string[];
  timestamp: Date;
}

function App() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [preferences, setPreferences] = useState<UserPreferences>(loadPreferences());

  const handleSendMessage = useCallback((content: string, cues: string[]) => {
    const newMessage: Message = {
      id: Date.now().toString(),
      content,
      cues,
      timestamp: new Date(),
    };
    setMessages(prev => [...prev, newMessage]);
  }, []);

  const handlePreferencesChange = useCallback((newPreferences: UserPreferences) => {
    setPreferences(newPreferences);
  }, []);

  const showCues = preferences.enabled && (preferences.showCuesToSelf || preferences.showCuesToOthers);

  return (
    <div className="min-h-screen bg-slate-50">
      <Header />

      <SettingsPanel onPreferencesChange={handlePreferencesChange} />

      <div className="max-w-4xl mx-auto p-6 space-y-6">
        <div className="bg-slate-100 rounded-lg p-6 border border-slate-200">
          <div className="flex items-start gap-3 mb-4">
            <div className="w-1 h-12 bg-slate-900 rounded-full flex-shrink-0"></div>
            <div>
              <h2 className="text-lg font-semibold text-slate-900 mb-2">
                Interactive Demo
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Type naturally in the composer below. The system will analyze your typing patterns in real-time
                and provide behavioral context. Try typing quickly, pausing, rewriting sentences, or editing heavily
                to see different contextual cues appear.
              </p>
            </div>
          </div>

          <div className="bg-white rounded-lg p-4 border border-slate-200">
            <div className="text-xs font-medium text-slate-600 uppercase tracking-wide mb-2">
              Try these patterns:
            </div>
            <ul className="text-sm text-slate-600 space-y-1">
              <li>• Type very quickly without stopping</li>
              <li>• Delete and rewrite the same sentence multiple times</li>
              <li>• Pause for several seconds mid-sentence</li>
              <li>• Alternate between rapid typing and long pauses</li>
            </ul>
          </div>
        </div>

        <div className="bg-white rounded-lg border border-slate-200 p-6">
          <div className="text-sm font-medium text-slate-700 mb-4">
            Message History
          </div>
          <div className="min-h-48 max-h-96 overflow-y-auto">
            <MessageDisplay messages={messages} showCues={showCues} />
          </div>
        </div>

        <div className="bg-white rounded-lg border border-slate-200 p-6">
          <div className="text-sm font-medium text-slate-700 mb-4">
            Compose Message
          </div>
          <MessageComposer
            enabled={preferences.enabled}
            minConfidence={preferences.minConfidence}
            onSendMessage={handleSendMessage}
          />
        </div>

        <div className="bg-white rounded-lg border border-slate-200 p-6">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">
            Technical Innovation
          </h3>
          <div className="space-y-3 text-sm text-slate-600 leading-relaxed">
            <p>
              This system captures passive keystroke dynamics including typing speed variability,
              backspace frequency, pause patterns, and sentence restarts. All processing occurs
              client-side using browser events.
            </p>
            <p>
              The inference engine analyzes rolling interaction windows to derive cognitive indicators
              like hesitation level, emotional arousal probability, and confidence stability. All
              inferences are probabilistic and confidence-weighted.
            </p>
            <p>
              No message content is ever analyzed. The system only observes how you write, not what
              you write. All data exists in-memory only and is discarded after message submission.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;
