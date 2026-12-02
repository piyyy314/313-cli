import { executeCommand } from '../../../../src/lib/exec';

describe('executeCommand', () => {
  it('passes shell metacharacters as literal argv without invoking a shell', async () => {
    const argument = 'literal; $(echo unsafe) && spaces';
    const code = 'process.stdout.write(process.argv[1])';
    const command = [
      JSON.stringify(process.execPath),
      '-e',
      JSON.stringify(code),
      JSON.stringify(argument),
    ].join(' ');

    await expect(executeCommand(command, process.cwd())).resolves.toBe(argument);
  });

  it('preserves quoted arguments containing spaces', async () => {
    const argument = 'path with spaces/value';
    const code = 'process.stdout.write(process.argv[1])';
    const command = [
      JSON.stringify(process.execPath),
      '-e',
      JSON.stringify(code),
      JSON.stringify(argument),
    ].join(' ');

    await expect(executeCommand(command, process.cwd())).resolves.toBe(argument);
  });

  it('rejects an unterminated quoted argument', async () => {
    await expect(executeCommand('node -e "unterminated', process.cwd())).rejects.toThrow(
      'unterminated quoted argument',
    );
  });

  it('rejects an empty command', async () => {
    await expect(executeCommand('   ', process.cwd())).rejects.toThrow(
      'Command must include an executable',
    );
  });
});
