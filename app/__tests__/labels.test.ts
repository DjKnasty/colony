import { countNoun } from '../src/ui/labels';

describe('[labels]', () => {
  test('0, 1, and 2 use the singular only for exactly one', () => {
    expect(countNoun(0, 'rival')).toBe('0 rivals');
    expect(countNoun(1, 'rival')).toBe('1 rival');
    expect(countNoun(2, 'rival')).toBe('2 rivals');
  });
});
