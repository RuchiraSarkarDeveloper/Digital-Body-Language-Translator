import { WritingBehaviorState, WritingStateMachine } from '../types/behavioral';

export class WritingBehaviorStateMachine {
  private stateMachine: WritingStateMachine;
  private readonly STATE_HISTORY_LIMIT = 50;

  constructor() {
    this.stateMachine = {
      currentState: 'idle',
      stateHistory: [],
      transitions: new Map([
        ['idle', ['typing_steady', 'typing_burst']],
        ['typing_steady', ['typing_burst', 'editing', 'pausing', 'repositioning', 'hesitating']],
        ['typing_burst', ['typing_steady', 'editing', 'rewriting', 'pausing']],
        ['editing', ['typing_steady', 'rewriting', 'repositioning', 'hesitating']],
        ['pausing', ['typing_steady', 'typing_burst', 'hesitating', 'idle']],
        ['rewriting', ['typing_steady', 'editing', 'hesitating']],
        ['repositioning', ['typing_steady', 'editing', 'rewriting']],
        ['hesitating', ['typing_steady', 'editing', 'pausing']],
      ]),
    };
  }

  transition(newState: WritingBehaviorState): boolean {
    const allowedTransitions = this.stateMachine.transitions.get(
      this.stateMachine.currentState
    ) || [];

    if (allowedTransitions.includes(newState) || newState === 'idle') {
      const timestamp = Date.now();
      this.stateMachine.currentState = newState;
      this.stateMachine.stateHistory.push({ state: newState, timestamp });

      // Limit history size
      if (this.stateMachine.stateHistory.length > this.STATE_HISTORY_LIMIT) {
        this.stateMachine.stateHistory.shift();
      }

      return true;
    }

    return false;
  }

  getCurrentState(): WritingBehaviorState {
    return this.stateMachine.currentState;
  }

  getStateHistory(): Array<{ state: WritingBehaviorState; timestamp: number }> {
    return [...this.stateMachine.stateHistory];
  }

  reset(): void {
    this.stateMachine = {
      currentState: 'idle',
      stateHistory: [],
      transitions: this.stateMachine.transitions,
    };
  }

  inferStateFromSignals(
    typingSpeed: number,
    deletionRate: number,
    pauseCount: number,
    rewriteCount: number,
    burstiness: number
  ): WritingBehaviorState {
    if (pauseCount > 3 && deletionRate > 0.2) {
      return 'hesitating';
    }
    if (rewriteCount > 2) {
      return 'rewriting';
    }
    if (deletionRate > 0.3) {
      return 'editing';
    }
    if (burstiness > 0.7 && typingSpeed > 5) {
      return 'typing_burst';
    }
    if (pauseCount > 2) {
      return 'pausing';
    }
    if (typingSpeed > 0 && typingSpeed < 3) {
      return 'typing_steady';
    }

    return 'typing_steady';
  }
}

