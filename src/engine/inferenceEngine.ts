import { BehavioralSignals, ContextualCue, ConfidenceLevel, KeystrokeEvent, WritingSession } from '../types/behavioral';
import { PatternDetector } from './patternDetectors';

export class BehavioralInferenceEngine {
  private readonly TYPING_SPEED_THRESHOLD_FAST = 8;
  private readonly TYPING_SPEED_THRESHOLD_SLOW = 2;
  private readonly DELETION_RATE_HIGH = 0.3;
  private readonly PAUSE_THRESHOLD_MS = 2000;
  private readonly REWRITE_THRESHOLD = 3;
  private readonly BURSTINESS_THRESHOLD = 0.7;
  private patternDetector: PatternDetector;

  constructor() {
    this.patternDetector = new PatternDetector();
  }

  analyzeSession(session: WritingSession, sendHoverTimestamps: number[] = [], messageText: string = ''): BehavioralSignals {
    const events = session.events;
    const duration = Math.max((session.lastActivityTime - session.startTime) / 1000, 0.1);

    const insertEvents = events.filter(e => e.type === 'insert');
    const deleteEvents = events.filter(e => e.type === 'delete');
    const pauseEvents = events.filter(e => e.type === 'pause');

    const typingSpeed = insertEvents.length / duration;
    const deletionRate = deleteEvents.length / Math.max(insertEvents.length, 1);
    const pauseCount = pauseEvents.length;
    const rewriteCount = this.calculateRewrites(events);
    const burstiness = this.calculateBurstiness(insertEvents);
    const hesitationScore = this.calculateHesitation(pauseCount, deletionRate, rewriteCount);

    // Intent drift
    const { intentDriftScore, intentDriftType } = this.patternDetector.detectIntentDrift(events, session);
    // Hesitation Gravity Index
    const hesitationGravityIndex = this.patternDetector.computeHesitationGravity(events, session.sentenceBoundaries);
    // Impulse Score (for Impulse Dampener)
    const impulseScore = this.patternDetector.computeImpulseScore(events, sendHoverTimestamps);
    // Confidence Volatility Monitor
    const confidenceVolatility = this.patternDetector.computeConfidenceVolatility(events);
    // Silent Re-Read Encourager
    const silentReRead = this.patternDetector.detectSilentReRead(events, sendHoverTimestamps);
    // Editing Effort Normalizer
    const editingEffortType = this.patternDetector.computeEditingEffortType(events);
    // Emotional Acceleration Detector
    const emotionalAcceleration = this.patternDetector.computeEmotionalAcceleration(events, messageText);
    // Revision Loop Breaker
    const revisionLoopScore = this.patternDetector.detectRevisionLoopScore(events);

    // Enhanced pattern detection
    const sentenceRestartCount = this.patternDetector.detectSentenceRestarts(events, session.messageLength);
    const rapidRewriteLoopCount = this.patternDetector.detectRapidRewriteLoops(events);
    const midSentencePauseCount = this.patternDetector.detectMidSentencePauses(
      events,
      session.messageLength,
      session.sentenceBoundaries
    );
    const cursorRepositioningCount = this.patternDetector.detectCursorRepositioning(events);
    
    // Calculate confidence stability (lower variance = higher stability)
    const confidenceStability = this.calculateConfidenceStability(insertEvents, deleteEvents);
    
    // Calculate impulsivity score (high speed + low hesitation = high impulsivity)
    const impulsivityScore = this.calculateImpulsivity(typingSpeed, hesitationScore, deletionRate);

    return {
      typingSpeed,
      deletionRate,
      pauseCount,
      rewriteCount,
      burstiness,
      hesitationScore,
      sentenceRestartCount,
      rapidRewriteLoopCount,
      midSentencePauseCount,
      cursorRepositioningCount,
      confidenceStability,
      impulsivityScore,
      intentDriftScore,
      intentDriftType,
      hesitationGravityIndex,
      impulseScore,
      confidenceVolatility,
      silentReRead,
      editingEffortType,
      emotionalAcceleration,
      revisionLoopScore,
    };
  }

  generateContextualCues(signals: BehavioralSignals, messageLength: number): ContextualCue[] {
    const cues: ContextualCue[] = [];

    if (messageLength < 5) return cues;

    // Enhanced cues using new signals
    if (signals.sentenceRestartCount > 0) {
      cues.push({
        id: 'sentence-restarts',
        label: 'Sentence restarts detected',
        description: `This message shows ${signals.sentenceRestartCount} sentence-level revision${signals.sentenceRestartCount > 1 ? 's' : ''}. The sender may have reconsidered their phrasing.`,
        confidence: signals.sentenceRestartCount >= 2 ? 'high' : 'medium',
        category: 'revision',
      });
    }

    if (signals.rapidRewriteLoopCount > 0) {
      cues.push({
        id: 'rapid-rewrite-loops',
        label: 'Rapid rewrite cycles',
        description: 'Multiple rapid delete-rewrite patterns detected. This suggests the sender is refining their message carefully.',
        confidence: signals.rapidRewriteLoopCount >= 2 ? 'high' : 'medium',
        category: 'deliberation',
      });
    }

    if (signals.midSentencePauseCount > 2) {
      cues.push({
        id: 'mid-sentence-pauses',
        label: 'Mid-sentence pauses',
        description: 'Multiple pauses occurred mid-sentence, suggesting careful word choice or uncertainty.',
        confidence: signals.midSentencePauseCount > 4 ? 'high' : 'medium',
        category: 'certainty',
      });
    }

    if (signals.cursorRepositioningCount > 3) {
      cues.push({
        id: 'cursor-repositioning',
        label: 'Frequent cursor repositioning',
        description: 'Significant cursor movement detected, indicating active editing and revision throughout composition.',
        confidence: signals.cursorRepositioningCount > 5 ? 'high' : 'medium',
        category: 'revision',
      });
    }

    if (signals.typingSpeed > this.TYPING_SPEED_THRESHOLD_FAST && signals.deletionRate < 0.15) {
      cues.push({
        id: 'rapid-composition',
        label: 'Written quickly',
        description: 'This message was composed rapidly with minimal editing. Consider reviewing before sending.',
        confidence: 'high',
        category: 'pace',
      });
    }

    if (signals.typingSpeed < this.TYPING_SPEED_THRESHOLD_SLOW && signals.deletionRate < 0.2) {
      cues.push({
        id: 'careful-composition',
        label: 'Carefully composed',
        description: 'This message was written thoughtfully with deliberate pacing.',
        confidence: 'high',
        category: 'pace',
      });
    }

    if (signals.rewriteCount >= this.REWRITE_THRESHOLD) {
      cues.push({
        id: 'multiple-revisions',
        label: 'Rewritten multiple times',
        description: 'Significant revision activity detected. This may indicate careful word choice or uncertainty.',
        confidence: signals.rewriteCount >= 5 ? 'high' : 'medium',
        category: 'revision',
      });
    }

    if (signals.deletionRate > this.DELETION_RATE_HIGH) {
      cues.push({
        id: 'high-editing',
        label: 'Heavily edited',
        description: 'High level of deletion and revision during composition.',
        confidence: 'high',
        category: 'revision',
      });
    }

    if (signals.hesitationScore > 0.6) {
      cues.push({
        id: 'possible-uncertainty',
        label: 'Possible uncertainty',
        description: 'Writing pattern suggests the sender may be uncertain or carefully considering their words.',
        confidence: signals.hesitationScore > 0.8 ? 'high' : 'medium',
        category: 'certainty',
      });
    }

    if (signals.burstiness > this.BURSTINESS_THRESHOLD && signals.pauseCount > 3) {
      cues.push({
        id: 'variable-pacing',
        label: 'Variable writing pace',
        description: 'Alternating between rapid typing and pauses. May indicate emotional processing or interruptions.',
        confidence: 'medium',
        category: 'composure',
      });
    }

    if (signals.burstiness > 0.8 && signals.deletionRate > 0.25 && signals.typingSpeed > 5) {
      cues.push({
        id: 'heightened-arousal',
        label: 'Emotionally charged input pattern',
        description: 'Rapid, irregular typing with frequent corrections may indicate strong emotional state.',
        confidence: 'medium',
        category: 'composure',
      });
    }

    if (signals.impulsivityScore > 0.7 && signals.typingSpeed > this.TYPING_SPEED_THRESHOLD_FAST) {
      cues.push({
        id: 'high-impulsivity',
        label: 'Written quickly',
        description: 'High typing speed with minimal hesitation suggests this was written impulsively. Consider reviewing before sending.',
        confidence: signals.impulsivityScore > 0.85 ? 'high' : 'medium',
        category: 'pace',
      });
    }

    if (signals.confidenceStability < 0.3 && signals.hesitationScore > 0.5) {
      cues.push({
        id: 'low-confidence-stability',
        label: 'Variable confidence pattern',
        description: 'Writing pattern shows inconsistent confidence levels, suggesting uncertainty or careful deliberation.',
        confidence: 'medium',
        category: 'certainty',
      });
    }

    if (signals.confidenceVolatility > 0.6) {
      cues.push({
        id: 'confidence-volatility',
        label: 'Composed in multiple different ways',
        description: 'This message was composed in multiple different ways. The writing pattern shows significant variation in approach, which may be helpful context for sensitive conversations.',
        confidence: signals.confidenceVolatility > 0.8 ? 'high' : 'medium',
        category: 'certainty',
      });
    }

    // Editing Effort Normalizer - reframes heavy editing as intentionality
    if (signals.editingEffortType === 'heavy') {
      cues.push({
        id: 'editing-effort-normalizer',
        label: 'Carefully composed',
        description: 'This message shows significant editing and revision, reflecting thoughtful word choice and intentional communication.',
        confidence: 'high',
        category: 'deliberation',
      });
    }

    // Revision Loop Breaker - gentle awareness without advice
    if (signals.revisionLoopScore > 0.5) {
      cues.push({
        id: 'revision-loop-breaker',
        label: "You've revisited this part a few times.",
        description: '',
        confidence: signals.revisionLoopScore > 0.7 ? 'high' : 'medium',
        category: 'revision',
      });
    }

    return cues;
  }

  private calculateRewrites(events: KeystrokeEvent[]): number {
    let rewriteCount = 0;
    let consecutiveDeletes = 0;

    for (const event of events) {
      if (event.type === 'delete') {
        consecutiveDeletes++;
        if (consecutiveDeletes >= 5) {
          rewriteCount++;
          consecutiveDeletes = 0;
        }
      } else {
        consecutiveDeletes = 0;
      }
    }

    return rewriteCount;
  }

  private calculateBurstiness(insertEvents: KeystrokeEvent[]): number {
    if (insertEvents.length < 5) return 0;

    const intervals: number[] = [];
    for (let i = 1; i < insertEvents.length; i++) {
      intervals.push(insertEvents[i].timestamp - insertEvents[i - 1].timestamp);
    }

    const mean = intervals.reduce((a, b) => a + b, 0) / intervals.length;
    const variance = intervals.reduce((sum, interval) => sum + Math.pow(interval - mean, 2), 0) / intervals.length;
    const stdDev = Math.sqrt(variance);

    return Math.min(stdDev / Math.max(mean, 1), 1);
  }

  private calculateHesitation(pauseCount: number, deletionRate: number, rewriteCount: number): number {
    const pauseScore = Math.min(pauseCount / 5, 1) * 0.4;
    const deletionScore = Math.min(deletionRate / 0.4, 1) * 0.3;
    const rewriteScore = Math.min(rewriteCount / 4, 1) * 0.3;

    return Math.min(pauseScore + deletionScore + rewriteScore, 1);
  }

  private calculateConfidenceStability(
    insertEvents: KeystrokeEvent[],
    deleteEvents: KeystrokeEvent[]
  ): number {
    if (insertEvents.length < 3) return 1;

    // Calculate variance in typing intervals
    const intervals: number[] = [];
    for (let i = 1; i < insertEvents.length; i++) {
      intervals.push(insertEvents[i].timestamp - insertEvents[i - 1].timestamp);
    }

    if (intervals.length === 0) return 1;

    const mean = intervals.reduce((a, b) => a + b, 0) / intervals.length;
    const variance = intervals.reduce((sum, interval) => sum + Math.pow(interval - mean, 2), 0) / intervals.length;
    const coefficientOfVariation = Math.sqrt(variance) / Math.max(mean, 1);

    // Lower CV = higher stability (inverted and normalized)
    return Math.max(0, Math.min(1, 1 - coefficientOfVariation));
  }

  private calculateImpulsivity(
    typingSpeed: number,
    hesitationScore: number,
    deletionRate: number
  ): number {
    // High speed + low hesitation + low deletion = high impulsivity
    const speedScore = Math.min(typingSpeed / 10, 1);
    const hesitationInverse = 1 - hesitationScore;
    const deletionInverse = 1 - Math.min(deletionRate / 0.3, 1);

    // Weighted combination
    return (speedScore * 0.5 + hesitationInverse * 0.3 + deletionInverse * 0.2);
  }
}

export function getConfidenceColor(confidence: ConfidenceLevel): string {
  switch (confidence) {
    case 'high':
      return 'text-slate-700';
    case 'medium':
      return 'text-slate-600';
    case 'low':
      return 'text-slate-500';
  }
}
