// The selected clip's loop: how often it plays, which way, and what an MP4 cannot take over.
import { select } from '../components/index.js';
import { words } from '../words.js';

const PLAYS = [0, 1, 2, 3, 5];
const DIRECTIONS = ['forward', 'bounce'];

export function createLoopControl({ send, clipId }) {
  const element = document.createElement('div');
  element.className = 'loop';
  element.appendChild(document.createElement('h2')).textContent = words.loop.title;
  const choose = () => send({
    type: 'setLoop', id: clipId(), plays: Number(plays.input.value), direction: direction.input.value,
  });
  const plays = select({
    label: words.loop.plays,
    options: PLAYS.map((value) => ({ value, label: words.loop.count(value) })),
    onChange: choose,
  });
  const direction = select({
    label: words.loop.direction,
    options: DIRECTIONS.map((value) => ({ value, label: words.loop.directions[value] })),
    onChange: choose,
  });
  const choices = element.appendChild(document.createElement('div'));
  choices.className = 'loop-choices';
  choices.append(plays, direction);
  const note = () => {
    const line = element.appendChild(document.createElement('p'));
    line.className = 'dim';
    return line;
  };
  const count = note();
  count.textContent = words.loop.noCount;
  const silent = note();
  silent.textContent = words.loop.noSound;

  return {
    element,
    update({ loop, targets }) {
      plays.input.value = String(loop.plays);
      direction.input.value = loop.direction;
      const mp4 = targets.some((target) => target.format === 'mp4');
      count.hidden = !mp4 || loop.plays === 0;
      silent.hidden = !mp4 || loop.direction !== 'bounce';
    },
  };
}
