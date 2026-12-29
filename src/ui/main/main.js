// Shows the open recording. The real screen comes with the interface tasks.
const video = document.body.appendChild(document.createElement('video'));
video.controls = true;
document.addEventListener('dragover', (event) => event.preventDefault());
document.addEventListener('drop', (event) => {
  event.preventDefault();
  const [file] = event.dataTransfer.files;
  if (file) window.gifmaker.send({ type: 'open' }, file);
});
window.gifmaker.listen(({ recording }) => {
  const url = recording ? `recording://open/${recording.id}` : '';
  if (video.src !== url) video.src = url;
});
window.gifmaker.send({ type: 'ready' });
