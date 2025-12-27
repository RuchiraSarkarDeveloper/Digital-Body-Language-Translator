import { useState, useRef, useCallback, ChangeEvent, KeyboardEvent } from 'react';
import { Send } from 'lucide-react';
import { useKeystrokeAnalysis } from '../hooks/useKeystrokeAnalysis';
import { ContextualCueDisplay } from './ContextualCueDisplay';
import { ConfidenceLevel } from '../types/behavioral';

interface MessageComposerProps {
  enabled: boolean;
  minConfidence: ConfidenceLevel;
  onSendMessage: (message: string, cues: string[]) => void;
}

export function MessageComposer({ enabled, minConfidence, onSendMessage }: MessageComposerProps) {
  const [message, setMessage] = useState('');
  const [hasInteracted, setHasInteracted] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const previousLengthRef = useRef(0);
  const previousPositionRef = useRef(0);

  const {
    recordInsert,
    recordDelete,
    recordCursorMove,
    updateMessageLength,
    resetSession,
    recordSendHover,
    cues,
    intentDriftScore,
    hesitationGravityIndex,
    impulseScore,
    silentReRead,
    emotionalAcceleration,
  } = useKeystrokeAnalysis(enabled);

  const handleChange = useCallback((e: ChangeEvent<HTMLTextAreaElement>) => {
    const newValue = e.target.value;
    const newLength = newValue.length;
    const previousLength = previousLengthRef.current;
    const currentPosition = e.target.selectionStart;

    // Reset interaction state if message was cleared
    if (newLength === 0 && previousLength > 0) {
      setHasInteracted(false);
    }

    if (newLength > previousLength) {
      recordInsert(currentPosition, newLength);
    } else if (newLength < previousLength) {
      recordDelete(currentPosition, newLength);
    }

    setMessage(newValue);
    updateMessageLength(newLength, newValue);
    previousLengthRef.current = newLength;
  }, [recordInsert, recordDelete, updateMessageLength]);

  const handleSend = useCallback(() => {
    if (message.trim().length === 0) return;

    const cueLabels = cues.map(cue => cue.label);
    onSendMessage(message, cueLabels);

    setMessage('');
    previousLengthRef.current = 0;
    previousPositionRef.current = 0;
    setHasInteracted(false); // Reset interaction state
    resetSession();
  }, [message, cues, onSendMessage, resetSession]);

  const handleKeyDown = useCallback((e: KeyboardEvent<HTMLTextAreaElement>) => {
    const textarea = e.currentTarget;
    const currentPosition = textarea.selectionStart;
    const previousPosition = previousPositionRef.current;

    // Track cursor movement via arrow keys
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) {
      // Use setTimeout to capture position after cursor moves
      setTimeout(() => {
        if (textareaRef.current) {
          const newPosition = textareaRef.current.selectionStart;
          if (newPosition !== currentPosition) {
            recordCursorMove(newPosition, currentPosition);
            previousPositionRef.current = newPosition;
          }
        }
      }, 0);
    }

    // Track cursor movement via Ctrl/Cmd + arrow keys
    if ((e.ctrlKey || e.metaKey) && ['ArrowLeft', 'ArrowRight'].includes(e.key)) {
      setTimeout(() => {
        if (textareaRef.current) {
          const newPosition = textareaRef.current.selectionStart;
          if (newPosition !== currentPosition) {
            recordCursorMove(newPosition, currentPosition);
            previousPositionRef.current = newPosition;
          }
        }
      }, 0);
    }

    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }, [recordCursorMove, handleSend]);

  const handleClick = useCallback(() => {
    setHasInteracted(true); // User clicked = interacted
    if (textareaRef.current) {
      const position = textareaRef.current.selectionStart;
      const previousPosition = previousPositionRef.current;
      if (Math.abs(position - previousPosition) > 1) {
        recordCursorMove(position, previousPosition);
        previousPositionRef.current = position;
      }
    }
  }, [recordCursorMove]);

  const handleSelectionChange = useCallback(() => {
    setHasInteracted(true); // User selected = interacted
    if (textareaRef.current) {
      const position = textareaRef.current.selectionStart;
      const previousPosition = previousPositionRef.current;
      if (Math.abs(position - previousPosition) > 1) {
        recordCursorMove(position, previousPosition);
        previousPositionRef.current = position;
      }
    }
  }, [recordCursorMove]);

  const handleScroll = useCallback(() => {
    setHasInteracted(true); // User scrolled = interacted
  }, []);

  const showSilentReReadHighlight = enabled && silentReRead && !hasInteracted && message.length > 0;
  const showEmotionalAccelerationAdaptation = enabled && emotionalAcceleration !== undefined && emotionalAcceleration > 0.6;

  return (
    <div className="flex flex-col gap-4">
      <div className="relative">
        <textarea
          ref={textareaRef}
          value={message}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onClick={handleClick}
          onSelect={handleSelectionChange}
          onScroll={handleScroll}
          placeholder="Type your message..."
          className={`w-full min-h-32 p-4 pr-14 rounded-lg border resize-none text-slate-900 placeholder-slate-400
            focus:outline-none focus:ring-2 focus:ring-slate-200 transition-all duration-500
            ${showSilentReReadHighlight 
              ? 'border-slate-400 shadow-[0_0_0_2px_rgba(148,163,184,0.2)]' 
              : 'border-slate-300 focus:border-slate-400'}
            ${showEmotionalAccelerationAdaptation 
              ? 'leading-relaxed bg-slate-50/50 border-slate-200' 
              : ''}`}
          style={
            showEmotionalAccelerationAdaptation
              ? {
                  lineHeight: '1.75',
                  backgroundColor: 'rgba(248, 250, 252, 0.6)',
                  filter: 'hue-rotate(-5deg) saturate(0.95)',
                }
              : undefined
          }
          disabled={!enabled}
          aria-label="Message composer"
          aria-describedby={enabled && cues.length > 0 && !showEmotionalAccelerationAdaptation ? "behavioral-context" : undefined}
          role="textbox"
        />
        <button
          onClick={handleSend}
          onMouseEnter={recordSendHover}
          disabled={message.trim().length === 0 || !enabled}
          className={
            `absolute bottom-4 right-4 p-2 rounded-lg bg-slate-900 text-white
            disabled:bg-slate-300 disabled:cursor-not-allowed transition-all duration-300
            ${hesitationGravityIndex !== undefined && hesitationGravityIndex > 0.6 ? 'opacity-70 blur-[1px]' : ''}
            ${impulseScore !== undefined && impulseScore > 0.6 
              ? 'opacity-80 hover:opacity-100 hover:bg-slate-800' 
              : 'hover:bg-slate-800'}`
          }
          style={
            impulseScore !== undefined && impulseScore > 0.6
              ? { transition: 'opacity 400ms ease-in, background-color 300ms ease-in' }
              : undefined
          }
          aria-label="Send message"
        >
          <Send className="w-5 h-5" />
        </button>
      </div>

      {enabled && intentDriftScore !== undefined && intentDriftScore > 0.5 && !showEmotionalAccelerationAdaptation && (
        <div className="flex items-center py-1 text-xs text-slate-500 gap-2" aria-live="polite" aria-atomic="true" style={{animation: 'fadeIn 400ms'}}>
          <span className="rounded bg-slate-100 px-2 py-1 border border-slate-200 font-medium">Your writing pattern changed while composing.</span>
        </div>
      )}

      {enabled && cues.length > 0 && !showEmotionalAccelerationAdaptation && (
        <div className="space-y-2" id="behavioral-context" role="region" aria-label="Behavioral context">
          <div className="text-xs font-medium text-slate-600 uppercase tracking-wide">
            Behavioral Context
          </div>
          <ContextualCueDisplay cues={cues} minConfidence={minConfidence} />
        </div>
      )}
    </div>
  );
}
