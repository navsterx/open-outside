const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Module = require('node:module');

// A pretend VS Code, with just what the extension uses
const settings = {};
let settingsChanged;
let provider;
let commandStarted;
let menu; // What the menu showed
let choice; // The label to pick from it, or nothing to cancel
let did = []; // What happened after a click
const vscode = {
  Uri: { file: (path) => path },
  commands: { executeCommand: async (...args) => did.push(args) },
  env: { clipboard: { writeText: async (text) => did.push(['copy', text]) } },
  window: {
    registerTerminalLinkProvider: (p) => {
      provider = p;
      return {};
    },
    onDidStartTerminalShellExecution: (listener) => {
      commandStarted = listener;
      return {};
    },
    showQuickPick: async (items, options) => {
      menu = { labels: items.map((item) => item.label.replace(/^\$\(.*?\) /, '')), title: options.title };
      return items.find((item) => choice && item.label.endsWith(choice));
    },
  },
  workspace: {
    getConfiguration: () => ({ get: (name, fallback) => settings[name] ?? fallback }),
    onDidChangeConfiguration: (listener) => {
      settingsChanged = listener;
      return {};
    },
  },
};
const load = Module._load;
const spawn = (program, args) => {
  did.push(['spawn', ...args]);
  const child = { on: () => child, unref: () => {} };
  return child;
};
Module._load = (name, ...rest) => (name === 'vscode' ? vscode : name === 'child_process' ? { spawn } : load(name, ...rest));
const { activate } = require('../extension');

test('Programs are asked to print paths in full, unless that is turned off', () => {
  const variables = new Map();
  const environmentVariableCollection = {
    replace: (name, value) => variables.set(name, value),
    delete: (name) => variables.delete(name),
  };
  activate({ subscriptions: [], environmentVariableCollection });
  assert.equal(variables.get('FORCE_HYPERLINK'), '0');

  settings.showFullPaths = false;
  settingsChanged({ affectsConfiguration: () => true });
  assert.equal(variables.has('FORCE_HYPERLINK'), false);
});

async function click(link, { onClick, pick }) {
  settings.onClick = onClick;
  [menu, choice, did] = [undefined, pick, []];
  await provider.handleTerminalLink(link);
  return did;
}
const picture = { target: '/a/shot.png', folder: false };

test('A click shows the menu, unless set to open the file straight away', async () => {
  assert.deepEqual(await click(picture, { onClick: undefined, pick: 'Open' }), [['spawn', '/a/shot.png']]);
  assert.equal(menu.title, 'shot.png');
  assert.deepEqual(await click(picture, { onClick: 'open' }), [['spawn', '/a/shot.png']]);
  assert.equal(menu, undefined);
});

test('The menu offers each way to open a file', async () => {
  assert.deepEqual(await click(picture, { onClick: 'ask', pick: 'Open' }), [['spawn', '/a/shot.png']]);
  assert.deepEqual(menu, { labels: ['Open', 'Show in folder', 'Open in VS Code', 'Copy path'], title: 'shot.png' });
  assert.deepEqual(await click(picture, { onClick: 'ask', pick: 'Show in folder' }), [['revealFileInOS', '/a/shot.png']]);
  assert.deepEqual(await click(picture, { onClick: 'ask', pick: 'Open in VS Code' }), [['vscode.open', '/a/shot.png']]);
  assert.deepEqual(await click(picture, { onClick: 'ask', pick: 'Copy path' }), [['copy', '/a/shot.png']]);
});

test('Closing the menu does nothing', async () => {
  assert.deepEqual(await click(picture, { onClick: 'ask' }), []);
});

test('Folders open without the menu', async () => {
  assert.deepEqual(await click({ target: '/a', folder: true }, { onClick: 'ask' }), [['spawn', '/a']]);
  assert.equal(menu, undefined);
});

test('Names are looked up in the folder that was listed, even after moving elsewhere', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'open-outside-'));
  for (const folder of ['docs', 'other/docs']) fs.mkdirSync(path.join(root, folder), { recursive: true });
  const terminal = { shellIntegration: { cwd: { fsPath: root } } };
  const linked = () => provider.provideTerminalLinks({ line: 'docs', terminal }).map((link) => link.target);
  assert.deepEqual(linked(), [path.join(root, 'docs')]);

  commandStarted({ terminal, execution: { cwd: { fsPath: root }, commandLine: { value: 'ls other' }, read: () => ['docs\r\n'] } });
  await new Promise((resolve) => setImmediate(resolve));
  terminal.shellIntegration.cwd = { fsPath: os.tmpdir() };
  assert.deepEqual(linked(), [path.join(root, 'other/docs')]);
  fs.rmSync(root, { recursive: true });
});
