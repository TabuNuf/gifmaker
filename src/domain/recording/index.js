// A recording's facts. It is read once and never changes.
const isWhole = (value) => Number.isInteger(value) && value >= 2;
const isPositive = (value) => Number.isFinite(value) && value > 0;

const CHECKS = {
  path: (value) => typeof value === 'string' && value !== '',
  width: isWhole,
  height: isWhole,
  seconds: isPositive,
  framesPerSecond: isPositive,
  hasSound: (value) => typeof value === 'boolean',
};

// Throws a RangeError whose message is the key of the first fact that is wrong.
export function createRecording(facts) {
  const entries = Object.entries(CHECKS).map(([name, check]) => {
    if (!check(facts?.[name])) throw new RangeError(`recording.${name}`);
    return [name, facts[name]];
  });
  return Object.freeze(Object.fromEntries(entries));
}
