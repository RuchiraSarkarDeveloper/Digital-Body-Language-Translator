export interface KeystrokeEvent {
  timestamp: number;
  type: 'insert' | 'delete' | 'pause' | 'cursor_move' | 'sentence_restart' | 'rapid_rewrite_loop';
  position?: number;
  previousPosition?: number;
  textLength?: number;
}

export interface WritingSession {
  startTime: number;
  events: KeystrokeEvent[];
  messageLength: number;
  lastActivityTime: number;
  currentPosition: number;
  previousPosition: number;
  sentenceBoundaries: number[];
}

export interface BehavioralSignals {
  typingSpeed: number;
  deletionRate: number;
  pauseCount: number;
  rewriteCount: number;
  burstiness: number;
  hesitationScore: number;
  sentenceRestartCount: number;
  rapidRewriteLoopCount: number;
  midSentencePauseCount: number;
  cursorRepositioningCount: number;
  confidenceStability: number;
  impulsivityScore: number;
  /** Intent Drift Detector */
  intentDriftScore: number; // 0-1, likelihood intent changed mid-message
  intentDriftType?: 'calm_to_reactive' | 'reactive_to_calm' | null;
  /** Hesitation Gravity Index */
  hesitationGravityIndex: number; // 0-1, low = fluent, high = internal conflict
  /** Impulse Dampener */
  impulseScore: number; // 0-1, high = impulsivity
  /** Confidence Volatility Monitor */
  confidenceVolatility: number; // 0-1, high = unstable
  /** Silent Re-Read Encourager */
  silentReRead: boolean;
  /** Editing Effort Normalizer */
  editingEffortType?: 'heavy' | 'light';
  /** Emotional Acceleration Detector */
  emotionalAcceleration: number; // 0-1, high = arousal
  /** Revision Loop Breaker */
  revisionLoopScore: number; // 0-1, high = stuck in loop
  /** Context Balance */
  contextBalanceState: 'sender_transparent' | 'receiver_reassurance' | 'balanced';
  /** Adaptive Visibility Trust */
  adaptiveVisibilityTrust: number; // 0-1, engine's trust to show cues
  /** Temporal Honesty Indicator */
  temporalHonesty?: 'written_quickly' | 'composed_over_time' | null;
  /** Cognitive Closure Detector */
  cognitiveClosureState?: 'closure_strong' | 'closure_weak' | null;
}

export type ConfidenceLevel = 'low' | 'medium' | 'high';

export interface ContextualCue {
  id: string;
  label: string;
  description: string;
  confidence: ConfidenceLevel;
  category: 'pace' | 'revision' | 'certainty' | 'composure' | 'deliberation';
}

export type WritingBehaviorState = 
  | 'idle'
  | 'typing_steady'
  | 'typing_burst'
  | 'editing'
  | 'pausing'
  | 'rewriting'
  | 'repositioning'
  | 'hesitating';

export interface WritingStateMachine {
  currentState: WritingBehaviorState;
  stateHistory: Array<{ state: WritingBehaviorState; timestamp: number }>;
  transitions: Map<WritingBehaviorState, WritingBehaviorState[]>;
}

export interface UserPreferences {
  enabled: boolean;
  showCuesToSelf: boolean;
  showCuesToOthers: boolean;
  minConfidence: ConfidenceLevel;
}
