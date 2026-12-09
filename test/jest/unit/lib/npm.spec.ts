import * as childProcess from 'child_process';
import * as fs from 'fs';
import {resolveNpmInvocation} from '../../../../src/lib/npm';

describe('resolveNpmInvocation', () => {
  const originalPlatform = Object.getOwnPropertyDescriptor(process, 'platform');
  const originalExecPath = Object.getOwnPropertyDescriptor(process, 'execPath');
  const originalNpmExecPath = process.env.npm_execpath;

  afterEach(() => {
    if (originalPlatform) {
      Object.defineProperty(process, 'platform', originalPlatform);
    }
    if (originalExecPath) {
      Object.defineProperty(process, 'execPath', originalExecPath);
    }
    if (originalNpmExecPath === undefined) {
      delete process.env.npm_execpath;
    } else {
      process.env.npm_execpath = originalNpmExecPath;
    }
    jest.restoreAllMocks();
  });

  it('uses npm-cli.js through Node on Windows instead of npm.cmd', () => {
    const npmCli = 'C:\\Program Files\\nodejs\\node_modules\\npm\\bin\\npm-cli.js';
    Object.defineProperty(process, 'platform', {
      value: 'win32',
      configurable: true,
    });
    Object.defineProperty(process, 'execPath', {
      value: 'C:\\Program Files\\nodejs\\node.exe',
      configurable: true,
    });
    process.env.npm_execpath = npmCli;
    jest.spyOn(fs, 'existsSync').mockReturnValue(true);

    expect(resolveNpmInvocation()).toEqual({
      file: process.execPath,
      prefixArgs: [npmCli],
    });
  });

  it('fails closed when the Windows npm CLI script cannot be located', () => {
    Object.defineProperty(process, 'platform', {
      value: 'win32',
      configurable: true,
    });
    Object.defineProperty(process, 'execPath', {
      value: 'C:\\Program Files\\nodejs\\node.exe',
      configurable: true,
    });
    delete process.env.npm_execpath;
    jest.spyOn(fs, 'existsSync').mockReturnValue(false);

    expect(() => resolveNpmInvocation()).toThrow(
      'Unable to locate npm-cli.js safely on Windows',
    );
  });

  it('uses the npm executable directly on POSIX', () => {
    Object.defineProperty(process, 'platform', {
      value: 'linux',
      configurable: true,
    });

    expect(resolveNpmInvocation()).toEqual({
      file: 'npm',
      prefixArgs: [],
    });
  });
});

describe('npm runner shell safety', () => {
  it('uses execFile with shell disabled and discrete arguments', async () => {
    const execFileSpy = jest
      .spyOn(childProcess, 'execFile')
      .mockImplementation((file: any, args: any, options: any, callback: any) => {
        callback(null, '', '');
        return {} as any;
      });
    const {default: npm} = await import('../../../../src/lib/npm');

    await npm('install', ['safe-package'], true, '/tmp/project', []);

    expect(execFileSpy).toHaveBeenCalledWith(
      'npm',
      ['install', '--save', 'safe-package'],
      {cwd: '/tmp/project', shell: false},
      expect.any(Function),
    );
  });
});
