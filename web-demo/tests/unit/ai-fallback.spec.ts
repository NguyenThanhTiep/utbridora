import {test, expect} from '@playwright/test';
import {reviewAfterAi, tasksAfterAi, isGeneratedAi, aiSourceLabel} from '../../src/modules/internship/aiFallback';
import {aiProviderLabel} from '../../src/aiSource';

for (const mode of ['local-fallback', 'fallback', 'disabled', 'unknown']) {
  test(`${mode} keeps the latest review and task draft without mutating either input`, () => {
    const draft = [{title: 'My edited task', assignees: ['in-scope']}];
    const incoming = [{title: 'Local suggestion', assignees: ['other']}];
    expect(reviewAfterAi(mode, 'Latest manual review', 'Local suggestion')).toBe('Latest manual review');
    expect(tasksAfterAi(mode, draft, incoming)).toBe(draft);
    expect(incoming[0].title).toBe('Local suggestion');
    expect(isGeneratedAi(mode)).toBe(false);
    expect(aiSourceLabel(mode)).toContain('Giữ bản nháp');
  });
}
test('chatbot and planner identify their source without claiming unmeasured zero token usage', () => {
  expect(aiProviderLabel('hybrid-gemini')).toBe('Nguồn: Gemini.');
  expect(aiProviderLabel('hybrid-ollama')).toBe('Nguồn: Ollama.');
  expect(aiProviderLabel('local-ml')).toContain('nội bộ');
  expect(aiProviderLabel(undefined)).toContain('chưa xác định');
  for (const mode of ['hybrid-gemini', 'hybrid-ollama', 'local-ml', 'unknown']) expect(aiProviderLabel(mode)).not.toContain('0 token');
});
test('an empty draft can use a local suggestion and stay editable', () => {
  expect(reviewAfterAi('local-fallback', '', 'Local suggestion')).toBe('Local suggestion');
  const incoming = [{title: 'Local task'}];
  expect(tasksAfterAi('fallback', [], incoming)).toBe(incoming);
});
for (const mode of ['gemini', 'ollama']) {
  test(`${mode} retains the existing explicit generation flow and identifies its source`, () => {
    expect(isGeneratedAi(mode)).toBe(true);
    expect(reviewAfterAi(mode, 'Before', 'Suggestion')).toBe('Suggestion');
    expect(tasksAfterAi(mode, ['Before'], ['Suggestion'])).toEqual(['Suggestion']);
    expect(aiSourceLabel(mode).toLowerCase()).toContain(mode);
  });
}
