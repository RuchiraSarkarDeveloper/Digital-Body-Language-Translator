import { Shield, Eye, Database, Lock } from 'lucide-react';

export function PrivacyExplainer() {
  return (
    <div className="bg-white rounded-lg border border-slate-200 p-6 space-y-6">
      <div>
        <h3 className="text-lg font-semibold text-slate-900 mb-2">
          How This Works
        </h3>
        <p className="text-sm text-slate-600 leading-relaxed">
          This system analyzes how you type, not what you type. It uses behavioral patterns
          like typing speed, pauses, and editing activity to provide context about communication intent.
        </p>
      </div>

      <div className="space-y-4">
        <div className="flex gap-3">
          <Shield className="w-5 h-5 text-slate-700 flex-shrink-0 mt-0.5" />
          <div>
            <div className="text-sm font-medium text-slate-900">No Content Analysis</div>
            <div className="text-xs text-slate-600 mt-1 leading-relaxed">
              Your message content is never analyzed, processed, or stored. The system only observes typing patterns.
            </div>
          </div>
        </div>

        <div className="flex gap-3">
          <Database className="w-5 h-5 text-slate-700 flex-shrink-0 mt-0.5" />
          <div>
            <div className="text-sm font-medium text-slate-900">In-Memory Only</div>
            <div className="text-xs text-slate-600 mt-1 leading-relaxed">
              All behavioral data exists only during composition and is immediately discarded after sending. Nothing is permanently stored.
            </div>
          </div>
        </div>

        <div className="flex gap-3">
          <Lock className="w-5 h-5 text-slate-700 flex-shrink-0 mt-0.5" />
          <div>
            <div className="text-sm font-medium text-slate-900">Local Processing</div>
            <div className="text-xs text-slate-600 mt-1 leading-relaxed">
              All analysis happens in your browser. No data is sent to external servers or third parties.
            </div>
          </div>
        </div>

        <div className="flex gap-3">
          <Eye className="w-5 h-5 text-slate-700 flex-shrink-0 mt-0.5" />
          <div>
            <div className="text-sm font-medium text-slate-900">You Control Visibility</div>
            <div className="text-xs text-slate-600 mt-1 leading-relaxed">
              You decide whether contextual cues are visible only to you, shared with others, or disabled entirely.
            </div>
          </div>
        </div>
      </div>

      <div className="pt-4 border-t border-slate-200">
        <div className="text-xs text-slate-500 leading-relaxed">
          <strong>Design Philosophy:</strong> This tool provides assistive context, not surveillance.
          It never judges, labels emotions, or attempts to read your mind. All inferences are probabilistic
          and intended to reduce miscommunication.
        </div>
      </div>
    </div>
  );
}
