// What the clip intents do to the clips. Each gives the clip that is selected afterwards.
const find = (clips, id) => clips.clips().find((clip) => clip.id === id);

function setTarget(clips, { id, destination, format, on }) {
  const others = (find(clips, id)?.targets ?? [])
    .filter((target) => target.destination !== destination || target.format !== format);
  clips.setTargets(id, on ? [...others, { destination, format }] : others);
}

function setSound(clips, { id, destination, format, sound }) {
  const targets = (find(clips, id)?.targets ?? []).map((target) => (
    target.destination === destination && target.format === format ? { ...target, sound } : target));
  clips.setTargets(id, targets);
}

// The selection goes to the clip that takes its place.
function remove(clips, selected, id) {
  const at = clips.clips().findIndex((clip) => clip.id === id);
  clips.remove(id);
  const left = clips.clips();
  return selected === id ? (left[at] ?? left.at(-1))?.id ?? null : selected;
}

export function applyEdit(clips, selected, intent) {
  const { id } = intent;
  switch (intent.type) {
    case 'selectClip': return find(clips, id) ? id : selected;
    case 'addClip': return clips.add(intent.name, intent.square, intent.start, intent.shape ?? null).id;
    case 'duplicateClip': return clips.duplicate(id).id;
    case 'removeClip': return remove(clips, selected, id);
    case 'renameClip': clips.rename(id, intent.name); break;
    case 'moveClip': clips.move(id, intent.start); break;
    case 'trimClip': clips.trim(id, intent.start, intent.end); break;
    case 'reshapeClip': clips.reshape(id, intent.square); break;
    case 'setShape': clips.setShape(id, intent.shape); break;
    case 'includeClip': clips.include(id, intent.included); break;
    case 'setTarget': setTarget(clips, intent); break;
    case 'setSound': setSound(clips, intent); break;
    case 'setLoop': clips.setLoop(id, { plays: intent.plays, direction: intent.direction }); break;
    case 'setWidth': clips.setWidth(id, intent.destination, intent.width); break;
    case 'setQuality': clips.setQuality(id, intent.destination, intent.quality); break;
    default: throw Object.assign(new Error('intent.unknown'), { key: 'intent.unknown' });
  }
  return selected;
}
