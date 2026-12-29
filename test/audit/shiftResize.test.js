// Shift while a free square is resized, in the real app.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { makeVideo, realMedia } from '../support/realMedia.js';
import { startApp } from '../support/runningApp.js';
import { scratchFolder } from '../support/scratch.js';
import { draw, openRecording, rect } from '../support/steps.js';

const SHIFT = 8;

test('Shift keeps the proportions of a free square, also when pressed or let go in the middle of a drag', async (t) => {
  const home = await scratchFolder(t);
  const { tools } = await realMedia(home);
  const path = await makeVideo(tools, join(home, 'Boss.mp4'), { width: 1920, height: 1080 });
  const app = await startApp(home);
  t.after(app.stop);
  const { page } = app;
  await openRecording(page, path);
  await draw(page, [0.2, 0.2], [0.5, 0.5], 'Boss');

  const ratio = async () => {
    const { width, height } = await rect(page, '.square');
    return width / height;
  };
  const start = await ratio();
  const corner = async () => {
    const { x, y, width, height } = await rect(page, '.handle-se');
    return [x + width / 2, y + height / 2];
  };
  const close = (actual) => assert.ok(Math.abs(actual - start) < 0.03, `${actual} is not ${start}`);

  const before = await rect(page, '.square');
  let [x, y] = await corner();
  await page.dragWith({ modifiers: SHIFT }, [x, y], [x + 30, y], [x + 60, y]);
  assert.ok((await rect(page, '.square')).width > before.width + 50);
  close(await ratio());

  [x, y] = await corner();
  const mouse = (type, at, buttons = 1) => page.call('Input.dispatchMouseEvent', { type, x: at[0], y: at[1], button: 'left', buttons, clickCount: 1 });
  const shift = (type, modifiers) => page.call('Input.dispatchKeyEvent', { type, key: 'Shift', code: 'ShiftLeft', modifiers, windowsVirtualKeyCode: 16 });
  await mouse('mousePressed', [x, y]);
  await mouse('mouseMoved', [x + 60, y]);
  const free = await ratio();
  assert.ok(free > start + 0.1, `${free} is still ${start}`);
  await shift('keyDown', SHIFT);
  close(await ratio());
  await shift('keyUp', 0);
  assert.ok(Math.abs(await ratio() - free) < 0.01);
  await mouse('mouseReleased', [x + 60, y], 0);
  assert.deepEqual(page.problems, []);
});
