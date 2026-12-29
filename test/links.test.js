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
  const [link] = findLinks('See /a/b.png: done', { ...linux, fileTypes, stat: () => ({ isDirectory: () => false }) });
  assert.deepEqual([link.startIndex, link.length], [4, 8]);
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
