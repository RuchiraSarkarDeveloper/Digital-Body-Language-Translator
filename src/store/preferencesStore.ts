import { UserPreferences } from '../types/behavioral';

const STORAGE_KEY = 'dbl_preferences';

const defaultPreferences: UserPreferences = {
  enabled: true,
  showCuesToSelf: true,
  showCuesToOthers: false,
  minConfidence: 'medium',
};

export function loadPreferences(): UserPreferences {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      return { ...defaultPreferences, ...JSON.parse(stored) };
    }
  } catch (error) {
    console.warn('Failed to load preferences:', error);
  }
  return defaultPreferences;
}

export function savePreferences(preferences: UserPreferences): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
  } catch (error) {
    console.warn('Failed to save preferences:', error);
  }
}
