import { describe, expect, it } from 'vitest';
import { getDirection } from '@mandab/i18n';
describe('mobile locale direction', () => {
  it('uses RTL for Arabic', () => expect(getDirection('ar')).toBe('rtl'));
  it('uses LTR for English', () => expect(getDirection('en')).toBe('ltr'));
});
