import { execFile } from 'child_process';

/**
 * Split a command string into an executable and argv without invoking a shell.
 * Quotes group arguments containing whitespace; shell operators remain literal
 * argument characters and are never interpreted.
 */
function splitCommand(command: string): string[] {
  const args: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  let tokenStarted = false;

  for (let i = 0; i < command.length; i++) {
    const char = command[i];

    if (char === '\\' && quote !== "'") {
      const next = command[i + 1];
      if (next && (next === '"' || next === "'" || next === '\\' || /\\s/.test(next))) {
        current += next;
        tokenStarted = true;
        i++;
      } else {
        current += char;
        tokenStarted = true;
      }
      continue;
    }

    if (quote) {
      if (char === quote) {
        quote = null;
      } else {
        current += char;
      }
      tokenStarted = true;
      continue;
    }

    if (char === '"' || char === "'") {
      quote = char;
      tokenStarted = true;
      continue;
    }

    if (/\\s/.test(char)) {
      if (tokenStarted) {
        args.push(current);
        current = '';
        tokenStarted = false;
      }
      continue;
    }

    current += char;
    tokenStarted = true;
  }

  if (quote) {
    throw new Error('Cannot execute command with an unterminated quoted argument.');
  }

  if (tokenStarted) {
    args.push(current);
  }

  return args;
}

/**
 * Execute a command with discrete argv. This intentionally does not support
 * shell pipelines, redirects, substitutions, or other shell syntax.
 */
export function executeCommand(cmd: string, root: string): Promise<string> {
  let parts: string[];
  try {
    parts = splitCommand(cmd);
  } catch (error) {
    return Promise.reject(error);
  }

  const [file, ...args] = parts;
  if (!file) {
    return Promise.reject(new Error('Command must include an executable.'));
  }

  return new Promise((resolve, reject) => {
    execFile(file, args, { cwd: root, shell: false }, (error, stdout, stderr) => {
      if (error) {
        const detail = stderr?.trim() || error.message;
        const wrapped = new Error(detail + ' / ' + cmd);
        (wrapped as Error & {cause?: Error}).cause = error;
        return reject(wrapped);
      }
      resolve(stdout ? stdout.split('\\n').join('') : '');
    });
  });
}
