const { test } = require('node:test');
const assert = require('node:assert');
const { baseFolders, createMemory } = require('../commands');

const folders = ['/work', '/work/other', '/work/other/sub', '/work/My Pictures', '/home/me', '/home/me/x', '/tmp'];
const stat = (p) => {
  if (folders.includes(p.replace(/(.)\/$/, '$1'))) return { isDirectory: () => true };
  throw new Error('ENOENT');
};
const options = { cwd: '/work', home: '/home/me', platform: 'linux', stat };
const bases = (command) => baseFolders(command, options);

test('Names come from the folder that was listed', () => {
  assert.deepEqual(bases('ls other'), ['/work/other']);
  assert.deepEqual(bases('ls -la --color=auto other 2>/dev/null'), ['/work/other']);
  assert.deepEqual(bases("ls 'My Pictures'"), ['/work/My Pictures']);
  assert.deepEqual(bases('ls My\\ Pictures | head'), ['/work/My Pictures']);
  assert.deepEqual(bases('ll ~/x'), ['/home/me/x']);
});

test('Names come from the current folder otherwise', () => {
  for (const command of ['ls', 'ls -d other', 'ls gone', 'ls other /tmp', 'ls $(pwd)', 'ls $HOME', 'npm test', 'cat other', "ls 'open", '']) {
    assert.deepEqual(bases(command), ['/work'], command);
  }
});

test('Several commands on one line', () => {
  assert.deepEqual(bases('cd other && ls'), ['/work/other']);
  assert.deepEqual(bases('cd other; ls sub'), ['/work/other/sub']);
  assert.deepEqual(bases('make && ls other'), ['/work/other', '/work']);
  assert.deepEqual(bases('cd gone && ls other'), ['/work']);
  assert.deepEqual(bases('cd && ls x'), ['/home/me/x']);
});

async function remember(command, chunks, options_ = options) {
  const memory = createMemory();
  await memory.record(command, chunks, options_);
  return memory;
}

test('Printed lines are remembered, without colours or column widths', async () => {
  const memory = await remember('ls other', ['\x1b]633;C\x07\x1b[0m\x1b[01;34mdo', 'cs\x1b[0m\tgame\r\nlast', ' one\r\n\x1b]633;D;0\x07']);
  assert.deepEqual(memory.find('docs    game  ')?.bases, ['/work/other']);
  assert.deepEqual(memory.find('last one')?.bases, ['/work/other']);
  assert.equal(memory.find('something else')?.bases, undefined);
  assert.equal(memory.find('')?.bases, undefined);
});

test('Each folder heading changes where names come from', async () => {
  const memory = await remember('ls -R other', ["other:\r\nsub\r\n\r\nother/sub:\r\ndeep\r\n\r\n'My Pictures':\r\nsummer\r\n"]);
  assert.deepEqual(memory.find('other:')?.bases, ['/work']);
  assert.deepEqual(memory.find('sub')?.bases, ['/work/other']);
  assert.deepEqual(memory.find('deep')?.bases, ['/work/other/sub']);
  assert.deepEqual(memory.find('summer')?.bases, ['/work/My Pictures']);
});

test('The latest command wins, and old lines are forgotten', async () => {
  const memory = await remember('ls other', ['docs\r\n']);
  await memory.record('ls', ['docs\r\n'], options);
  assert.deepEqual(memory.find('docs')?.bases, ['/work']);
  for (let n = 0; n < 6; n++) await memory.record('make', [Array.from({ length: 1000 }, (_, i) => `${n} ${i}\n`).join('')], options);
  assert.equal(memory.find('docs')?.bases, undefined);
  assert.deepEqual(memory.find('5 999')?.bases, ['/work']);
});

test('Reading stops when a program prints a great deal', async () => {
  let read = 0;
  async function* endless() {
    while (true) {
      read++;
      yield `line ${read}\n`;
    }
  }
  await createMemory().record('claude', endless(), options);
  assert.ok(read < 5000);
});

test('Output that VS Code hands over as part of the command still counts', async () => {
  // Happens on Fedora, where other prompt scripts confuse its shell integration
  const memory = await remember("ls other\n docs  'My Pictures'\n game  README.md", []);
  assert.deepEqual(memory.find(" docs  'My Pictures'")?.bases, ['/work/other']);
  assert.deepEqual(memory.find(' game  README.md')?.bases, ['/work/other']);
});

const pc = { cwd: 'C:\\work', home: 'C:\\Users\\me', platform: 'win32' };
pc.stat = (p) => {
  if (['C:\\work', 'C:\\work\\other', 'C:\\work\\other\\sub', 'D:\\stuff'].includes(p)) return { isDirectory: () => true };
  throw new Error('ENOENT');
};

test('Windows commands and their options', () => {
  const listsOther = ['dir other', 'dir /b /o:n other', 'gci -Path other', 'ls other -Filter *.png', 'gci -Directory other', 'dir -ad other', 'ls .\\other', 'Set-Location other; ls'];
  for (const command of listsOther) assert.deepEqual(baseFolders(command, pc), ['C:\\work\\other'], command);
  assert.deepEqual(baseFolders('cd /d D:\\stuff && dir', pc), ['D:\\stuff']);
  assert.deepEqual(baseFolders('ls -d other', pc), ['C:\\work']);
});

test('Windows prints the folder above its files', async () => {
  const memory = await remember('gci -Recurse $x', ['\r\n    Directory: C:\\work\\other\r\n\r\nd---- sub\r\n\r\n    Directory: C:\\work\\other\\sub\r\n\r\nd---- deep\r\n'], pc);
  assert.deepEqual(memory.find('d---- sub').bases, ['C:\\work\\other']);
  assert.deepEqual(memory.find('d---- deep').bases, ['C:\\work\\other\\sub']);
});

test('Lines from a listing are marked as such', async () => {
  assert.equal((await remember('ls', ['docs\n'])).find('docs').listing, true);
  assert.equal((await remember('make', ['docs\n'])).find('docs').listing, false);
});
