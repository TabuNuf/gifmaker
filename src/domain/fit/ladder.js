// The GIF quality steps, best first: colour detail goes first, then smoothness, then sharpness.

const step = (framesPerSecond, quality, widthPercent) => Object.freeze({ framesPerSecond, quality, widthPercent });

export const ladder = Object.freeze([
  step(25, 95, 100),
  step(25, 90, 100),
  step(25, 80, 100),
  step(25, 70, 100),
  step(20, 70, 100),
  step(20, 60, 100),
  step(15, 60, 100),
  step(15, 60, 85),
  step(15, 60, 70),
  step(15, 50, 70),
  step(15, 40, 70),
  step(15, 40, 50),
]);
