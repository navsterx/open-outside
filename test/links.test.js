const { test } = require('node:test');
const assert = require('node:assert');
const { findLinks, opener } = require('../links');

const fileTypes = ['png', '.PDF'];
// A pretend disk: whatever is in `folders` and `files` exists
function targets(line, { folders = [], files = [], asked = [], ...rest }) {
  const stat = (p) => {
    asked.push(p);
    if (folders.includes(p)) return { isDirectory: () => true };
    if (files.includes(p)) return { isDirectory: () => false };
    throw new Error('ENOENT');
  };
  return findLinks(line, { fileTypes, stat, ...rest }).map((link) => link.target);
}
const linux = { platform: 'linux', home: '/home/me', cwd: '/work' };
const mac = { platform: 'darwin', home: '/Users/me', cwd: '/work' };
const windows = { platform: 'win32', home: 'C:\\Users\\me', cwd: 'C:\\work' };

test('Linux and Mac paths', () => {
  assert.deepEqual(targets('See /a/shot.png, (/a/out/).', { ...linux, files: ['/a/shot.png'], folders: ['/a/out/'] }), ['/a/shot.png', '/a/out/']);
  assert.deepEqual(targets('~/x.pdf img/y.png z.png', { ...mac, files: ['/Users/me/x.pdf', '/work/img/y.png', '/work/z.png'] }), ['/Users/me/x.pdf', '/work/img/y.png', '/work/z.png']);
  assert.deepEqual(targets('file:///a/my%20shot.png', { ...linux, files: ['/a/my shot.png'] }), ['/a/my shot.png']);
});

test('Windows paths', () => {
  const files = ['C:\\out\\shot.png', 'C:\\Users\\me\\x.pdf', 'C:\\work\\img\\y.png'];
  assert.deepEqual(targets('Saved C:\\out\\shot.png.', { ...windows, files }), [files[0]]);
  assert.deepEqual(targets('C:/out/shot.png file:///C:/out/shot.png', { ...windows, files }), [files[0], files[0]]);
  assert.deepEqual(targets('~\\x.pdf img\\y.png', { ...windows, files }), [files[1], files[2]]);
});

test('Network paths on Windows are never looked at', () => {
  const asked = [];
  targets('\\\\evil\\share\\a.png //evil/share/a.png file:////evil/share/a.png', { ...windows, asked });
  assert.deepEqual(asked.filter((p) => p.startsWith('\\\\')), []);
});

test('Code, missing files, web addresses and the root are left alone', () => {
  assert.deepEqual(targets('/a/main.js:12 /a/gone.png https://x.com/a.png and/or /', { ...linux, files: ['/a/main.js'], folders: ['/'] }), []);
  assert.deepEqual(targets('/a/out', { ...linux, folders: ['/a/out'] }), ['/a/out']);
});

test('The link covers just the path', () => {
  const covered = (line, file) => {
    const stat = (p) => {
      if (p === file) return { isDirectory: () => false };
      throw new Error('ENOENT');
    };
    return findLinks(line, { ...linux, fileTypes, stat }).map((link) => line.substr(link.startIndex, link.length));
  };
  assert.deepEqual(covered('See /a/b.png: done', '/a/b.png'), ['/a/b.png']);
  assert.deepEqual(covered('See /my pics/b 1.png: done', '/my pics/b 1.png'), ['/my pics/b 1.png']);
});

test('Paths with spaces', () => {
  const file = '/home/me/My Pictures/shot 1.png';
  assert.deepEqual(targets(`Saved ${file}.`, { ...linux, files: [file] }), [file]);
  assert.deepEqual(targets(`Write(${file}) and '~/My Pictures/shot 1.png'`, { ...linux, files: [file] }), [file, file]);
  assert.deepEqual(targets(`file://${file}`, { ...linux, files: [file] }), [file]);
  assert.deepEqual(targets('photo (1).png', { ...linux, files: ['/work/photo (1).png'] }), ['/work/photo (1).png']);
  // Macs put a narrow no-break space before AM and PM
  const mine = 'Screenshot 2026-12-29 at 10.00.00\u202fAM.png';
  assert.deepEqual(targets(`Look at ${mine} please`, { ...mac, files: [`/work/${mine}`] }), [`/work/${mine}`]);
  const pc = 'C:\\Program Files\\out 1\\a b.png';
  assert.deepEqual(targets(`Saved ${pc}`, { ...windows, files: [pc] }), [pc]);
});

test('Folders with spaces, taking the longest path that exists', () => {
  const folders = ['/a/My', '/a/My Pictures'];
  assert.deepEqual(targets('Saved in /a/My Pictures today', { ...linux, folders }), ['/a/My Pictures']);
  assert.deepEqual(targets('Saved in /a/My things today', { ...linux, folders }), ['/a/My']);
  assert.deepEqual(targets('in My Pictures', { ...linux, folders: ['/work/My Pictures'] }), []);
});

test('Plain folder names, as ls prints them', () => {
  const folders = ['/work/game', '/work/graphify-out', '/work/My Pictures'];
  const files = ['/work/LICENSE', '/work/shot.png'];
  const line = "game   LICENSE  graphify-out  shot.png  missing  'My Pictures'";
  assert.deepEqual(targets(line, { ...linux, folders, files }), ['/work/game', '/work/graphify-out', '/work/shot.png', '/work/My Pictures']);
  assert.deepEqual(targets(line, { ...linux, files }), ['/work/shot.png']);
  assert.deepEqual(targets('game', { ...linux, cwd: undefined, folders }), []);
});

test('Macs and Windows print names with spaces without quotes', () => {
  const folders = ['/work/My Pictures', '/work/docs'];
  assert.deepEqual(targets('docs    My Pictures   notes', { ...mac, folders, listing: true }), ['/work/docs', '/work/My Pictures']);
  assert.deepEqual(targets('look in My Pictures', { ...mac, folders }), []);
});

test('The first folder that has the name decides', () => {
  const cwd = ['/other', '/work'];
  assert.deepEqual(targets('docs game', { ...linux, cwd, folders: ['/other/docs', '/work/docs', '/work/game'] }), ['/other/docs', '/work/game']);
  assert.deepEqual(targets('docs', { ...linux, cwd, files: ['/other/docs'], folders: ['/work/docs'] }), []);
});

test('Several paths on a line stay separate', () => {
  const files = ['/work/a.png', '/work/b.png', '/work/c d.png'];
  assert.deepEqual(targets('a.png b.png c d.png', { ...linux, files }), files);
  assert.deepEqual(targets('cp x/../a.png y/../b.png', { ...linux, files }), files.slice(0, 2));
});

test('Long lines are not searched for paths with spaces', () => {
  const asked = [];
  targets('a/b '.repeat(5000), { ...linux, asked });
  assert.equal(asked.length, 5000);
});

test('Links say whether they are folders', () => {
  const kinds = (folder) => findLinks('/a/b.png', { ...linux, fileTypes, stat: () => ({ isDirectory: () => folder }) }).map((link) => link.folder);
  assert.deepEqual([kinds(true), kinds(false)], [[true], [false]]);
});

test('Folders can be turned off', () => {
  assert.deepEqual(findLinks('/a/out', { ...linux, fileTypes, folders: false, stat: () => ({ isDirectory: () => true }) }), []);
});

test('Each system has its own opener', () => {
  assert.deepEqual(opener('/a', 'linux'), ['xdg-open', ['/a']]);
  assert.deepEqual(opener('/a', 'darwin'), ['open', ['/a']]);
  assert.deepEqual(opener('/Foo.app', 'darwin'), ['open', ['-R', '/Foo.app']]);
  assert.deepEqual(opener('C:\\a', 'win32'), ['explorer.exe', ['C:\\a']]);
});
