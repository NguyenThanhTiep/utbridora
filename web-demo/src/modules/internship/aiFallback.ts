import {aiProviderLabel} from '../../aiSource';
/** Provider failure/disabled/quota must leave a user's existing draft available for manual work. */
export function isGeneratedAi(mode: string): boolean { return mode === 'gemini' || mode === 'ollama'; }
export function reviewAfterAi(mode: string, current: string, suggestion: string): string {
  return !isGeneratedAi(mode) && current.length > 0 ? current : suggestion;
}
export function tasksAfterAi<T>(mode: string, current: T[], suggestion: T[]): T[] {
  return !isGeneratedAi(mode) && current.length > 0 ? current : suggestion;
}
export function aiSourceLabel(mode: string): string {
  return aiProviderLabel(mode) + (isGeneratedAi(mode) ? '' : ' Giữ bản nháp hiện có.');
}
