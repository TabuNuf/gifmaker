// Sums between the video's box on the page and the picture inside it, black bars left out.

// Where the picture sits in a box that shows all of it, centred.
export function pictureRect(box, picture) {
  const scale = Math.min(box.width / picture.width, box.height / picture.height);
  const width = picture.width * scale;
  const height = picture.height * scale;
  return { x: (box.width - width) / 2, y: (box.height - height) / 2, width, height };
}

// A point in the box as shares of the picture; outside it the share is under 0 or over 1.
export function toShare(point, rect) {
  return { x: (point.x - rect.x) / (rect.width || 1), y: (point.y - rect.y) / (rect.height || 1) };
}

// A square of shares as a place in the box.
export function toBox(square, rect) {
  return {
    x: rect.x + square.x * rect.width,
    y: rect.y + square.y * rect.height,
    width: square.width * rect.width,
    height: square.height * rect.height,
  };
}
