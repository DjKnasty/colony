import { MAP_GRADE } from '../src/render/grade';

describe('[camera]', () => {
  test('MAP_GRADE is 20 floats and leaves alpha unchanged', () => {
    expect(MAP_GRADE).toHaveLength(20);
    expect(MAP_GRADE.slice(15)).toEqual([0, 0, 0, 1, 0]);
  });
});
