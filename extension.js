const { spawn } = require('child_process');
const path = require('path');
const vscode = require('vscode');
const { createMemory } = require('./commands');
const { findLinks, opener } = require('./links');

function open(target) {
  const [program, args] = opener(target);
  spawn(program, args, { detached: true, stdio: 'ignore' })
    .on('error', (error) => vscode.window.showErrorMessage(`Open Outside couldn't open ${target}: ${error.message}`))
    .unref();
}

async function ask(target) {
  const file = vscode.Uri.file(target);
  const items = [
    { label: '$(link-external) Open', run: () => open(target) },
    { label: '$(folder-opened) Show in folder', run: () => vscode.commands.executeCommand('revealFileInOS', file) },
    { label: '$(code) Open in VS Code', run: () => vscode.commands.executeCommand('vscode.open', file) },
    { label: '$(copy) Copy path', run: () => vscode.env.clipboard.writeText(target) },
  ];
  const picked = await vscode.window.showQuickPick(items, { title: path.basename(target), placeHolder: target });
  await picked?.run();
}

function handleClick({ target, folder }) {
  const onClick = vscode.workspace.getConfiguration('openOutside').get('onClick', 'ask');
  return onClick === 'ask' && !folder ? ask(target) : open(target);
}

// Claude Code and others can hide a path behind a clickable word. VS Code opens those links itself and never offers them to
// extensions, so ask programs to print the path instead. Only terminals opened afterwards see this.
function showFullPaths(variables) {
  variables.description = 'Shows links as full paths, so they can open in their default app';
  if (vscode.workspace.getConfiguration('openOutside').get('showFullPaths', true)) variables.replace('FORCE_HYPERLINK', '0');
  else variables.delete('FORCE_HYPERLINK');
}

// Notes which folder each command's output belongs to. Needs shell integration and VS Code 1.93.
function rememberCommands(memories) {
  return vscode.window.onDidStartTerminalShellExecution?.(({ terminal, execution }) => {
    const cwd = (execution.cwd ?? terminal.shellIntegration?.cwd)?.fsPath;
    if (!cwd) return;
    if (!memories.has(terminal)) memories.set(terminal, createMemory());
    memories.get(terminal).record(execution.commandLine.value, execution.read(), { cwd }).catch(() => {}); // The terminal closed
  });
}

function activate(context) {
  const memories = new WeakMap();
  const variables = context.environmentVariableCollection;
  showFullPaths(variables);
  context.subscriptions.push(
    rememberCommands(memories) ?? { dispose() {} },
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration('openOutside.showFullPaths')) showFullPaths(variables);
    }),
    vscode.window.registerTerminalLinkProvider({
      provideTerminalLinks({ line, terminal }) {
        const settings = vscode.workspace.getConfiguration('openOutside');
        const known = memories.get(terminal)?.find(line);
        const cwd = known?.bases ?? terminal.shellIntegration?.cwd?.fsPath ?? vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
        const links = findLinks(line, { cwd, fileTypes: settings.get('fileTypes', []), folders: settings.get('folders', true), listing: known?.listing });
        return links.map((link) => ({ ...link, tooltip: settings.get('onClick', 'ask') === 'ask' && !link.folder ? 'Choose how to open' : 'Open in the default app' }));
      },
      handleTerminalLink: handleClick,
    }),
  );
}

module.exports = { activate };
