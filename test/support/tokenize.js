// Just enough of a JavaScript lexer that comments, strings and regexes cannot pass for code.
const PATTERN = {
  space: /\s+|\/\/[^\n]*|\/\*[\s\S]*?\*\//y,
  string: /'(?:\\[\s\S]|[^'\\\n])*'|"(?:\\[\s\S]|[^"\\\n])*"/y,
  word: /[\p{ID_Continue}$#]+/uy,
  regex: /\/(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\n[])+\/[a-z]*/y,
  template: /(?:\\[\s\S]|\$(?!\{)|[^`\\$])*(`|\$\{)/y,
};
// After these a slash starts a regex, not a division.
const BEFORE_REGEX = /^(return|typeof|case|in|of|delete|void|throw|new|else|do|yield|await|[^\p{ID_Continue}$#)\]}])$/u;

export function tokenize(text) {
  const tokens = [];
  const braces = [];
  let at = 0;
  let newline = false;

  const match = (pattern) => {
    pattern.lastIndex = at;
    const found = pattern.exec(text);
    if (found) at = pattern.lastIndex;
    return found;
  };
  const push = (type, value) => {
    tokens.push({ type, value, newline });
    newline = false;
  };
  // Reads template text up to its end or the next `${`.
  const template = () => {
    const found = match(PATTERN.template);
    if (!found) at = text.length;
    else if (found[1] === '${') braces.push('template');
    push('template', '`');
  };

  while (at < text.length) {
    const space = match(PATTERN.space);
    if (space) {
      newline ||= space[0].includes('\n');
      continue;
    }
    const before = tokens.at(-1);
    const regexHere = !before || (before.type !== 'string' && before.type !== 'template'
      && BEFORE_REGEX.test(before.value));
    let found;
    if ((found = match(PATTERN.string))) push('string', found[0].slice(1, -1));
    else if ((found = match(PATTERN.word))) push('word', found[0]);
    else if (regexHere && (found = match(PATTERN.regex))) push('regex', found[0]);
    else {
      const char = text[at];
      at += 1;
      if (char === '`') template();
      else if (char === '}' && braces.at(-1) === 'template') {
        braces.pop();
        template();
      } else {
        if (char === '{') braces.push('block');
        if (char === '}') braces.pop();
        push('punct', char);
      }
    }
  }
  return tokens;
}
