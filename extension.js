const { spawn } = require('child_process');
const vscode = require('vscode');
const { findLinks, opener } = require('./links');

function open({ target }) {
  const [program, args] = opener(target);
  spawn(program, args, { detached: true, stdio: 'ignore' })
    .on('error', (error) => vscode.window.showErrorMessage(`Open Outside couldn't open ${target}: ${error.message}`))
    .unref();
}

function activate(context) {
  context.subscriptions.push(
    vscode.window.registerTerminalLinkProvider({
      provideTerminalLinks({ line, terminal }) {
        const settings = vscode.workspace.getConfiguration('openOutside');
        const cwd = terminal.shellIntegration?.cwd?.fsPath ?? vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
        const links = findLinks(line, { cwd, fileTypes: settings.get('fileTypes', []), folders: settings.get('folders', true) });
        return links.map((link) => ({ ...link, tooltip: 'Open in the default app' }));
      },
      handleTerminalLink: open,
    }),
  );
}

module.exports = { activate };
