// The ready-made proportions a square can be locked to, as width to height in recording pixels.
const shape = (id, width, height) => Object.freeze({ id, width, height });

export const shapes = Object.freeze([
  shape('landscape', 16, 9),
  shape('square', 1, 1),
  shape('portrait', 4, 5),
  shape('vertical', 9, 16),
  shape('itch-cover', 630, 500),
]);

// Null for an id that is none of them.
export const shapeOf = (id) => shapes.find((each) => each.id === id) ?? null;
