// The recording's picture. While a seek runs only the newest wanted time is kept, so scrubbing stays live.
export function createVideo({ onTime }) {
  const element = document.createElement('video');
  element.preload = 'auto';
  let url = '';
  let wanted = null;
  let seconds = 0;

  const time = () => wanted ?? element.currentTime;
  const report = () => onTime(time());
  const follow = () => {
    report();
    if (!element.paused) requestAnimationFrame(follow);
  };
  element.addEventListener('play', follow);
  element.addEventListener('pause', report);
  element.addEventListener('seeked', () => {
    if (wanted !== null && Math.abs(element.currentTime - wanted) > 1e-4) element.currentTime = wanted;
    else wanted = null;
    report();
  });

  return {
    element,
    time,
    playing: () => !element.paused,
    load(next, length) {
      if (next === url) return;
      url = next;
      wanted = null;
      seconds = length;
      element.src = next;
      report();
    },
    // Stops playing and lets the recording go.
    unload() {
      if (!url) return;
      url = '';
      wanted = null;
      element.pause();
      element.removeAttribute('src');
      element.load();
    },
    seek(to) {
      wanted = Math.min(Math.max(to, 0), seconds);
      if (!element.seeking) element.currentTime = wanted;
      report();
    },
    pause: () => element.pause(),
    toggle() {
      if (!url) return;
      if (element.paused) element.play().catch(() => {});
      else element.pause();
    },
  };
}
