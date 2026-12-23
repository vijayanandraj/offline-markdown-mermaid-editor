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
- Starter templates for maths and chemistry exam papers, `SKILL.md`, GitHub Copilot instructions, `CLAUDE.md`, and low-level design documentation
- **Diagram studio**: build and change Mermaid diagrams by drag and drop (see below)
- **Table editor**: edit Markdown tables like a small spreadsheet, and paste straight from Excel or Google Sheets (see below)
- **Maths and exam papers**: KaTeX formulas, a point-and-click formula editor, marks, working space, and Word export with editable equations (see below)
- **Chemistry**: reaction equations with mhchem and structural formulas in chemfig syntax, with a palette for both (see below)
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

## Table editor

![The table editor, with formulas in cells and a toolbar for rows, columns, alignment, and sorting](docs/images/table-editor.png)

Choose **Table** in the toolbar to start a table or open the one at the cursor. You can also hover a table in the preview and choose **Edit table**, or double-click it. The result is an ordinary Markdown table with its columns lined up.

| Do this | To get this |
| --- | --- |
| Paste cells from Excel, Google Sheets, or Word | They fill in from the current cell, and the table grows to fit |
| Tab · Enter · arrow keys | Move between cells; Tab or Enter in the last row adds another |
| Drag a row number or column letter, or press Alt+arrow | Move the row or column |
| Ctrl+M | Put a formula in the cell |
| Shift+Enter | A line break inside the cell |

The toolbar inserts and deletes rows and columns, aligns a column, and sorts by it. Untick **First row is a heading** for a plain grid, such as a name box or an answer table.

## Maths and exam papers

![An exam paper with fractions, simultaneous equations, marks, and sub-questions](docs/images/exam-paper.png)

Formulas are written in LaTeX and drawn by [KaTeX](https://katex.org), with no internet connection needed. You do not have to know LaTeX: choose **Maths > Formula editor** (Ctrl+M) and pick fractions, roots, integrals, matrices, geometry, statistics, and Greek letters from the palette. Double-click a formula in the preview to change it.

![The formula editor with a palette of algebra structures and a live preview](docs/images/formula-editor.png)

| Type this | To get this |
| --- | --- |
| `$x^2 + 1$` or `\(x^2 + 1\)` | A formula within a sentence |
| `$$x^2 + 1$$`, `\[x^2 + 1\]`, or a ``` ```math ``` block | A formula on its own line, centred |
| `[3 marks]` | Marks at the right-hand edge; the total shows in the status bar |
| `\vspace{3cm}` on its own line | Blank working space |
| `\newpage` on its own line | A page break in PDF and Word |

Start from **Template > Maths exam paper** for a paper with a name box, two sections, and an answers page. In documents with marks, sub-questions are numbered (a), (b) and (i), (ii).

**Word export** turns formulas into native Word equations, so they can still be edited there, and uses real numbered lists, so questions renumber when you add one. Prices such as "$5 and $10" are left as text; write `\$` if a dollar sign is ever mistaken for maths.

## Chemistry

![A chemistry exam paper with a reaction equation, a structural formula, and units](docs/images/chemistry-paper.png)

Choose **Maths > Chemistry editor** (Ctrl+Shift+M) to pick equations, ions, units, molecules, rings, side groups, lone pairs, and reaction schemes, or type the commands yourself. They work in text, in tables, and between dollar signs.

| Type this | To get this |
| --- | --- |
| `\ce{2H2 + O2 -> 2H2O}` | A reaction equation ([mhchem](https://mhchem.github.io/MathJax-mhchem/) syntax) |
| `\ce{N2 + 3H2 <=>[Fe][450 ^\circ C] 2NH3}` | An equilibrium with conditions |
| `\pu{0.100 mol dm-3}` | A quantity with units |
| `\chemfig{H-C(-[2]H)(-[6]H)-O-H}` | A structural formula |
| `\chemfig{*6(-=-(-OH)=-=)}` | A ring with a side group |
| `\schemestart \chemfig{A} \arrow{->[heat]} \chemfig{B} \schemestop` | A reaction scheme |

![The chemistry editor showing ring structures and a preview of aspirin](docs/images/chemistry-editor.png)

Structures are drawn by a renderer written for this editor, which follows the syntax of LaTeX's [chemfig](https://ctan.org/pkg/chemfig) package. It covers atoms, all nine bond types, angles, branches, rings and fused rings, hooks, charges and lone pairs, `\definesubmol`, `\chemname`, and one-line schemes. Electron-pushing arrows (`\chemmove`), vertical or branching schemes, and polymer brackets are not supported. Anything it cannot draw is shown in red with the reason, rather than drawn wrongly.

In Word exports, equations are editable and structures are pictures. **Template > Chemistry exam paper** is a complete example.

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
vendor/katex/
```

The editor's own icons, dialogs, diagram studio, table editor, formula editor, chemical structure renderer, and Word export are plain scripts in `assets/`.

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
npm test                                             # diagrams, maths, chemistry, and tables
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

This project uses Marked, DOMPurify, Mermaid, KaTeX (with its mhchem extension), and docx. Their respective licenses apply to their bundled distributions.
