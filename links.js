// Finds the paths in a line of terminal output that should open outside VS Code. No VS Code in here, so it can be tested alone.
const fs = require('fs');
const os = require('os');
const path = require('path');

const PART = '[^\\s`\'"<>|()[\\]{},;*]*';
const POSIX = new RegExp(`${PART}/${PART}|[\\w.-]+\\.\\w{2,5}\\b`, 'g');
const WINDOWS = new RegExp(`${PART}[\\\\/]${PART}|[\\w.-]+\\.\\w{2,5}\\b`, 'g');
const WORD = /[^\s`'"<>|()[\]{},;*]+/g;
// Each longer guess means asking the disk again, so there are limits
const MOST_WORDS = 12;
const LONGEST_LINE = 1000;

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
  const { platform = process.platform, home = os.homedir(), stat = fs.statSync, cwd, fileTypes, folders = true, listing = false } = options;
  const types = new Set(fileTypes.map((type) => type.replace(/^\./, '').toLowerCase()));
  const links = [];
  // `cwd` can be several folders. The first one that has the name decides.
  const add = (startIndex, text) => {
    for (const base of [cwd].flat()) {
      const target = text && toAbsolute(text, { cwd: base, platform, home });
      if (!target) return false;
      try {
        const folder = stat(target).isDirectory();
        if (!(folder ? folders : types.has(path.extname(target).slice(1).toLowerCase()))) return false;
        links.push({ startIndex, length: text.length, target, folder });
        return true;
      } catch {
        // There is nothing at that path
      }
    }
    return false;
  };
  const covered = (start, end) => links.some((link) => start < link.startIndex + link.length && link.startIndex < end);
  const short = line.length <= LONGEST_LINE;
  if (short) addSpaced(line, types, add, listing);
  const found = [...line.matchAll(platform === 'win32' ? WINDOWS : POSIX)];
  // Plain words can be folders too, as in what `ls` prints
  if (short) found.push(...line.matchAll(WORD));
  for (const { index, 0: text } of found) {
    if (!covered(index, index + text.length)) add(index, trimEnd(text));
  }
  return links.sort((a, b) => a.startIndex - b.startIndex);
}

const trimEnd = (text) => text.replace(/[.:!?]+$/, '');

/** Tries several words in a row as one path, longest first, as nothing shows where a path with spaces starts or ends. */
function addSpaced(line, types, add, listing) {
  const words = [...line.matchAll(WORD)].map((match) => ({ start: match.index, end: match.index + match[0].length }));
  for (let first = 0; first < words.length; first++) {
    for (let last = Math.min(first + MOST_WORDS, words.length) - 1; last > first; last--) {
      const { start } = words[first];
      const text = trimEnd(line.slice(start, words[last].end));
      // "x a/../b.png" would quietly become "b.png"
      if (/\s.*[\\/]\.\.[\\/]/.test(text)) continue;
      // On Linux, `ls` puts quotes around names with spaces. Elsewhere any words in a listing could be one.
      const quoted = /['"]/.test(line[start - 1]) && line[start - 1] === line[words[last].end];
      const worthAsking = listing || quoted || /[\\/]/.test(text) || types.has(path.extname(text).slice(1).toLowerCase());
      if (worthAsking && add(start, text)) {
        first = last;
        break;
      }
    }
  }
}

/** The program that opens a path in the desktop's default app, and its arguments. */
function opener(target, platform = process.platform) {
  if (platform === 'win32') return ['explorer.exe', [target]];
  // On a Mac an app is a folder. Show it, rather than start it.
  if (platform === 'darwin') return ['open', /\.app\/?$/i.test(target) ? ['-R', target] : [target]];
  return ['xdg-open', [target]];
}

module.exports = { findLinks, opener, toAbsolute };
