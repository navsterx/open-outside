# Open Outside: Terminal Links

AI tools like Claude Code often finish by giving you a path: a folder of screenshots, an image, a video or a PDF. Normally, Ctrl+clicking it keeps you inside VS Code.

With Open Outside, folders open in your file manager, and images, videos and documents open in their default apps. Code and text files still open in VS Code.

It works with any path printed in the terminal, whether it comes from an AI tool, a build script or `ls`.

## Install

1. Download `open-outside-1.0.1.vsix` from the [latest release](https://github.com/navsterx/open-outside/releases/latest).
2. In VS Code, open the Extensions panel, then its `...` menu, and choose **Install from VSIX...**

Or in a terminal: `code --install-extension open-outside-1.0.1.vsix`

## Use

Ctrl+click a path in VS Code's terminal (Cmd+click on a Mac). It understands full paths, `~`, `file://` links and paths relative to the folder you're in.

## Settings

| Setting | What it does |
| --- | --- |
| `openOutside.fileTypes` | The file types that open in their default app. Images, videos, sounds, PDFs and Office files to begin with. |
| `openOutside.folders` | Whether folders open in the file manager. On to begin with. |
| `openOutside.showFullPaths` | Asks programs to print links as full paths, by setting `FORCE_HYPERLINK=0` in new terminals. On to begin with. Web links are then printed in full too. |

## Systems

- **Linux:** tried on Fedora with KDE. Needs `xdg-open`, which nearly every desktop has.
- **Mac and Windows:** supported, but not yet tried on a real machine. Please open an issue if something doesn't work.

## Limits

- After installing, open a new terminal and start Claude Code there. Links in terminals that were already open can still open in VS Code.
- Paths with spaces only work as `file://` links with `%20`.
- A long path that a program has split over two lines isn't recognised.
- Files on another computer (SSH, WSL, containers) aren't opened, and neither are Windows network paths (`\\server\share`).

## Licence

MIT. Not made by or connected with Anthropic or Microsoft.
