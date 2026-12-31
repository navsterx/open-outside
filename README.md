# Open Outside: Terminal File Opener

AI tools like Claude Code often finish by giving you a path: a folder of screenshots, an image, a video or a PDF. Normally, Ctrl+clicking it keeps you inside VS Code.

With Open Outside, Ctrl+clicking an image, video, document or web page gives you a small menu: open it in its default app, show it in its folder, open it in VS Code or copy its path. Folders open straight in your file manager. Other code and text files still open in VS Code.

Prefer one click? You can skip the menu and have files open straight away.

![Ctrl+clicking a picture's path in the terminal, choosing Open from the menu, and the picture opening in its own window](images/demo.gif)

It works with any path printed in the terminal, whether it comes from an AI tool, a build script or `ls`.

## Install

In VS Code, open the Extensions panel, search for **Open Outside** and click **Install**. Or get it from the [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=develop4.open-outside).

Or in a terminal: `code --install-extension develop4.open-outside`

You can also download the `.vsix` file from the [latest release](https://github.com/navsterx/open-outside/releases/latest). In the Extensions panel, open the `...` menu and choose **Install from VSIX...**

## Use

Ctrl+click a path in VS Code's terminal (Cmd+click on a Mac). It understands full paths, `~`, `file://` links, paths relative to the folder you're in, and the plain names that `ls` or `ls other-folder` prints.

## The menu

| Choice | What it does |
| --- | --- |
| **Open** | Opens the file in its default app. Already selected, so just press Enter. |
| **Show in folder** | Opens the file manager with the file selected. |
| **Open in VS Code** | Opens the file in a tab. |
| **Copy path** | Copies the full path. |

Press Esc to close the menu. Folders always open straight away.

To skip the menu and open files in their default app straight away, add this to your VS Code settings:

```json
"openOutside.onClick": "open"
```

## Settings

| Setting | What it does |
| --- | --- |
| `openOutside.fileTypes` | The file types that open outside VS Code. Images, videos, sounds, PDFs, Office files and HTML pages to begin with. |
| `openOutside.folders` | Whether folders open in the file manager. On to begin with. |
| `openOutside.onClick` | What Ctrl+click does on a file. `ask` shows the menu, `open` opens it straight away. `ask` to begin with. |
| `openOutside.showFullPaths` | Asks programs to print links as full paths, by setting `FORCE_HYPERLINK=0` in new terminals. On to begin with. Web links are then printed in full too. |

## Systems

- **Linux:** tried on Fedora with KDE. Needs `xdg-open`, which nearly every desktop has.
- **Mac and Windows:** supported, but not yet tried on a real machine. Please open an issue if something doesn't work.

## Limits

- After installing, open a new terminal and start Claude Code there. Links in terminals that were already open can still open in VS Code.
- Paths with spaces work, but not on lines over 1,000 characters or with a backslash before each space (`My\ Pictures`).
- To know which folder a name belongs to, it notes which folder each command listed. This needs VS Code 1.93 and [shell integration](https://code.visualstudio.com/docs/terminal/shell-integration), which is on by default for most shells. The notes stay in memory and are never saved or sent.
- Without shell integration (as in the Windows Command Prompt), or inside another program such as Claude Code, plain names are looked up in the folder you're in. Those with spaces need quotes around them there, which `ls` adds on Linux.
- A long path that a program has split over two lines isn't recognised.
- Files on another computer (SSH, WSL, containers) aren't opened, and neither are Windows network paths (`\\server\share`).

## Licence

MIT. Not made by or connected with Anthropic or Microsoft.
