import { useState, useEffect } from 'react';
import { Settings, X } from 'lucide-react';
import { UserPreferences, ConfidenceLevel } from '../types/behavioral';
import { loadPreferences, savePreferences } from '../store/preferencesStore';
import { PrivacyExplainer } from './PrivacyExplainer';

interface SettingsPanelProps {
  onPreferencesChange: (preferences: UserPreferences) => void;
}

export function SettingsPanel({ onPreferencesChange }: SettingsPanelProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [preferences, setPreferences] = useState<UserPreferences>(loadPreferences());

  useEffect(() => {
    onPreferencesChange(preferences);
  }, [preferences, onPreferencesChange]);

  const handleToggle = (key: keyof UserPreferences, value: boolean | string) => {
    const updated = { ...preferences, [key]: value };
    setPreferences(updated);
    savePreferences(updated);
  };

  return (
    <>
      <button
        onClick={() => setIsOpen(true)}
        className="fixed top-4 right-4 p-3 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 transition-colors shadow-sm"
        aria-label="Open settings"
      >
        <Settings className="w-5 h-5 text-slate-700" />
      </button>

      {isOpen && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="sticky top-0 bg-white border-b border-slate-200 p-6 flex items-center justify-between">
              <h2 className="text-xl font-semibold text-slate-900">Settings & Privacy</h2>
              <button
                onClick={() => setIsOpen(false)}
                className="p-2 rounded-lg hover:bg-slate-100 transition-colors"
                aria-label="Close settings"
              >
                <X className="w-5 h-5 text-slate-600" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              <div className="space-y-4">
                <h3 className="text-sm font-semibold text-slate-900 uppercase tracking-wide">
                  Analysis Settings
                </h3>

                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={preferences.enabled}
                    onChange={(e) => handleToggle('enabled', e.target.checked)}
                    className="mt-1 w-4 h-4 rounded border-slate-300 text-slate-900 focus:ring-slate-400"
                  />
                  <div>
                    <div className="text-sm font-medium text-slate-900">Enable Behavioral Analysis</div>
                    <div className="text-xs text-slate-600 mt-1 leading-relaxed">
                      When enabled, the system will analyze your typing patterns and provide contextual cues.
                    </div>
                  </div>
                </label>

                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={preferences.showCuesToSelf}
                    onChange={(e) => handleToggle('showCuesToSelf', e.target.checked)}
                    disabled={!preferences.enabled}
                    className="mt-1 w-4 h-4 rounded border-slate-300 text-slate-900 focus:ring-slate-400 disabled:opacity-50"
                  />
                  <div>
                    <div className="text-sm font-medium text-slate-900">Show Cues to Myself</div>
                    <div className="text-xs text-slate-600 mt-1 leading-relaxed">
                      Display behavioral context to help you review your message before sending.
                    </div>
                  </div>
                </label>

                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={preferences.showCuesToOthers}
                    onChange={(e) => handleToggle('showCuesToOthers', e.target.checked)}
                    disabled={!preferences.enabled}
                    className="mt-1 w-4 h-4 rounded border-slate-300 text-slate-900 focus:ring-slate-400 disabled:opacity-50"
                  />
                  <div>
                    <div className="text-sm font-medium text-slate-900">Share Cues with Recipients</div>
                    <div className="text-xs text-slate-600 mt-1 leading-relaxed">
                      Allow recipients to see behavioral context. Requires explicit consent from both parties.
                    </div>
                  </div>
                </label>

                <div>
                  <label className="block text-sm font-medium text-slate-900 mb-2">
                    Minimum Confidence Level
                  </label>
                  <select
                    value={preferences.minConfidence}
                    onChange={(e) => handleToggle('minConfidence', e.target.value as ConfidenceLevel)}
                    disabled={!preferences.enabled}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-slate-200 disabled:opacity-50"
                  >
                    <option value="low">Low - Show all cues</option>
                    <option value="medium">Medium - Show medium and high confidence</option>
                    <option value="high">High - Show only high confidence</option>
                  </select>
                  <div className="text-xs text-slate-600 mt-1 leading-relaxed">
                    Filter cues based on inference confidence. Higher levels show fewer, but more reliable cues.
                  </div>
                </div>
              </div>

              <div className="pt-6 border-t border-slate-200">
                <PrivacyExplainer />
              </div>

              <div className="pt-4 border-t border-slate-200">
                <div className="text-xs text-slate-500 leading-relaxed">
                  <strong>Ethical Guardrails:</strong> This system is designed as an assistive tool for
                  communication clarity. It does not diagnose mental states, store personal data, or
                  enable surveillance. All analysis is transparent, optional, and under your control.
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
