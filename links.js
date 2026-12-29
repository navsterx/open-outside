// Finds the paths in a line of terminal output that should open outside VS Code. No VS Code in here, so it can be tested alone.
const fs = require('fs');
const os = require('os');
const path = require('path');

const PART = '[^\\s`\'"<>|()[\\]{},;*]*';
const POSIX = new RegExp(`${PART}/${PART}|[\\w.-]+\\.\\w{2,5}\\b`, 'g');
const WINDOWS = new RegExp(`${PART}[\\\\/]${PART}|[\\w.-]+\\.\\w{2,5}\\b`, 'g');

function toAbsolute(text, { cwd, platform, home }) {
  const windows = platform === 'win32';
  const paths = windows ? path.win32 : path.posix;
  let p = text;
  if (p.startsWith('file://')) {
    try {
      p = decodeURIComponent(p.slice(7));
    } catch {
      return;
    }
    if (windows) p = p.replace(/^\/(?=[a-z]:)/i, '');
  }
  // Only looking at a network path makes Windows sign in to that computer, so those are never touched
  if (windows && /^[\\/]{2}/.test(p)) return;
  if (/^~(?=$|[\\/])/.test(p)) p = home + p.slice(1);
  if (!paths.isAbsolute(p)) {
    if (!cwd) return;
    p = paths.join(cwd, p);
  }
  p = paths.normalize(p);
  return p === paths.parse(p).root ? undefined : p;
}

function findLinks(line, options) {
  const { platform = process.platform, home = os.homedir(), stat = fs.statSync, cwd, fileTypes, folders = true } = options;
  const types = new Set(fileTypes.map((type) => type.replace(/^\./, '').toLowerCase()));
  const links = [];
  for (const match of line.matchAll(platform === 'win32' ? WINDOWS : POSIX)) {
    const text = match[0].replace(/[.:!?]+$/, '');
    const target = text && toAbsolute(text, { cwd, platform, home });
    if (!target) continue;
    try {
      const folder = stat(target).isDirectory();
      if (folder ? folders : types.has(path.extname(target).slice(1).toLowerCase())) {
        links.push({ startIndex: match.index, length: text.length, target, folder });
      }
    } catch {
      // There is nothing at that path
    }
  }
  return links;
}

/** The program that opens a path in the desktop's default app, and its arguments. */
function opener(target, platform = process.platform) {
  if (platform === 'win32') return ['explorer.exe', [target]];
  // On a Mac an app is a folder. Show it, rather than start it.
  if (platform === 'darwin') return ['open', /\.app\/?$/i.test(target) ? ['-R', target] : [target]];
  return ['xdg-open', [target]];
}

module.exports = { findLinks, opener };
