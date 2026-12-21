/** Labels describe the answer's source, never imply a measured token cost. */
export function aiProviderLabel(mode?: string): string {
  if (mode === 'gemini' || mode === 'hybrid-gemini') return 'Nguồn: Gemini.';
  if (mode === 'ollama' || mode === 'hybrid-ollama') return 'Nguồn: Ollama.';
  if (mode === 'fallback' || mode?.startsWith('local-')) return 'Nguồn: nội bộ / nhập tay.';
  return 'Nguồn: chưa xác định.';
}
