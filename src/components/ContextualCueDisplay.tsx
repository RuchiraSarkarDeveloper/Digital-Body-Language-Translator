import { Info } from 'lucide-react';
import { ContextualCue, ConfidenceLevel } from '../types/behavioral';
import { getConfidenceColor } from '../engine/inferenceEngine';

interface ContextualCueDisplayProps {
  cues: ContextualCue[];
  minConfidence: ConfidenceLevel;
}

const confidenceOrder: Record<ConfidenceLevel, number> = {
  low: 1,
  medium: 2,
  high: 3,
};

export function ContextualCueDisplay({ cues, minConfidence }: ContextualCueDisplayProps) {
  const filteredCues = cues.filter(
    cue => confidenceOrder[cue.confidence] >= confidenceOrder[minConfidence]
  );

  if (filteredCues.length === 0) {
    return null;
  }

  return (
    <div className="space-y-2">
      {filteredCues.map(cue => (
        <div
          key={cue.id}
          className="group flex items-start gap-2 p-3 rounded-lg bg-slate-50 border border-slate-200 hover:bg-slate-100 transition-colors"
        >
          <Info className="w-4 h-4 mt-0.5 text-slate-400 flex-shrink-0" />
          <div className="flex-1 min-w-0">
            <div className={`text-sm font-medium ${getConfidenceColor(cue.confidence)}`}>
              {cue.label}
            </div>
            <div className="text-xs text-slate-500 mt-1 leading-relaxed">
              {cue.description}
            </div>
            <div className="text-xs text-slate-400 mt-1">
              Confidence: {cue.confidence}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
