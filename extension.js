const { spawn } = require('child_process');
const vscode = require('vscode');
const { findLinks, opener } = require('./links');

function open({ target }) {
  const [program, args] = opener(target);
  spawn(program, args, { detached: true, stdio: 'ignore' })
    .on('error', (error) => vscode.window.showErrorMessage(`Open Outside couldn't open ${target}: ${error.message}`))
    .unref();
}

// Claude Code and others can hide a path behind a clickable word. VS Code opens those links itself and never offers them to
// extensions, so ask programs to print the path instead. Only terminals opened afterwards see this.
function showFullPaths(variables) {
  variables.description = 'Shows links as full paths, so they can open in their default app';
  if (vscode.workspace.getConfiguration('openOutside').get('showFullPaths', true)) variables.replace('FORCE_HYPERLINK', '0');
  else variables.delete('FORCE_HYPERLINK');
}

function activate(context) {
  const variables = context.environmentVariableCollection;
  showFullPaths(variables);
  context.subscriptions.push(
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration('openOutside.showFullPaths')) showFullPaths(variables);
    }),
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
