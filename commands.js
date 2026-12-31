// Remembers which folder the names in a command's output belong to, so that `ls other` or a later `cd` doesn't confuse them.
// Kept in memory only. No VS Code in here, so it can be tested alone.
const fs = require('fs');
const os = require('os');
const { toAbsolute } = require('./links');

const LIST_NAMES = 'ls|ll|la|l|dir|eza|exa|lsd|gci|get-childitem';
const LISTS = new RegExp(`^(${LIST_NAMES})$`, 'i');
const HAS_LIST = new RegExp(`(^|[;&])\\s*(${LIST_NAMES})(\\s|$)`, 'i');
const MOVES = /^(cd|chdir|sl|set-location)$/i;
// PowerShell options that are followed by a value
const WITH_VALUE = /^-(filter|include|exclude|depth|attributes|erroraction|ea)$/i;
const MOST_LINES = 5000;
const MOST_LINES_PER_COMMAND = 2000;
const LONGEST_LINE = 10000;
// Colours, titles and other instructions to the terminal
const ESCAPES = /\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b\[[0-?]*[ -/]*[@-~]|\x1b[^[\]]/g;

/** Splits a command line into commands, each with its words and what came before it. Nothing if it is too clever to follow. */
function parse(line, platform) {
  const escape = platform === 'win32' ? '' : '\\\\';
  if (/[`$\n()]/.test(line)) return;
  const token = new RegExp(`\\s+|(&&|\\|\\||[;|&](?![>]))|((?:"[^"]*"|'[^']*'|\\d?[<>]+&?\\d?\\s*|${escape && `${escape}.|`}[^\\s"';|&<>${escape}])+)`, 'y');
  const commands = [{ words: [], after: '' }];
  while (token.lastIndex < line.length) {
    const match = token.exec(line);
    if (!match) return;
    if (match[1]) commands.push({ words: [], after: match[1] });
    else if (match[2] && !/^\d?[<>]/.test(match[2])) {
      const plain = match[2].replace(/"([^"]*)"|'([^']*)'|\\(.)/g, (all, double, single, escaped) => double ?? single ?? (escape ? escaped : all));
      commands.at(-1).words.push(plain);
    }
  }
  return commands.filter(({ words }) => words.length);
}

function isFolder(target, stat) {
  try {
    return stat(target).isDirectory();
  } catch {
    return false;
  }
}

/** The words that aren't options. */
function argumentsOf([name, ...words], windows) {
  return words.filter((word, i) => {
    if (word.startsWith('-')) return false;
    if (!windows) return true;
    if (WITH_VALUE.test(words[i - 1])) return false;
    // Command Prompt's options, as in `dir /b` and `cd /d`
    return !(/^dir$/i.test(name) ? /^\/-?[a-z](:\S*)?$/i : MOVES.test(name) ? /^\/d$/i : /^$/).test(word);
  });
}

/** Whether the folder itself is listed, instead of what is in it. PowerShell's -Directory and -ad mean something else. */
const listsItself = (words, windows) => words.some((word) => (windows ? /^-l?d$/ : /^-[a-zA-Z]*d/).test(word));

/** The folders that names in a command's output could be in, likeliest first. */
function baseFolders(line, { cwd, home = os.homedir(), platform = process.platform, stat = fs.statSync }) {
  const windows = platform === 'win32';
  const commands = parse(line, platform) ?? [];
  const bases = [];
  let here = cwd;
  for (const { words, after } of commands) {
    if (after === '|') continue;
    const [name] = words;
    const args = argumentsOf(words, windows);
    if (MOVES.test(name)) {
      const target = words.length > 1 ? args.length === 1 && toAbsolute(args[0], { cwd: here, home, platform }) : home;
      if (!target || !isFolder(target, stat)) return [cwd];
      here = target;
      continue;
    }
    // `ls -d other` prints "other" itself
    const listed = LISTS.test(name) && args.length === 1 && !listsItself(words, windows) && toAbsolute(args[0], { cwd: here, home, platform });
    bases.unshift(listed && isFolder(listed, stat) ? listed : here);
  }
  return bases.length ? [...new Set(bases)] : [here];
}

/** How a line is looked up, as the terminal shows tabs as spaces and pads the end. */
const keyOf = (line) => line.replace(ESCAPES, '').replace(/\s+/g, ' ').trim();

function createMemory() {
  const lines = new Map();
  const add = (key, found) => {
    lines.delete(key);
    lines.set(key, found);
    if (lines.size > MOST_LINES) lines.delete(lines.keys().next().value);
  };
  return {
    async record(commandLine, output, options) {
      // Other prompt scripts, such as Fedora's, can make VS Code count the output as part of the command
      const [command, ...printed] = commandLine.split('\n');
      const { cwd, home = os.homedir(), platform = process.platform, stat = fs.statSync } = options;
      let bases = baseFolders(command, options);
      const listing = HAS_LIST.test(command);
      let count = 0;
      let rest = '';
      const remember = (line) => {
        const key = keyOf(line);
        if (!key) return;
        // Listing several folders prints "folder:" above each one. Windows prints "Directory: folder".
        const heading = listing && (/^Directory(?::| of) (.+)$/.exec(key)?.[1] ?? /^(['"]?)(.+)\1:$/.exec(key)?.[2]);
        const target = heading && toAbsolute(heading, { cwd, home, platform });
        if (target && isFolder(target, stat)) {
          add(key, { bases: [cwd], listing });
          bases = [target];
        } else add(key, { bases, listing });
      };
      for (const line of printed.slice(0, MOST_LINES_PER_COMMAND)) remember(line);
      for await (const chunk of output) {
        const parts = (rest + chunk).split('\n');
        rest = parts.pop().slice(0, LONGEST_LINE);
        for (const part of parts) remember(part);
        count += parts.length;
        if (count > MOST_LINES_PER_COMMAND) return;
      }
      remember(rest);
    },
    /** The folders for a line, and whether it lists files. Nothing if the line isn't known. */
    find: (line) => lines.get(keyOf(line)),
  };
}

module.exports = { baseFolders, createMemory };
