import { describe, expect, it } from 'vitest';
import { getDirection } from '@mandab/i18n';
describe('web locale direction', () => {
  it('sets Arabic to RTL', () => expect(getDirection('ar')).toBe('rtl'));
  it('sets English to LTR', () => expect(getDirection('en')).toBe('ltr'));
});
