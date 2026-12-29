// A question in a dialog, with a way to say yes and one to say no. `other` is a second yes: { label, onSelect }. `open` shows it in the page.
export function confirm({ message, yes, no, onYes = () => {}, other = null, open = false }) {
  const element = document.createElement('dialog');
  element.className = 'confirm';
  element.open = open;
  element.appendChild(document.createElement('p')).textContent = message;
  const actions = element.appendChild(document.createElement('div'));
  actions.className = 'confirm-actions';
  const answers = [[yes, () => onYes()], ...(other ? [[other.label, () => other.onSelect()]] : []), [no, () => {}]].map(([label, act]) => {
    const answer = actions.appendChild(document.createElement('button'));
    answer.type = 'button';
    answer.className = 'button button-plain';
    answer.textContent = label;
    answer.addEventListener('click', () => {
      element.close();
      act();
    });
    return answer;
  });
  // Enter right after opening must not delete anything.
  answers.at(-1).autofocus = true;
  return element;
}
