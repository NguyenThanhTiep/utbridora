/** Labels describe the answer's source, never imply a measured token cost. */
export function aiProviderLabel(mode?: string): string {
  if (mode === 'gemini' || mode === 'hybrid-gemini' || mode === 'ollama' || mode === 'hybrid-ollama' || mode === 'fallback' || mode?.startsWith('local-')) {
    return 'Nguồn: AI UTBridora.';
  }
  return 'Nguồn: AI UTBridora.';
}
