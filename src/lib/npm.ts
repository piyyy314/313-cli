import debugModule = require('debug');
const debug = debugModule('snyk');
import { execFile } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';

export function resolveNpmInvocation(): { file: string; prefixArgs: string[] } {
  if (process.platform !== 'win32') {
    return { file: 'npm', prefixArgs: [] };
  }

  const candidates = [
    process.env.npm_execpath,
    path.join(
      path.dirname(process.execPath),
      'node_modules',
      'npm',
      'bin',
      'npm-cli.js',
    ),
  ].filter(
    (candidate): candidate is string =>
      typeof candidate === 'string' &&
      candidate.length > 0 &&
      /npm-cli\.(?:js|cjs)$/i.test(candidate),
  );

  const npmCli = candidates.find((candidate) => fs.existsSync(candidate));
  if (!npmCli) {
    throw new Error(
      'Unable to locate npm-cli.js safely on Windows. Set npm_execpath to the npm CLI script path.',
    );
  }

  // Invoke npm's JavaScript entry point with Node; never execute npm.cmd through a shell.
  return { file: process.execPath, prefixArgs: [npmCli] };
}

export default function npm(
  method: string,
  packages: string[] | null,
  live: boolean,
  cwd: string | null,
  flags: string[] | null,
): Promise<void> {
  flags = flags || [];
  let packageList: string[] = [];
  if (packages) {
    packageList = Array.isArray(packages) ? packages : [packages];
  }

  // only if we have packages, then always save, otherwise the command might
  // be something like `npm shrinkwrap'
  if (packageList.length && !flags.length) {
    flags.push('--save');
  }

  const args: string[] = [method, ...flags, ...packageList].filter(
    (arg): arg is string => typeof arg === 'string' && arg.length > 0,
  );

  return new Promise((resolve, reject) => {
    if (!cwd) {
      cwd = process.cwd();
    }
    debug('%s$ npm %s', cwd, args.join(' '));

    if (!live) {
      debug('[skipping - dry run]');
      return resolve();
    }

    let invocation: { file: string; prefixArgs: string[] };
    try {
      invocation = resolveNpmInvocation();
    } catch (error) {
      return reject(error);
    }

    // Use Node + npm-cli.js on Windows and execFile on POSIX; no shell is invoked.
    execFile(
      invocation.file,
      [...invocation.prefixArgs, ...args],
      {
        cwd,
        shell: false,
      },
      (error, stdout, stderr) => {
        if (error) {
          return reject(error);
        }

        if (stderr.indexOf('ERR!') !== -1) {
          console.error(stderr.trim());
          const e = new Error('npm update issues: ' + stderr.trim());
          (e as any).code = 'FAIL_UPDATE';
          return reject(e);
        }

        debug('npm %s complete', method);

        resolve();
      },
    );
  });
}

export function getVersion() {
  return new Promise((resolve, reject) => {
    let invocation: { file: string; prefixArgs: string[] };
    try {
      invocation = resolveNpmInvocation();
    } catch (error) {
      return reject(error);
    }

    execFile(
      invocation.file,
      [...invocation.prefixArgs, '--version'],
      {
        cwd: process.cwd(),
        shell: false,
      },
      (error, stdout) => {
        if (error) {
          return reject(error);
        }
        return resolve(stdout);
      },
    );
  });
}
