import * as Debug from 'debug';
import { spawn } from 'cross-spawn';
import { CustomError } from './errors';

const debug = Debug('snyk');

export function yarn(
  method: string,
  packages: string[],
  live: boolean,
  cwd: string,
  flags: string[],
) {
  flags = flags || [];
  let packageList: string[] = [];
  if (packages) {
    packageList = Array.isArray(packages) ? packages : [packages];
  }

  const args: string[] = [method, ...flags, ...packageList].filter(
    (arg): arg is string => typeof arg === 'string' && arg.length > 0,
  );

  return new Promise<void>((resolve, reject) => {
    if (!cwd) {
      cwd = process.cwd();
    }
    debug('%s$ yarn %s', cwd, args.join(' '));

    if (!live) {
      debug('[skipping - dry run]');
      return resolve();
    }

    // cross-spawn resolves Windows .cmd shims without enabling a shell. Keep
    // shell:false so package names/flags remain literal argv on every platform.
    const child = spawn('yarn', args, {
      cwd,
      shell: false,
      stdio: 'pipe',
    });
    let stderr = '';
    let stderrMarkerOverlap = '';
    let stderrContainsErrMarker = false;
    const maxCapturedStderr = 64 * 1024;

    // Always drain stdout: leaving a piped child stream unread can fill the OS
    // pipe buffer and prevent Yarn from exiting. Output is intentionally not
    // retained because this helper only surfaces actionable stderr failures.
    child.stdout?.resume();

    child.stderr?.setEncoding('utf8');
    child.stderr?.on('data', (chunk: string) => {
      const markerWindow = stderrMarkerOverlap + chunk;
      if (markerWindow.includes('ERR!')) {
        stderrContainsErrMarker = true;
      }
      stderrMarkerOverlap = markerWindow.slice(-3);
      stderr = (stderr + chunk).slice(-maxCapturedStderr);
    });

    child.once('error', reject);
    child.once('close', (code, signal) => {
      if (stderrContainsErrMarker) {
        console.error(stderr.trim());
        const e = new CustomError('Yarn update issues: ' + stderr.trim());
        e.strCode = 'FAIL_UPDATE';
        e.code = 422;
        return reject(e);
      }

      if (code !== 0) {
        const detail =
          stderr.trim() ||
          `yarn exited with code ${code ?? signal ?? 'unknown'}`;
        return reject(new Error(detail));
      }

      debug('yarn %s complete', method);
      resolve();
    });
  });
}
