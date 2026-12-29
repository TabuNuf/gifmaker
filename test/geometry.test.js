import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HANDLES, fitWithin, keepInside, largestInside, move, proportionsOf, resize, resizeTo, shapeOf, shapes, squareFromPoints, toPixels, withRatio,
} from '../src/domain/geometry/index.js';

const picture = { width: 1280, height: 640 };
const minW = 64 / 1280;
const minH = 64 / 640;
const square = { x: 0.25, y: 0.25, width: 0.5, height: 0.5 };

function near(actual, expected) {
  for (const key of ['x', 'y', 'width', 'height']) {
    assert.ok(Math.abs(actual[key] - expected[key]) < 1e-9, `${key}: ${actual[key]} not ${expected[key]}`);
  }
}
const rect = (x, y, width, height) => ({ x, y, width, height });

test('move shifts a square and stops at the edges', () => {
  near(move(square, 0.1, -0.1), rect(0.35, 0.15, 0.5, 0.5));
  near(move(square, 2, 2), rect(0.5, 0.5, 0.5, 0.5));
  near(move(square, -2, -2), rect(0, 0, 0.5, 0.5));
});

test('resize moves only the edges of the handle', () => {
  const expected = {
    n: rect(0.25, 0.35, 0.5, 0.4),
    ne: rect(0.25, 0.35, 0.6, 0.4),
    e: rect(0.25, 0.25, 0.6, 0.5),
    se: rect(0.25, 0.25, 0.6, 0.6),
    s: rect(0.25, 0.25, 0.5, 0.6),
    sw: rect(0.35, 0.25, 0.4, 0.6),
    w: rect(0.35, 0.25, 0.4, 0.5),
    nw: rect(0.35, 0.35, 0.4, 0.4),
  };
  for (const handle of HANDLES) near(resize(square, handle, 0.1, 0.1, picture), expected[handle]);
});

test('resize stops at the picture and at 64 pixels, at every handle', () => {
  for (const handle of HANDLES) {
    const west = handle.includes('w');
    const east = handle.includes('e');
    const north = handle.includes('n');
    const south = handle.includes('s');
    // Outwards, far past the picture.
    const grown = resize(square, handle, west ? -9 : 9, north ? -9 : 9, picture);
    near(grown, rect(
      west ? 0 : 0.25,
      north ? 0 : 0.25,
      west || east ? 0.75 : 0.5,
      north || south ? 0.75 : 0.5,
    ));
    // Inwards, far past the opposite edge.
    const shrunk = resize(square, handle, west ? 9 : -9, north ? 9 : -9, picture);
    near(shrunk, rect(
      west ? 0.75 - minW : 0.25,
      north ? 0.75 - minH : 0.25,
      west || east ? minW : 0.5,
      north || south ? minH : 0.5,
    ));
  }
});

test('an unknown handle is refused', () => {
  assert.throws(() => resize(square, 'x', 0, 0, picture), /geometry\.handle/);
});

test('a square too small or outside is brought to 64 pixels inside the picture', () => {
  near(keepInside(rect(0.99, -0.5, 0.01, 2), picture), rect(1 - minW, 0, minW, 1));
  near(resize(rect(0.999, 0.999, 0.001, 0.001), 'e', 0, 0, picture), rect(1 - minW, 1 - minH, minW, minH));
});

test('two dragged points make a square, in any direction', () => {
  const a = { x: 0.2, y: 0.3 };
  const b = { x: 0.6, y: 0.8 };
  near(squareFromPoints(a, b, picture), rect(0.2, 0.3, 0.4, 0.5));
  near(squareFromPoints(b, a, picture), rect(0.2, 0.3, 0.4, 0.5));
  near(squareFromPoints({ x: -1, y: 2 }, b, picture), rect(0, 0.8, 0.6, 0.2));
});

test('a drawn square is at least 64 pixels, grown the way of the drag', () => {
  const at = { x: 0.5, y: 0.5 };
  near(squareFromPoints(at, at, picture), rect(0.5, 0.5, minW, minH));
  near(squareFromPoints(at, { x: 0.49, y: 0.49 }, picture), rect(0.5 - minW, 0.5 - minH, minW, minH));
  near(squareFromPoints({ x: 1, y: 1 }, { x: 1, y: 1 }, picture), rect(1 - minW, 1 - minH, minW, minH));
});

test('pixels are even and inside the picture', () => {
  assert.deepEqual(toPixels(square, picture), rect(320, 160, 640, 320));
  assert.deepEqual(toPixels(rect(0, 0, 1, 1), { width: 1921, height: 1081 }), rect(0, 0, 1920, 1080));
  for (const size of [{ width: 1280, height: 720 }, { width: 855, height: 481 }, { width: 50, height: 40 }]) {
    for (let start = 0; start <= 1; start += 0.037) {
      for (const length of [0.001, 0.111, 0.333, 0.999, 1]) {
        const p = toPixels(rect(start, start, length, length), size);
        for (const value of Object.values(p)) assert.equal(value % 2, 0, JSON.stringify(p));
        assert.ok(p.x >= 0 && p.y >= 0 && p.x + p.width <= size.width && p.y + p.height <= size.height);
        assert.ok(p.width >= Math.min(64, size.width - 1) && p.height >= Math.min(64, size.height - 1));
      }
    }
  }
});

test('a picture under 64 pixels allows only all of it', () => {
  near(keepInside(rect(0.5, 0.5, 0.1, 0.1), { width: 50, height: 40 }), rect(0, 0, 1, 1));
});

const full = { width: 1920, height: 1080 };
const ratioOf = (square, of) => (square.width * of.width) / (square.height * of.height);
const inside = (square) => square.x >= -1e-9 && square.y >= -1e-9 && square.x + square.width <= 1 + 1e-9 && square.y + square.height <= 1 + 1e-9;

test('the largest square of each shape lies in the middle, or around another square', () => {
  assert.deepEqual(shapes.map(({ id }) => id), ['landscape', 'square', 'portrait', 'vertical', 'itch-cover']);
  assert.ok(Object.isFrozen(shapes) && shapes.every(Object.isFrozen));
  assert.equal(shapeOf('oval'), null);
  const tall = largestInside(shapeOf('vertical'), full);
  assert.deepEqual(toPixels(tall, full), rect(656, 0, 608, 1080));
  near(largestInside(shapeOf('square'), full, rect(0, 0, 0.1, 0.1)), rect(0, 0, 1080 / 1920, 1));
  assert.deepEqual(toPixels(largestInside(shapeOf('itch-cover'), full), full), rect(280, 0, 1360, 1080));
  assert.deepEqual(toPixels(largestInside(shapeOf('landscape'), { width: 1080, height: 1920 }), { width: 1080, height: 1920 }),
    rect(0, 656, 1080, 608));
});

test('a locked square keeps its shape inside the picture at every handle', () => {
  for (const size of [full, { width: 360, height: 640 }, { width: 120, height: 200 }]) {
    for (const shape of shapes) {
      const ratio = shape.width / shape.height;
      const start = fitWithin(rect(0.3, 0.3, 0.4, 0.4), shape, size);
      for (const handle of HANDLES) {
        for (const delta of [-9, -0.05, 0.05, 9]) {
          const made = resize(start, handle, delta, delta, size, shape);
          const where = `${shape.id} ${handle} ${delta} on ${size.width}: ${JSON.stringify(made)}`;
          assert.ok(Math.abs(ratioOf(made, size) - ratio) < 1e-6 && inside(made), where);
          assert.ok(Math.min(made.width * size.width, made.height * size.height) >= 64 - 1e-6, where);
        }
      }
    }
  }
});

test('a corner keeps the opposite one, and a side handle grows the other axis around its middle', () => {
  const shape = shapeOf('square');
  const start = rect(0.25, 0.25, 0.25, 0.25 * (1920 / 1080));
  const corner = resize(start, 'nw', -0.05, 0, full, shape);
  near({ x: corner.x + corner.width, y: corner.y + corner.height, width: 0, height: 0 },
    { x: 0.5, y: start.y + start.height, width: 0, height: 0 });
  near({ ...corner, x: 0, y: 0 }, rect(0, 0, 0.3, 0.3 * (1920 / 1080)));
  const side = resize(start, 'e', 0.05, 0, full, shape);
  assert.equal(side.x, 0.25);
  assert.ok(Math.abs(side.y + side.height / 2 - (start.y + start.height / 2)) < 1e-9 && side.height > start.height);
});

test('a free square keeps the proportions it has, at every handle', () => {
  const start = rect(0.3, 0.3, 0.37, 0.21);
  const shape = proportionsOf(start, full);
  near(resize(start, 'se', 0, 0, full, shape), start);
  for (const handle of HANDLES) {
    for (const delta of [-9, -0.05, 0.05, 9]) {
      const made = resize(start, handle, delta, delta, full, shape);
      assert.ok(Math.abs(ratioOf(made, full) - ratioOf(start, full)) < 1e-6 && inside(made), `${handle} ${delta}`);
    }
  }
});

test('a square that has the shape is left as it is, and a picture too small keeps the shape', () => {
  const made = largestInside(shapeOf('vertical'), full);
  assert.deepEqual(fitWithin(made, shapeOf('vertical'), full), made);
  const small = { width: 100, height: 200 };
  const wide = fitWithin(rect(0, 0, 1, 1), shapeOf('landscape'), small);
  near(wide, rect(0, (1 - 56.25 / 200) / 2, 1, 56.25 / 200));
});

test('a ratio keeps the width where there is room, around the same middle', () => {
  const start = resizeTo(rect(0.25, 0.25, 0.5, 0.5), { width: 1280, height: 600 }, full);
  assert.deepEqual(toPixels(withRatio(start, 16 / 10, full), full), rect(320, 140, 1280, 800));
  assert.deepEqual(toPixels(withRatio(rect(0, 0, 1, 1), 16 / 10, full), full), rect(96, 0, 1728, 1080));
  for (const ratio of [0.001, 1000]) {
    const made = withRatio(start, ratio, full);
    assert.ok(inside(made) && Math.min(made.width * full.width, made.height * full.height) > 0, String(ratio));
  }
});

test('a size in pixels is kept to the pixel, even, and inside the picture', () => {
  const sizes = [[1280, 800, 1280, 800], [501, 333, 502, 334], [1, 99999, 64, 1080]];
  for (const [width, height, across, down] of sizes) {
    for (const start of [rect(0.25, 0.25, 0.5, 0.5), rect(0.9, 0.9, 0.1, 0.1)]) {
      const made = resizeTo(start, { width, height }, full);
      const pixels = toPixels(made, full);
      assert.deepEqual([pixels.width, pixels.height], [across, down]);
      assert.ok(inside(made));
    }
  }
});
