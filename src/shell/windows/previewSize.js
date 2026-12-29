// The size the preview window opens at: the clip's shape, between the least and the most.
export const LEAST = Object.freeze({ width: 320, height: 240 });
const MOST = Object.freeze({ width: 960, height: 720 });

const within = (value, side) => Math.round(Math.min(Math.max(value, LEAST[side]), MOST[side]));

// One screen pixel for each of the clip's while that fits. A shape too long or tall for both limits gets black beside it.
export function previewSize({ width, height }) {
  const wanted = Math.max(1, LEAST.width / width, LEAST.height / height);
  const scale = Math.min(MOST.width / width, MOST.height / height, wanted);
  return { width: within(width * scale, 'width'), height: within(height * scale, 'height') };
}
