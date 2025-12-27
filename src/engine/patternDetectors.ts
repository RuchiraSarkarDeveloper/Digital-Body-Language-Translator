import { KeystrokeEvent, WritingSession } from '../types/behavioral';

export class PatternDetector {
  /**
   * Detects intent drift - when rhythm or editing style shifts mid-message
   * @returns { intentDriftScore: number, intentDriftType: 'calm_to_reactive' | 'reactive_to_calm' | null }
   */
  detectIntentDrift(events: KeystrokeEvent[], session: WritingSession): { intentDriftScore: number; intentDriftType: 'calm_to_reactive' | 'reactive_to_calm' | null } {
    if (events.length < 20) return { intentDriftScore: 0, intentDriftType: null };
    // Split into early/late halves
    const mid = Math.floor(events.length / 2);
    const early = events.slice(0, mid);
    const late = events.slice(mid);

    // Per-segment metrics
    function analyze(seg: KeystrokeEvent[]) {
      const time = (seg[seg.length - 1]?.timestamp ?? 0) - (seg[0]?.timestamp ?? 0) || 1;
      const inserts = seg.filter(e => e.type === 'insert').length;
      const deletes = seg.filter(e => e.type === 'delete').length;
      const pauses = seg.filter(e => e.type === 'pause').length;
      const speed = inserts / (time / 1000);
      const deleteRate = inserts > 0 ? deletes / inserts : 0;
      const pauseRate = inserts > 0 ? pauses / inserts : 0;
      return { speed, deleteRate, pauseRate };
    }
    const e = analyze(early);
    const l = analyze(late);

    // Compare
    const speedDelta = l.speed - e.speed;
    const deleteDelta = l.deleteRate - e.deleteRate;
    const pauseDelta = l.pauseRate - e.pauseRate;

    // Normalize
    const normedSpeedDelta = Math.abs(speedDelta) / Math.max(e.speed, 1);
    const normedDeleteDelta = Math.abs(deleteDelta) / Math.max(e.deleteRate + 0.01, 1);
    const driftScore = Math.max(normedSpeedDelta, normedDeleteDelta) * 0.7 + Math.abs(pauseDelta) * 0.3;

    let intentDriftType: 'calm_to_reactive' | 'reactive_to_calm' | null = null;
    if (speedDelta > 0.25 && deleteDelta < 0.1) intentDriftType = 'calm_to_reactive';
    else if (speedDelta < -0.25 && deleteDelta > 0.1) intentDriftType = 'reactive_to_calm';

    // Threshold to trigger cue around driftScore > 0.5
    return { intentDriftScore: Math.min(driftScore, 1), intentDriftType };
  }

  /**
   * Computes a hesitation gravity index: how "heavy" the user pulls toward clarity
   * Factors: backspace clustering, cursor repositioning, sentence restarts, long punctuation pauses
   */
  computeHesitationGravity(events: KeystrokeEvent[], sentenceBoundaries: number[]): number {
    // Core heuristics
    // - Frequent backspace clusters (dense deletes)
    // - Frequent cursor hops (esp. to middle of text)
    // - Sentence restarts
    // - Pauses close to punctuation
    if (events.length < 10) return 0;
    let gravity = 0;
    // (1) Backspace clustering
    let deleteRuns = 0, maxDelRun = 0, run = 0;
    for (let i = 0; i < events.length; i++) {
      if (events[i].type === 'delete') run++;
      else { if (run > 2) { deleteRuns++; if (run > maxDelRun) maxDelRun = run; } run = 0; }
    }
    if (run > 2) { deleteRuns++; if (run > maxDelRun) maxDelRun = run; }
    gravity += Math.min(deleteRuns / 3, 1) * 0.4 + Math.min(maxDelRun / 8, 1) * 0.2;
    // (2) Cursor repositioning (to non-edges)
    const midCursorMoves = events.filter(e => e.type === 'cursor_move' && e.position !== undefined && e.position > 5 && e.position < 0.9 * (events[events.length-1]?.textLength || 100)).length;
    gravity += Math.min(midCursorMoves / 4, 1) * 0.2;
    // (3) Sentence restarts
    const restartEvents = events.filter(e => e.type === 'sentence_restart').length;
    gravity += Math.min(restartEvents / 2, 1) * 0.1;
    // (4) Pauses close to punctuation
    let pauseNearPunct = 0;
    for (let e of events) {
      if (e.type === 'pause' && e.position !== undefined) {
        for (let b of sentenceBoundaries) {
          if (Math.abs(e.position - b) < 4) pauseNearPunct++;
        }
      }
    }
    gravity += Math.min(pauseNearPunct / 2, 1) * 0.1;
    // Clamp [0,1]
    return Math.max(0, Math.min(1, gravity));
  }

  /**
   * Calculates impulse score: high speed, few edits, fast send hover
   * Returns 0-1, where 1 = high impulsivity
   */
  computeImpulseScore(events: KeystrokeEvent[], sendHoverTimestamps: number[]): number {
    if (events.length < 5) return 0;
    
    const insertEvents = events.filter(e => e.type === 'insert');
    const deleteEvents = events.filter(e => e.type === 'delete');
    const pauseEvents = events.filter(e => e.type === 'pause');
    
    if (insertEvents.length === 0) return 0;
    
    // Calculate typing speed (chars per second)
    const duration = (events[events.length - 1].timestamp - events[0].timestamp) / 1000;
    const typingSpeed = insertEvents.length / Math.max(duration, 0.1);
    
    // Deletion rate (low = minimal revisions)
    const deletionRate = deleteEvents.length / insertEvents.length;
    
    // Average pause duration (short pauses = impulsive)
    let avgPauseDuration = 0;
    if (pauseEvents.length > 0) {
      const pauseDurations: number[] = [];
      for (let i = 0; i < pauseEvents.length - 1; i++) {
        const nextEvent = events[events.findIndex(e => e.timestamp > pauseEvents[i].timestamp)];
        if (nextEvent) {
          pauseDurations.push(nextEvent.timestamp - pauseEvents[i].timestamp);
        }
      }
      avgPauseDuration = pauseDurations.length > 0 
        ? pauseDurations.reduce((a, b) => a + b, 0) / pauseDurations.length 
        : 0;
    }
    
    // Send hover timing (immediate hover = impulsive)
    let immediateHoverScore = 0;
    if (sendHoverTimestamps.length > 0 && insertEvents.length > 0) {
      const lastInsertTime = insertEvents[insertEvents.length - 1].timestamp;
      const firstHoverTime = sendHoverTimestamps[0];
      const timeToHover = firstHoverTime - lastInsertTime;
      
      // If hovered within 500ms of last keystroke = very impulsive
      if (timeToHover < 500) {
        immediateHoverScore = 1;
      } else if (timeToHover < 1000) {
        immediateHoverScore = 0.7;
      } else if (timeToHover < 2000) {
        immediateHoverScore = 0.4;
      }
    }
    
    // Normalize components
    const speedScore = Math.min(typingSpeed / 10, 1); // Fast = >10 chars/sec
    const lowRevisionScore = Math.max(0, 1 - deletionRate / 0.15); // Low deletion = high score
    const shortPauseScore = avgPauseDuration > 0 && avgPauseDuration < 1000 ? 1 : 
                           avgPauseDuration < 2000 ? 0.5 : 0;
    
    // Weighted combination
    const impulseScore = (
      speedScore * 0.3 +
      lowRevisionScore * 0.3 +
      shortPauseScore * 0.2 +
      immediateHoverScore * 0.2
    );
    
    return Math.max(0, Math.min(1, impulseScore));
  }

  /**
   * Measures confidence volatility: drastic swings in flow/deletion/rewriting
   * Detects oscillation patterns: confident typing → heavy deletion → confident again
   * Also detects rewrites oscillating between long and short sentences
   */
  computeConfidenceVolatility(events: KeystrokeEvent[]): number {
    if (events.length < 15) return 0;
    
    // Split events into windows to detect oscillation
    const windowSize = Math.max(5, Math.floor(events.length / 4));
    const windows: Array<{ speed: number; deletionRate: number; pauseRate: number }> = [];
    
    for (let i = 0; i < events.length - windowSize; i += Math.floor(windowSize / 2)) {
      const window = events.slice(i, i + windowSize);
      const duration = (window[window.length - 1].timestamp - window[0].timestamp) / 1000 || 0.1;
      
      const inserts = window.filter(e => e.type === 'insert').length;
      const deletes = window.filter(e => e.type === 'delete').length;
      const pauses = window.filter(e => e.type === 'pause').length;
      
      const speed = inserts / duration;
      const deletionRate = inserts > 0 ? deletes / inserts : 0;
      const pauseRate = inserts > 0 ? pauses / inserts : 0;
      
      windows.push({ speed, deletionRate, pauseRate });
    }
    
    if (windows.length < 3) return 0;
    
    // Detect oscillation in confidence indicators
    // High confidence = fast speed + low deletion
    // Low confidence = slow speed + high deletion
    const confidenceScores = windows.map(w => {
      const speedScore = Math.min(w.speed / 8, 1); // Normalize speed
      const deletionPenalty = Math.min(w.deletionRate / 0.3, 1);
      return speedScore * (1 - deletionPenalty * 0.5); // High speed + low deletion = high confidence
    });
    
    // Calculate variance in confidence scores (high variance = volatility)
    const meanConfidence = confidenceScores.reduce((a, b) => a + b, 0) / confidenceScores.length;
    const variance = confidenceScores.reduce((sum, score) => sum + Math.pow(score - meanConfidence, 2), 0) / confidenceScores.length;
    const stdDev = Math.sqrt(variance);
    
    // Normalize volatility score (0-1)
    const volatilityFromOscillation = Math.min(stdDev / 0.5, 1); // High std dev = high volatility
    
    // Detect alternating patterns (confident → uncertain → confident)
    let oscillationCount = 0;
    for (let i = 1; i < confidenceScores.length - 1; i++) {
      const prev = confidenceScores[i - 1];
      const curr = confidenceScores[i];
      const next = confidenceScores[i + 1];
      
      // Pattern: high → low → high OR low → high → low
      if ((prev > 0.6 && curr < 0.4 && next > 0.6) || (prev < 0.4 && curr > 0.6 && next < 0.4)) {
        oscillationCount++;
      }
    }
    
    const oscillationScore = Math.min(oscillationCount / 2, 1); // Normalize
    
    // Detect sentence length variation in rewrites
    // This is approximated by looking at deletion clusters followed by insertions
    let sentenceLengthVariations = 0;
    let lastDeleteClusterSize = 0;
    let lastInsertClusterSize = 0;
    
    let currentDeleteCluster = 0;
    let currentInsertCluster = 0;
    
    for (const event of events) {
      if (event.type === 'delete') {
        currentDeleteCluster++;
        if (currentInsertCluster > 0) {
          // Transition from insert to delete
          if (lastInsertClusterSize > 0) {
            const variation = Math.abs(currentInsertCluster - lastInsertClusterSize);
            if (variation > 10) { // Significant length difference
              sentenceLengthVariations++;
            }
          }
          lastInsertClusterSize = currentInsertCluster;
          currentInsertCluster = 0;
        }
      } else if (event.type === 'insert') {
        currentInsertCluster++;
        if (currentDeleteCluster > 0) {
          // Transition from delete to insert (rewrite)
          lastDeleteClusterSize = currentDeleteCluster;
          currentDeleteCluster = 0;
        }
      }
    }
    
    const lengthVariationScore = Math.min(sentenceLengthVariations / 3, 1);
    
    // Combine scores
    const volatilityScore = (
      volatilityFromOscillation * 0.5 +
      oscillationScore * 0.3 +
      lengthVariationScore * 0.2
    );
    
    return Math.max(0, Math.min(1, volatilityScore));
  }

  /**
   * Detects silent re-read: message sent with no further cursor/touch after last char
   * Returns true if:
   * - No cursor movement after last insert event
   * - No scroll or selection events
   * - User hovers send button immediately after typing
   */
  detectSilentReRead(events: KeystrokeEvent[], sendHoverTimestamps: number[]): boolean {
    if (events.length < 3) return false;
    
    // Find last insert event (last character typed)
    let lastInsertIndex = -1;
    for (let i = events.length - 1; i >= 0; i--) {
      if (events[i].type === 'insert') {
        lastInsertIndex = i;
        break;
      }
    }
    
    if (lastInsertIndex === -1) return false; // No inserts found
    
    const lastInsertTime = events[lastInsertIndex].timestamp;
    
    // Check for cursor movements after last insert
    const cursorMovesAfterLastInsert = events.slice(lastInsertIndex + 1).some(
      e => e.type === 'cursor_move'
    );
    
    // If there were cursor moves, user likely re-read
    if (cursorMovesAfterLastInsert) return false;
    
    // Check if send button was hovered soon after last insert
    if (sendHoverTimestamps.length > 0) {
      const firstHoverTime = sendHoverTimestamps[0];
      const timeToHover = firstHoverTime - lastInsertTime;
      
      // If hovered within 1 second of last keystroke, likely no re-read
      // If hovered after 2+ seconds, user might have re-read (even without cursor moves)
      if (timeToHover < 1000) {
        return true; // Immediate hover = no re-read
      }
    }
    
    // Also check if there were any events after last insert that suggest review
    // (like pauses, which might indicate reading)
    const eventsAfterLastInsert = events.slice(lastInsertIndex + 1);
    const hasPauseAfterLastInsert = eventsAfterLastInsert.some(
      e => e.type === 'pause' && (e.timestamp - lastInsertTime) > 1500
    );
    
    // If there's a long pause after last insert, user might have re-read
    if (hasPauseAfterLastInsert) return false;
    
    // If no cursor moves, no long pause, and immediate hover = silent re-read scenario
    return !cursorMovesAfterLastInsert && sendHoverTimestamps.length > 0;
  }

  /**
   * Normalizes editing effort for reassurance
   * Detects heavy editing patterns: many rewrites, high deletion rate, cursor repositioning
   * Returns 'heavy' if significant editing effort detected, 'light' otherwise
   */
  computeEditingEffortType(events: KeystrokeEvent[]): 'heavy' | 'light' {
    if (events.length < 10) return 'light';
    
    const insertEvents = events.filter(e => e.type === 'insert');
    const deleteEvents = events.filter(e => e.type === 'delete');
    const cursorMoves = events.filter(e => e.type === 'cursor_move');
    
    if (insertEvents.length === 0) return 'light';
    
    // Calculate deletion rate
    const deletionRate = deleteEvents.length / insertEvents.length;
    
    // Count rewrite patterns (consecutive deletes followed by inserts)
    let rewriteCount = 0;
    let consecutiveDeletes = 0;
    for (let i = 0; i < events.length; i++) {
      if (events[i].type === 'delete') {
        consecutiveDeletes++;
      } else if (events[i].type === 'insert' && consecutiveDeletes >= 3) {
        rewriteCount++;
        consecutiveDeletes = 0;
      } else {
        consecutiveDeletes = 0;
      }
    }
    
    // Count cursor repositioning (significant movements)
    let repositionCount = 0;
    let lastPosition: number | null = null;
    for (const event of cursorMoves) {
      if (event.position !== undefined) {
        if (lastPosition !== null) {
          const distance = Math.abs(event.position - lastPosition);
          if (distance > 5) {
            repositionCount++;
          }
        }
        lastPosition = event.position;
      }
    }
    
    // Thresholds for "heavy" editing
    const hasHighDeletionRate = deletionRate > 0.25; // More than 25% deletions
    const hasMultipleRewrites = rewriteCount >= 3; // 3+ rewrite cycles
    const hasRepositioning = repositionCount >= 2; // 2+ significant cursor moves
    
    // If multiple indicators suggest heavy editing, return 'heavy'
    const heavyIndicators = [hasHighDeletionRate, hasMultipleRewrites, hasRepositioning].filter(Boolean).length;
    
    if (heavyIndicators >= 2) {
      return 'heavy';
    }
    
    // Also check if deletion rate is very high (single strong indicator)
    if (deletionRate > 0.4) {
      return 'heavy';
    }
    
    return 'light';
  }

  /**
   * Detects emotional acceleration (not emotion): rising speed, shorter words, faster punctuation
   * Returns 0-1 score where high = rising emotional energy
   */
  computeEmotionalAcceleration(events: KeystrokeEvent[], message: string): number {
    if (events.length < 10) return 0;
    
    const insertEvents = events.filter(e => e.type === 'insert');
    const pauseEvents = events.filter(e => e.type === 'pause');
    
    if (insertEvents.length < 5) return 0;
    
    // 1. Typing speed acceleration (compare early vs late segments)
    const midPoint = Math.floor(insertEvents.length / 2);
    const earlyInserts = insertEvents.slice(0, midPoint);
    const lateInserts = insertEvents.slice(midPoint);
    
    if (earlyInserts.length === 0 || lateInserts.length === 0) return 0;
    
    const earlyDuration = (earlyInserts[earlyInserts.length - 1].timestamp - earlyInserts[0].timestamp) / 1000 || 0.1;
    const lateDuration = (lateInserts[lateInserts.length - 1].timestamp - lateInserts[0].timestamp) / 1000 || 0.1;
    
    const earlySpeed = earlyInserts.length / earlyDuration;
    const lateSpeed = lateInserts.length / lateDuration;
    
    const speedAcceleration = lateSpeed > earlySpeed ? (lateSpeed - earlySpeed) / Math.max(earlySpeed, 1) : 0;
    const speedAccelerationScore = Math.min(speedAcceleration / 0.5, 1); // Normalize
    
    // 2. Reduced pause duration (pauses getting shorter over time)
    let pauseDurationReduction = 0;
    if (pauseEvents.length >= 2) {
      const earlyPauses = pauseEvents.slice(0, Math.floor(pauseEvents.length / 2));
      const latePauses = pauseEvents.slice(Math.floor(pauseEvents.length / 2));
      
      // Calculate average pause duration (time until next event)
      const calculateAvgPauseDuration = (pauses: KeystrokeEvent[]) => {
        if (pauses.length === 0) return 0;
        const durations: number[] = [];
        for (let i = 0; i < pauses.length; i++) {
          const nextEvent = events.find(e => e.timestamp > pauses[i].timestamp);
          if (nextEvent) {
            durations.push(nextEvent.timestamp - pauses[i].timestamp);
          }
        }
        return durations.length > 0 ? durations.reduce((a, b) => a + b, 0) / durations.length : 0;
      };
      
      const earlyAvgPause = calculateAvgPauseDuration(earlyPauses);
      const lateAvgPause = calculateAvgPauseDuration(latePauses);
      
      if (earlyAvgPause > 0 && lateAvgPause < earlyAvgPause) {
        pauseDurationReduction = (earlyAvgPause - lateAvgPause) / earlyAvgPause;
      }
    }
    const pauseReductionScore = Math.min(pauseDurationReduction, 1);
    
    // 3. Shorter word choices (approximated by character intervals getting shorter)
    let intervalReduction = 0;
    if (insertEvents.length >= 6) {
      const earlyIntervals: number[] = [];
      const lateIntervals: number[] = [];
      
      for (let i = 1; i < Math.floor(insertEvents.length / 2); i++) {
        earlyIntervals.push(insertEvents[i].timestamp - insertEvents[i - 1].timestamp);
      }
      
      for (let i = Math.floor(insertEvents.length / 2) + 1; i < insertEvents.length; i++) {
        lateIntervals.push(insertEvents[i].timestamp - insertEvents[i - 1].timestamp);
      }
      
      if (earlyIntervals.length > 0 && lateIntervals.length > 0) {
        const earlyAvgInterval = earlyIntervals.reduce((a, b) => a + b, 0) / earlyIntervals.length;
        const lateAvgInterval = lateIntervals.reduce((a, b) => a + b, 0) / lateIntervals.length;
        
        if (earlyAvgInterval > 0 && lateAvgInterval < earlyAvgInterval) {
          intervalReduction = (earlyAvgInterval - lateAvgInterval) / earlyAvgInterval;
        }
      }
    }
    const intervalReductionScore = Math.min(intervalReduction, 1);
    
    // 4. Faster punctuation entry (quick punctuation insertions)
    let punctuationSpeedScore = 0;
    if (message.length > 0) {
      const punctuationChars = /[.!?,;:]/g;
      const punctuationMatches = message.match(punctuationChars);
      
      if (punctuationMatches && punctuationMatches.length >= 2) {
        // Find punctuation events and check their intervals
        const punctuationPositions: number[] = [];
        let currentPos = 0;
        for (const char of message) {
          if (/[.!?,;:]/.test(char)) {
            punctuationPositions.push(currentPos);
          }
          currentPos++;
        }
        
        // Find insert events that correspond to punctuation
        const punctuationIntervals: number[] = [];
        for (let i = 1; i < punctuationPositions.length; i++) {
          const pos = punctuationPositions[i];
          const event = insertEvents.find(e => e.position === pos || (e.position !== undefined && Math.abs(e.position - pos) < 2));
          if (event && i > 0) {
            const prevEvent = insertEvents.find(e => {
              const prevPos = punctuationPositions[i - 1];
              return e.position === prevPos || (e.position !== undefined && Math.abs(e.position - prevPos) < 2);
            });
            if (prevEvent) {
              punctuationIntervals.push(event.timestamp - prevEvent.timestamp);
            }
          }
        }
        
        // If punctuation intervals are getting shorter, it suggests acceleration
        if (punctuationIntervals.length >= 2) {
          const earlyPunctIntervals = punctuationIntervals.slice(0, Math.floor(punctuationIntervals.length / 2));
          const latePunctIntervals = punctuationIntervals.slice(Math.floor(punctuationIntervals.length / 2));
          
          if (earlyPunctIntervals.length > 0 && latePunctIntervals.length > 0) {
            const earlyAvg = earlyPunctIntervals.reduce((a, b) => a + b, 0) / earlyPunctIntervals.length;
            const lateAvg = latePunctIntervals.reduce((a, b) => a + b, 0) / latePunctIntervals.length;
            
            if (earlyAvg > 0 && lateAvg < earlyAvg) {
              punctuationSpeedScore = Math.min((earlyAvg - lateAvg) / earlyAvg, 1);
            }
          }
        }
      }
    }
    
    // Combine scores (weighted)
    const accelerationScore = (
      speedAccelerationScore * 0.4 +
      pauseReductionScore * 0.25 +
      intervalReductionScore * 0.25 +
      punctuationSpeedScore * 0.1
    );
    
    return Math.max(0, Math.min(1, accelerationScore));
  }

  /**
   * Detects unproductive revision loops
   * Pattern: Delete → rewrite → delete → rewrite (same region, similar length)
   * Returns 0-1 score where high = stuck in unproductive loop
   */
  detectRevisionLoopScore(events: KeystrokeEvent[]): number {
    if (events.length < 10) return 0;
    
    // Track rewrite cycles: delete clusters followed by insert clusters
    interface RewriteCycle {
      deleteStart: number;
      deleteEnd: number;
      deleteCount: number;
      insertStart: number;
      insertEnd: number;
      insertCount: number;
      position: number; // Approximate position where rewrite happened
      textLength: number; // Length of text at that point
    }
    
    const cycles: RewriteCycle[] = [];
    let currentDeleteStart = -1;
    let currentDeleteCount = 0;
    let currentDeletePosition: number | null = null;
    let currentTextLength = 0;
    
    for (let i = 0; i < events.length; i++) {
      const event = events[i];
      
      if (event.type === 'delete') {
        if (currentDeleteStart === -1) {
          currentDeleteStart = i;
          currentDeletePosition = event.position ?? null;
          currentTextLength = event.textLength ?? 0;
        }
        currentDeleteCount++;
      } else if (event.type === 'insert') {
        if (currentDeleteStart !== -1 && currentDeleteCount >= 3) {
          // Found a delete-insert cycle
          let insertCount = 0;
          let insertEnd = i;
          
          // Count consecutive inserts
          for (let j = i; j < events.length && events[j].type === 'insert'; j++) {
            insertCount++;
            insertEnd = j;
          }
          
          if (insertCount >= 3 && currentDeletePosition !== null) {
            cycles.push({
              deleteStart: currentDeleteStart,
              deleteEnd: currentDeleteStart + currentDeleteCount - 1,
              deleteCount: currentDeleteCount,
              insertStart: i,
              insertEnd,
              insertCount,
              position: currentDeletePosition,
              textLength: currentTextLength,
            });
          }
        }
        // Reset delete tracking
        currentDeleteStart = -1;
        currentDeleteCount = 0;
        currentDeletePosition = null;
      }
    }
    
    if (cycles.length < 2) return 0;
    
    // Group cycles by position (same region = within 10 characters)
    const POSITION_THRESHOLD = 10;
    const LENGTH_SIMILARITY_THRESHOLD = 0.3; // 30% length difference
    
    const positionGroups: RewriteCycle[][] = [];
    
    for (const cycle of cycles) {
      let addedToGroup = false;
      for (const group of positionGroups) {
        const groupPosition = group[0].position;
        if (Math.abs(cycle.position - groupPosition) < POSITION_THRESHOLD) {
          // Check if lengths are similar
          const lengthDiff = Math.abs(cycle.textLength - group[0].textLength) / Math.max(group[0].textLength, 1);
          if (lengthDiff < LENGTH_SIMILARITY_THRESHOLD) {
            group.push(cycle);
            addedToGroup = true;
            break;
          }
        }
      }
      if (!addedToGroup) {
        positionGroups.push([cycle]);
      }
    }
    
    // Find groups with multiple cycles (unproductive loops)
    const loopGroups = positionGroups.filter(group => group.length >= 2);
    
    if (loopGroups.length === 0) return 0;
    
    // Calculate loop score based on:
    // 1. Number of loop groups
    // 2. Number of cycles in each group
    // 3. Temporal proximity (cycles happening close together)
    let totalLoopScore = 0;
    
    for (const group of loopGroups) {
      const cycleCount = group.length;
      const cycleScore = Math.min(cycleCount / 3, 1); // Normalize: 3+ cycles = max score
      
      // Check temporal proximity (cycles within 5 seconds = stronger loop)
      let temporalProximityScore = 0;
      for (let i = 1; i < group.length; i++) {
        const timeDiff = events[group[i].deleteStart].timestamp - events[group[i - 1].insertEnd].timestamp;
        if (timeDiff < 5000) {
          temporalProximityScore += 0.3;
        }
      }
      temporalProximityScore = Math.min(temporalProximityScore, 1);
      
      totalLoopScore += cycleScore * (0.7 + temporalProximityScore * 0.3);
    }
    
    // Normalize: multiple groups increase score
    const normalizedScore = Math.min(totalLoopScore / loopGroups.length, 1);
    
    return Math.max(0, Math.min(1, normalizedScore));
  }

  /**
   * Balances context for sender vs. receiver in cues
   */
  determineContextBalance(signals: BehavioralSignals): 'sender_transparent' | 'receiver_reassurance' | 'balanced' {
    // TODO: Map internal uncertainty to reassurance for receiver
    return 'balanced';
  }

  /**
   * Adaptive trust: adapts cue visibility based on user interaction
   */
  computeAdaptiveVisibilityTrust(cueDismissals: number, cueHovers: number, featureDisables: number): number {
    // TODO: Lower trust if cues dismissed, raise if hovered, instantly zero on disable
    return 1;
  }

  /**
   * Temporal honesty: detects "written quickly" or "composed over time"
   */
  computeTemporalHonesty(events: KeystrokeEvent[], session: WritingSession): 'written_quickly' | 'composed_over_time' | null {
    // TODO: Compare total duration, rhythm, edits
    return null;
  }

  /**
   * Cognitive closure: did the user close out or just stop?
   */
  detectCognitiveClosure(events: KeystrokeEvent[], session: WritingSession): 'closure_strong' | 'closure_weak' | null {
    // TODO: Ending punctuation, final pause, last edit
    return null;
  }

  private readonly RAPID_REWRITE_THRESHOLD_MS = 2000;
  private readonly SENTENCE_RESTART_THRESHOLD = 0.3; // 30% of text deleted
  private readonly MID_SENTENCE_PAUSE_THRESHOLD_MS = 1500;

  /**
   * Detects sentence restarts by analyzing deletion patterns
   * A sentence restart occurs when significant text is deleted and rewritten
   */
  detectSentenceRestarts(events: KeystrokeEvent[], currentLength: number): number {
    let restartCount = 0;
    let consecutiveDeletes = 0;
    let deleteStartPosition: number | null = null;
    let lastDeleteTime = 0;
    let textLengthBeforeDelete = currentLength;

    for (let i = events.length - 1; i >= 0; i--) {
      const event = events[i];

      if (event.type === 'delete') {
        if (consecutiveDeletes === 0) {
          deleteStartPosition = event.position || 0;
          lastDeleteTime = event.timestamp;
          textLengthBeforeDelete = event.textLength || currentLength;
        }
        consecutiveDeletes++;
      } else if (event.type === 'insert') {
        if (consecutiveDeletes > 0) {
          const timeSinceDelete = event.timestamp - lastDeleteTime;
          const deletedRatio = consecutiveDeletes / Math.max(textLengthBeforeDelete, 1);

          // Sentence restart: significant deletion followed by rewrite
          if (
            deletedRatio >= this.SENTENCE_RESTART_THRESHOLD &&
            timeSinceDelete < 5000 && // Rewritten within 5 seconds
            consecutiveDeletes >= 10 // At least 10 characters deleted
          ) {
            restartCount++;
          }

          consecutiveDeletes = 0;
          deleteStartPosition = null;
        }
      } else if (event.type === 'cursor_move') {
        // Cursor movement might indicate repositioning for rewrite
        if (consecutiveDeletes > 0 && deleteStartPosition !== null) {
          const movedDistance = Math.abs((event.position || 0) - deleteStartPosition);
          if (movedDistance > 5) {
            // Significant cursor movement during deletion suggests repositioning
            consecutiveDeletes = 0;
            deleteStartPosition = null;
          }
        }
      }
    }

    return restartCount;
  }

  /**
   * Detects rapid delete-rewrite loops
   * These are patterns where text is deleted and rewritten multiple times quickly
   */
  detectRapidRewriteLoops(events: KeystrokeEvent[]): number {
    let loopCount = 0;
    const rewriteWindows: Array<{ start: number; end: number; deleteCount: number; insertCount: number }> = [];

    let windowStart = 0;
    let deleteCount = 0;
    let insertCount = 0;

    for (let i = 0; i < events.length; i++) {
      const event = events[i];

      if (event.type === 'delete') {
        deleteCount++;
      } else if (event.type === 'insert') {
        insertCount++;
      }

      // Check if we've completed a potential rewrite cycle
      if (i > 0 && events[i - 1].type === 'insert' && event.type === 'delete') {
        // Started deleting after inserting - potential rewrite cycle
        const timeWindow = event.timestamp - events[windowStart].timestamp;

        if (timeWindow <= this.RAPID_REWRITE_THRESHOLD_MS && deleteCount > 3 && insertCount > 3) {
          rewriteWindows.push({
            start: windowStart,
            end: i,
            deleteCount,
            insertCount,
          });
        }

        windowStart = i;
        deleteCount = 1;
        insertCount = 0;
      }
    }

    // Count distinct rapid rewrite loops
    loopCount = rewriteWindows.filter(
      (window, index) =>
        index === 0 ||
        window.start - rewriteWindows[index - 1].end > this.RAPID_REWRITE_THRESHOLD_MS
    ).length;

    return loopCount;
  }

  /**
   * Detects pauses that occur mid-sentence (not at the beginning or end)
   */
  detectMidSentencePauses(
    events: KeystrokeEvent[],
    currentLength: number,
    sentenceBoundaries: number[]
  ): number {
    let midSentencePauseCount = 0;

    for (let i = 0; i < events.length; i++) {
      const event = events[i];

      if (event.type === 'pause' && event.position !== undefined) {
        const position = event.position;

        // Check if pause is not at the start (first 10%) or end (last 10%)
        const startThreshold = currentLength * 0.1;
        const endThreshold = currentLength * 0.9;

        if (position > startThreshold && position < endThreshold) {
          // Check if pause is not at a sentence boundary
          const isAtBoundary = sentenceBoundaries.some(
            boundary => Math.abs(position - boundary) < 3
          );

          if (!isAtBoundary) {
            midSentencePauseCount++;
          }
        }
      }
    }

    return midSentencePauseCount;
  }

  /**
   * Detects cursor repositioning patterns
   * Tracks when cursor moves significantly during composition
   */
  detectCursorRepositioning(events: KeystrokeEvent[]): number {
    let repositionCount = 0;
    let lastPosition: number | null = null;

    for (const event of events) {
      if (event.type === 'cursor_move' && event.position !== undefined) {
        if (lastPosition !== null) {
          const distance = Math.abs(event.position - lastPosition);

          // Significant cursor movement (more than 5 characters)
          if (distance > 5) {
            repositionCount++;
          }
        }
        lastPosition = event.position;
      }
    }

    return repositionCount;
  }

  /**
   * Estimates sentence boundaries based on text patterns
   * This is a simple heuristic - in production, might use NLP
   */
  estimateSentenceBoundaries(text: string): number[] {
    const boundaries: number[] = [];
    const sentenceEnders = /[.!?]\s+/g;
    let match;

    while ((match = sentenceEnders.exec(text)) !== null) {
      boundaries.push(match.index + match[0].length);
    }

    return boundaries;
  }
}

