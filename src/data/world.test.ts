
describe('parseWorldCoords', () => {
  const { parseWorldCoords, WORLD_SIZE } = require('./world');
  it('reads the common ways of writing a tile and rejects the rest', () => {
    expect(parseWorldCoords('80, 45')).toEqual({ x: 80, y: 45 });
    expect(parseWorldCoords(' 7 9 ')).toEqual({ x: 7, y: 9 });
    expect(parseWorldCoords('x12 y30')).toEqual({ x: 12, y: 30 });
    expect(parseWorldCoords('Iris')).toBeNull();
    expect(parseWorldCoords(`${WORLD_SIZE}, 1`)).toBeNull();
  });
});
