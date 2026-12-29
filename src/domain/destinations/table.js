// The sites and their limits, in the design doc's order. 1 MB is 1,000,000 bytes.

const MB = 1_000_000;
const CHECKED = '2026-12-29';
const X_DOCS = 'https://docs.x.com/x-api/media/quickstart/best-practices';
const STEAM_DOCS = 'https://partner.steamgames.com/doc';
const BLUESKY_CODE = 'https://github.com/bluesky-social/social-app/blob/main/src/lib/constants.ts';
const INSTAGRAM_DOCS = 'https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/media';

const GIF_FIRST = ['gif', 'mp4'];
const MP4_FIRST = ['mp4', 'gif'];

function freeze(value) {
  if (value && typeof value === 'object') Object.values(value).forEach(freeze);
  return Object.freeze(value);
}

function row(id, formats, width, bytes, soundStartsOn, source, limits = {}) {
  return { id, formats: [...formats], firstFormat: formats[0], width, bytes, soundStartsOn, source, checked: CHECKED, offers: [], ...limits };
}

export const destinations = freeze([
  row('steam-store', GIF_FIRST, 1170, { gif: 5 * MB, mp4: 5 * MB }, false,
    `${STEAM_DOCS}/store/page/description`, { maxSeconds: 12, pageBytes: 15 * MB, offers: ['landscape'] }),
  row('steam-event', ['gif'], 800, { gif: 5 * MB }, false, `${STEAM_DOCS}/marketing/event_tools`, { offers: ['landscape'] }),
  row('itch-cover', ['gif'], 630, { gif: 3 * MB }, false, 'Image guides and itch.io forum posts',
    { exact: { width: 630, height: 500 }, offers: ['itch-cover'] }),
  row('itch-page', ['gif'], 960, { gif: 3 * MB }, false, 'Image guides and itch.io forum posts'),
  row('x', GIF_FIRST, 1280, { gif: 15 * MB, mp4: 50 * MB }, true, X_DOCS,
    { gif: { maxHeight: 1080, maxFrames: 350, maxTotalPixels: 300 * MB } }),
  row('bluesky', MP4_FIRST, 1280, { gif: 20 * MB, mp4: 20 * MB }, true, BLUESKY_CODE, { maxSeconds: 600, offers: ['landscape'] }),
  row('mastodon', MP4_FIRST, 1280, { gif: 16 * MB, mp4: 16 * MB }, false,
    'https://docs.joinmastodon.org/user/posting/', { gif: { maxFramePixels: 1280 * 720 }, offers: ['landscape'] }),
  row('instagram', ['mp4'], 1080, { mp4: 50 * MB }, true, INSTAGRAM_DOCS, { minSeconds: 3, minFramesPerSecond: 23, offers: ['vertical'] }),
  row('facebook', MP4_FIRST, 1080, { gif: 10 * MB, mp4: 50 * MB }, true,
    'https://www.ayrshare.com/docs/media-guidelines/facebook-pages',
    { offers: ['portrait'] }),
  row('reddit', GIF_FIRST, 1080, { gif: 20 * MB, mp4: 50 * MB }, true, 'Third-party guides, which disagree'),
  row('anywhere', GIF_FIRST, 800, { gif: 10 * MB, mp4: 10 * MB }, true, 'None: our own limit'),
]);
