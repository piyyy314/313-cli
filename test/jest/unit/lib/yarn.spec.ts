import { EventEmitter } from 'events';
import { PassThrough } from 'stream';
import spawn = require('cross-spawn');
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

    const args = ['add', 'package; touch /tmp/should-not-run', '--registry=https://example.test/a&b'];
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

  it('does not spawn in dry-run mode', async () => {
    await expect(yarn('add', ['example'], false, '/tmp/project', [])).resolves.toBeUndefined();
    expect(mockedSpawn).not.toHaveBeenCalled();
  });

  it('rejects non-zero exits', async () => {
    const child = createChildProcess();
    mockedSpawn.mockReturnValue(child);

    const result = yarn('add', ['example'], true, '/tmp/project', []);
    child.emit('close', 1, null);

    await expect(result).rejects.toThrow('yarn exited with code 1');
  });
});
