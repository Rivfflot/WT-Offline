/** Split the launch setting into Windows arguments without going through a command shell. */
export function parseLaunchArguments(text: string): string[] | null {
  if (/[\0\r\n]/.test(text)) return null;
  const args: string[] = [];
  let argument = '';
  let quoted = false;
  let started = false;
  let backslashes = 0;

  for (const character of text) {
    if (character === '\\') {
      backslashes++;
      started = true;
      continue;
    }
    if (character === '"') {
      argument += '\\'.repeat(Math.floor(backslashes / 2));
      if (backslashes % 2 === 1) argument += '"';
      else quoted = !quoted;
      backslashes = 0;
      started = true;
      continue;
    }
    argument += '\\'.repeat(backslashes);
    backslashes = 0;
    if (!quoted && (character === ' ' || character === '\t')) {
      if (started) args.push(argument);
      argument = '';
      started = false;
      continue;
    }
    argument += character;
    started = true;
  }

  if (quoted) return null;
  if (started) args.push(argument + '\\'.repeat(backslashes));
  return args;
}
