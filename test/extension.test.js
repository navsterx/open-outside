const { test } = require('node:test');
const assert = require('node:assert');
const Module = require('node:module');

// A pretend VS Code, with just what the extension uses
const settings = {};
let settingsChanged;
const vscode = {
  window: { registerTerminalLinkProvider: () => ({}) },
  workspace: {
    getConfiguration: () => ({ get: (name, fallback) => settings[name] ?? fallback }),
    onDidChangeConfiguration: (listener) => {
      settingsChanged = listener;
      return {};
    },
  },
};
const load = Module._load;
Module._load = (name, ...rest) => (name === 'vscode' ? vscode : load(name, ...rest));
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
