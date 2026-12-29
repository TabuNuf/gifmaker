// The order a loop is played in. One play is a forward pass, and with back and forth a backward one too.

// The kind of the pass at `index`, or null when the plays are over. 0 plays never end.
// `turns` is false for a clip too long to be turned around, which then only goes forward.
export function passAt(index, { plays, direction }, turns = true) {
  const passes = direction === 'bounce' && turns ? 2 : 1;
  if (plays && index >= plays * passes) return null;
  return passes === 2 && index % 2 === 1 ? 'backward' : 'forward';
}
