import { EventEmitter } from 'events';
import { PassThrough } from 'stream';
import { spawn } from 'cross-spawn';
import { yarn } from '../../../../src/lib/yarn';

jest.mock('cross-spawn');

const mockedSpawn = spawn as jest.MockedFunction<typeof spawn>;

function createChildProcess() {
  const child = new EventEmitter() as any;
  child.stdout = new PassThrough();
  child.stderr = new PassThrough();
  return child;
}

describe('yarn command execution', () => {
  beforeEach(() => {
    mockedSpawn.mockReset();
  });

  it('uses cross-spawn with literal argv and shell disabled', async () => {
    const child = createChildProcess();
    mockedSpawn.mockReturnValue(child);

    const args = [
      'add',
      'package; touch /tmp/should-not-run',
      '--registry=https://example.test/a&b',
    ];
    const result = yarn('add', args.slice(1), true, '/tmp/project', []);

    expect(mockedSpawn).toHaveBeenCalledWith(
      'yarn',
      args,
      expect.objectContaining({
        cwd: '/tmp/project',
        shell: false,
        stdio: 'pipe',
      }),
    );

    child.emit('close', 0, null);
    await expect(result).resolves.toBeUndefined();
  });

  it('drains stdout so verbose Yarn output cannot block process completion', async () => {
    const child = createChildProcess();
    mockedSpawn.mockReturnValue(child);

    const result = yarn('add', ['example'], true, '/tmp/project', []);
    expect(child.stdout.readableFlowing).toBe(true);
    child.stdout.write('verbose yarn output\n');
    child.emit('close', 0, null);

    await expect(result).resolves.toBeUndefined();
  });

  it('bounds captured stderr while preserving the most recent diagnostic', async () => {
    const child = createChildProcess();
    mockedSpawn.mockReturnValue(child);
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);

    const result = yarn('add', ['example'], true, '/tmp/project', []);
    child.stderr.write('x'.repeat(70 * 1024));
    child.stderr.write('\nERR! final diagnostic');
    child.emit('close', 0, null);

    const error = await result.catch((value) => value as Error);
    expect(error.message).toContain('ERR! final diagnostic');
    expect(error.message.length).toBeLessThanOrEqual(64 * 1024 + 40);
    errorSpy.mockRestore();
  });

  it('keeps ERR! detection after the marker leaves the bounded stderr tail', async () => {
    const child = createChildProcess();
    mockedSpawn.mockReturnValue(child);
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);

    const result = yarn('add', ['example'], true, '/tmp/project', []);
    child.stderr.write('ER');
    child.stderr.write('R! early diagnostic\\n');
    child.stderr.write('x'.repeat(70 * 1024));
    child.emit('close', 0, null);

    const error = await result.catch((value) => value as Error);
    expect(error).toMatchObject({ strCode: 'FAIL_UPDATE', code: 422 });
    expect(error.message.length).toBeLessThanOrEqual(64 * 1024 + 40);
    errorSpy.mockRestore();
  });

  it('does not spawn in dry-run mode', async () => {
    await expect(
      yarn('add', ['example'], false, '/tmp/project', []),
    ).resolves.toBeUndefined();
    expect(mockedSpawn).not.toHaveBeenCalled();
  });

  it('rejects non-zero exits', async () => {
    const child = createChildProcess();
    mockedSpawn.mockReturnValue(child);

    const result = yarn('add', ['example'], true, '/tmp/project', []);
    child.emit('close', 1, null);

    await expect(result).rejects.toThrow('yarn exited with code 1');
  });
  it('rejects when the platform cannot start the Yarn executable', async () => {
    const child = createChildProcess();
    mockedSpawn.mockReturnValue(child);

    const result = yarn('add', ['example'], true, '/tmp/project', []);
    child.emit('error', new Error('spawn ENOENT'));

    await expect(result).rejects.toThrow('spawn ENOENT');
  });

});
