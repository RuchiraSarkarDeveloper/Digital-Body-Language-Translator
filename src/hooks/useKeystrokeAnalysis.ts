import { useState, useCallback, useRef, useEffect } from 'react';
import { KeystrokeEvent, WritingSession, BehavioralSignals, ContextualCue } from '../types/behavioral';
import { BehavioralInferenceEngine } from '../engine/inferenceEngine';
import { PatternDetector } from '../engine/patternDetectors';
import { WritingBehaviorStateMachine } from '../engine/writingStateMachine';

const PAUSE_THRESHOLD_MS = 2000;
const ANALYSIS_INTERVAL_MS = 500;
const ROLLING_WINDOW_MS = 10000; // 10 second rolling window
const MID_SENTENCE_PAUSE_THRESHOLD_MS = 1500;

export function useKeystrokeAnalysis(enabled: boolean) {
  const [session, setSession] = useState<WritingSession>({
    startTime: Date.now(),
    events: [],
    messageLength: 0,
    lastActivityTime: Date.now(),
    currentPosition: 0,
    previousPosition: 0,
    sentenceBoundaries: [],
  });

  const [signals, setSignals] = useState<BehavioralSignals | null>(null);
  const [cues, setCues] = useState<ContextualCue[]>([]);

  const engineRef = useRef(new BehavioralInferenceEngine());
  const patternDetectorRef = useRef(new PatternDetector());
  const stateMachineRef = useRef(new WritingBehaviorStateMachine());
  const pauseTimerRef = useRef<NodeJS.Timeout | null>(null);
  const analysisTimerRef = useRef<number | null>(null);
  const lastKeystrokeTimeRef = useRef<number>(Date.now());
  const lastPositionRef = useRef<number>(0);
  const currentTextRef = useRef<string>('');
  const midSentencePauseTimerRef = useRef<NodeJS.Timeout | null>(null);
  const sendHoverTimestampsRef = useRef<number[]>([]);

  const addEvent = useCallback((event: KeystrokeEvent) => {
    if (!enabled) return;

    setSession(prev => {
      const newEvents = [...prev.events, event];
      
      // Apply rolling window - keep only events within the window
      const now = Date.now();
      const windowStart = now - ROLLING_WINDOW_MS;
      const filteredEvents = newEvents.filter(e => e.timestamp >= windowStart);

      return {
        ...prev,
        events: filteredEvents,
        lastActivityTime: event.timestamp,
        currentPosition: event.position ?? prev.currentPosition,
        previousPosition: prev.currentPosition,
      };
    });

    lastKeystrokeTimeRef.current = event.timestamp;

    // Clear existing pause timers
    if (pauseTimerRef.current) {
      clearTimeout(pauseTimerRef.current);
    }
    if (midSentencePauseTimerRef.current) {
      clearTimeout(midSentencePauseTimerRef.current);
    }

    // Detect long pauses
    pauseTimerRef.current = setTimeout(() => {
      const now = Date.now();
      if (now - lastKeystrokeTimeRef.current >= PAUSE_THRESHOLD_MS) {
        setSession(prev => {
          const position = prev.currentPosition;
          const isMidSentence = position > prev.messageLength * 0.1 && 
                                position < prev.messageLength * 0.9;
          
          return {
            ...prev,
            events: [...prev.events, { 
              timestamp: now, 
              type: 'pause',
              position,
            }],
          };
        });
      }
    }, PAUSE_THRESHOLD_MS);

    // Detect mid-sentence pauses
    midSentencePauseTimerRef.current = setTimeout(() => {
      const now = Date.now();
      if (now - lastKeystrokeTimeRef.current >= MID_SENTENCE_PAUSE_THRESHOLD_MS) {
        setSession(prev => {
          const position = prev.currentPosition;
          const isMidSentence = position > prev.messageLength * 0.1 && 
                                position < prev.messageLength * 0.9;
          
          if (isMidSentence) {
            return {
              ...prev,
              events: [...prev.events, { 
                timestamp: now, 
                type: 'pause',
                position,
              }],
            };
          }
          return prev;
        });
      }
    }, MID_SENTENCE_PAUSE_THRESHOLD_MS);
  }, [enabled]);

  const recordInsert = useCallback((position?: number, textLength?: number) => {
    addEvent({ 
      timestamp: Date.now(), 
      type: 'insert',
      position: position ?? lastPositionRef.current,
      textLength,
    });
    if (position !== undefined) {
      lastPositionRef.current = position;
    }
  }, [addEvent]);

  const recordDelete = useCallback((position?: number, textLength?: number) => {
    const currentPos = position ?? lastPositionRef.current;
    addEvent({ 
      timestamp: Date.now(), 
      type: 'delete',
      position: currentPos,
      previousPosition: lastPositionRef.current,
      textLength,
    });
    if (position !== undefined) {
      lastPositionRef.current = position;
    }
  }, [addEvent]);

  const recordCursorMove = useCallback((position: number, previousPosition?: number) => {
    const distance = previousPosition !== undefined 
      ? Math.abs(position - previousPosition)
      : Math.abs(position - lastPositionRef.current);
    
    // Only record significant cursor movements
    if (distance > 1) {
      addEvent({ 
        timestamp: Date.now(), 
        type: 'cursor_move', 
        position,
        previousPosition: previousPosition ?? lastPositionRef.current,
      });
      lastPositionRef.current = position;
    }
  }, [addEvent]);

  const updateMessageLength = useCallback((length: number, text?: string) => {
    if (text !== undefined) {
      currentTextRef.current = text;
      const sentenceBoundaries = patternDetectorRef.current.estimateSentenceBoundaries(text);
      setSession(prev => ({ 
        ...prev, 
        messageLength: length,
        sentenceBoundaries,
      }));
    } else {
      setSession(prev => ({ ...prev, messageLength: length }));
    }
  }, []);

  const recordSendHover = useCallback(() => {
    if (!enabled) return;
    sendHoverTimestampsRef.current.push(Date.now());
  }, [enabled]);

  const resetSession = useCallback(() => {
    setSession({
      startTime: Date.now(),
      events: [],
      messageLength: 0,
      lastActivityTime: Date.now(),
      currentPosition: 0,
      previousPosition: 0,
      sentenceBoundaries: [],
    });
    setSignals(null);
    setCues([]);
    lastKeystrokeTimeRef.current = Date.now();
    lastPositionRef.current = 0;
    currentTextRef.current = '';
    sendHoverTimestampsRef.current = [];
    stateMachineRef.current.reset();

    if (pauseTimerRef.current) {
      clearTimeout(pauseTimerRef.current);
    }
    if (midSentencePauseTimerRef.current) {
      clearTimeout(midSentencePauseTimerRef.current);
    }
    if (analysisTimerRef.current !== null) {
      cancelAnimationFrame(analysisTimerRef.current);
      analysisTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!enabled || session.events.length === 0) {
      return;
    }

    // Cancel any pending analysis
    if (analysisTimerRef.current !== null) {
      cancelAnimationFrame(analysisTimerRef.current);
    }

    // Use requestAnimationFrame for performance optimization
    const performAnalysis = () => {
      const analyzedSignals = engineRef.current.analyzeSession(session, sendHoverTimestampsRef.current, currentTextRef.current);
      const generatedCues = engineRef.current.generateContextualCues(analyzedSignals, session.messageLength);

      setSignals(analyzedSignals);
      setCues(generatedCues);

      // Update state machine based on signals
      const inferredState = stateMachineRef.current.inferStateFromSignals(
        analyzedSignals.typingSpeed,
        analyzedSignals.deletionRate,
        analyzedSignals.pauseCount,
        analyzedSignals.rewriteCount,
        analyzedSignals.burstiness
      );
      stateMachineRef.current.transition(inferredState);
    };

    // Debounce with requestAnimationFrame for smooth performance
    let timeoutId: NodeJS.Timeout;
    const scheduleAnalysis = () => {
      timeoutId = setTimeout(() => {
        analysisTimerRef.current = requestAnimationFrame(performAnalysis);
      }, ANALYSIS_INTERVAL_MS);
    };

    scheduleAnalysis();

    return () => {
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
      if (analysisTimerRef.current !== null) {
        cancelAnimationFrame(analysisTimerRef.current);
      }
    };
  }, [enabled, session]);

  useEffect(() => {
    return () => {
      if (pauseTimerRef.current) {
        clearTimeout(pauseTimerRef.current);
      }
      if (midSentencePauseTimerRef.current) {
        clearTimeout(midSentencePauseTimerRef.current);
      }
      if (analysisTimerRef.current !== null) {
        cancelAnimationFrame(analysisTimerRef.current);
      }
    };
  }, []);

  return {
    recordInsert,
    recordDelete,
    recordCursorMove,
    updateMessageLength,
    resetSession,
    recordSendHover,
    signals,
    cues,
    session,
    currentState: stateMachineRef.current.getCurrentState(),
    intentDriftScore: signals?.intentDriftScore ?? 0,
    impulseScore: signals?.impulseScore ?? 0,
    silentReRead: signals?.silentReRead ?? false,
    emotionalAcceleration: signals?.emotionalAcceleration ?? 0,
  };
}
