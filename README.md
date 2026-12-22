# Offline Markdown + Mermaid Editor

A free, local-first Markdown editor with live preview and Mermaid diagram support. It is designed for people who want to write documentation without accounts, uploads, or server-side document storage.

**[Try it in your browser](https://offline-markdown-mermaid-editor.vercel.app)** or **[download the Windows app](https://github.com/vijayanandraj/offline-markdown-mermaid-editor/releases/latest)**.

![The editor with Markdown on the left and the rendered page, including a flowchart, on the right](docs/images/editor.png)

## Highlights

- Side-by-side Markdown source and sanitized live preview
- Mermaid fenced blocks rendered locally
- Local image embedding as Base64, plus image URLs and relative paths
- Formatting toolbar, dark mode, PDF/DOCX export, HTML copy, and scroll sync
- A local document library: every document autosaves in the browser and can be reopened, copied, or deleted from **Documents**
- **Open file** (Ctrl+O, or drop a `.md` file on the editor) and **Save as…** (Ctrl+S saves again to the same file in Chromium browsers; other browsers download the file)
- **Full preview** for distraction-free, full-screen reading (Esc to exit)
- **Share link**: copies a read-only link to the current document. The document is compressed into the link's `#` fragment, which browsers never send to the server, so nothing is uploaded. Recipients see a clean reading view and can choose **Edit a copy**. Share links work from the hosted editor (not `file://`); documents with embedded images make long links that some chat or email apps may cut off.
- Starter templates for `SKILL.md`, GitHub Copilot instructions, `CLAUDE.md`, and low-level design documentation
- **Diagram studio**: build and change Mermaid diagrams by drag and drop (see below)
- An optional **Windows app** that opens `.md` files from Explorer and saves straight back to them
- Works without network access after its browser dependencies are available

## Diagram studio

Choose **Diagram** in the toolbar to start a new diagram, or hover a diagram in the preview and choose **Edit diagram** (double-clicking it works too). The canvas is the diagram Mermaid really draws, so what you arrange is what the document shows, and the Mermaid code stays visible and editable next to it.

![Editing a flowchart: a decision is dropped on a line, a new box is pulled out and connected back, a box is recoloured, and the Markdown updates](docs/images/studio-flowchart.gif)

| Do this | To get this |
| --- | --- |
| Drop a shape on a line | Insert it between the two boxes |
| Drop a shape on a box | Connect it before or after that box |
| Drag a round **+** handle to another box | Connect them (click it to add the next box) |
| Drag a box onto a line, a box, or a group | Move it there, swap the two, or put it in the group |
| Drag the end of a selected line | Connect it somewhere else |
| Drag between lifelines in a sequence diagram | Draw a message; drag messages and names to reorder them |
| Double-click text, or press Enter | Edit it in place |
| Tab · Del · Ctrl+D · Ctrl+Z / Ctrl+Y · arrow keys | Add next · remove · duplicate · undo / redo · move between items |

Sequence diagrams have their own gestures: draw messages between lifelines, wrap them in loops or conditions, and drag to reorder.

![Editing a sequence diagram: a message is drawn between two lifelines, wrapped in an if / else, and the participants are reordered](docs/images/studio-sequence.gif)

Flowchart, sequence, state, class, and entity relationship diagrams can be edited visually. Other types, and diagrams using syntax the studio cannot follow, open with live code editing instead, so nothing in them is lost. Diagrams can be saved as SVG or PNG.

| Start or edit a diagram | Class diagrams | Dark mode |
| --- | --- | --- |
| ![The Diagram menu, with a visual designer and starter code for each type](docs/images/diagram-menu.png) | ![A class diagram in the studio, with the selected class and its members in the side panel](docs/images/studio-class.png) | ![A flowchart with a group in the studio in dark mode](docs/images/studio-dark.png) |

## Run locally

```bash
npm install
npm run build
```

Then open `index.html` in a modern browser. The build copies the browser bundles into `vendor/`, so the app refers only to local files:

```text
vendor/marked.umd.js
vendor/purify.min.js
vendor/mermaid.min.js
vendor/docx.iife.js
```

The editor's own icons, dialogs, and diagram studio are plain scripts in `assets/`.

## Windows app

**[Download the latest installer](https://github.com/vijayanandraj/offline-markdown-mermaid-editor/releases/latest)** for 64-bit Windows. It installs for the current user and registers the app for `.md` and `.markdown` files. It is not code-signed, so Windows SmartScreen may warn the first time it runs; the release notes include a SHA-256 checksum for checking the download.

The app can only read and write Markdown files you pick in a dialog or open from Explorer. It keeps the list of those files, and its own copy of your documents, on your computer. Documents in the app are separate from those in your browser.

### Build it yourself

The desktop app wraps the same editor with [Tauri](https://tauri.app). Building it needs [Node.js](https://nodejs.org), [Rust](https://rustup.rs) (MSVC toolchain), and the Visual Studio C++ Build Tools with a Windows SDK.

```bash
npm install
npm run app:dev     # run it from source
npm run app:build   # build the .exe and installer
```

The installer is written to `src-tauri/target/release/bundle/nsis/`.

## Tests

```bash
npm test                                             # diagram parsing and editing
cargo test --manifest-path src-tauri/Cargo.toml      # Windows app
```

## Mermaid example

````markdown
```mermaid
flowchart LR
  A[Write] --> B[Preview]
```
````

## Deploy to Vercel

Import this GitHub repository into Vercel. Vercel runs `npm run build`, creating the local `vendor/` directory before publishing the static site.

## Privacy

The editor stores documents in the browser's local storage (typically about 5 MB per site, shared by all documents and embedded images). It does not include an account system, analytics, or a document-upload service. A share link contains the document itself, so anyone who has the link can read it.

## Support the project

This project is free to use. If it helps you, [star it on GitHub](https://github.com/vijayanandraj/offline-markdown-mermaid-editor) to make it easier for others to find.

## License

[MIT](LICENSE)

## Third-party software

This project uses Marked, DOMPurify, Mermaid, and docx. Their respective licenses apply to their bundled distributions.
