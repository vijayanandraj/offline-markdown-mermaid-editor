<p align="center"><img src="src-tauri/icons/128x128.png" width="88" alt=""></p>
<h1 align="center">SciePad</h1>
<p align="center">A free, private editor for scientific and technical writing.</p>
<p align="center"><b><a href="https://sciepad.com">See how it works</a></b> &nbsp;·&nbsp; <b><a href="https://sciepad.com/app/">Open it in your browser</a></b> &nbsp;·&nbsp; <b><a href="https://github.com/vijayanandraj/sciepad/releases/latest">Download for Windows</a></b></p>

![SciePad showing a finished page with a formula, the structure of aspirin and a table, and a panel of things to insert beside it](docs/images/editor.png)

SciePad is for papers, lab reports, exam papers, and technical documents: anything where words sit next to formulas, structures, tables, and diagrams. You write straight onto the finished page. Click a formula, molecule, table, or diagram and its tools appear beside the page, so you do not need to know LaTeX or Markdown.

| Write | With |
| --- | --- |
| **Formulas** | Buttons for maths, and parts you click and fill in, or LaTeX if you know it |
| **Molecules** | A drag-and-drop structure editor that works out the formula and mass |
| **Physics** | Buttons for equations, units, and constants, with shorthand for vectors, derivatives, and quantum notation |
| **Reactions and units** | A chemistry palette, or mhchem commands |
| **Tables** | A small spreadsheet that takes a paste from Excel or Google Sheets |
| **Diagrams** | A drag-and-drop studio for flowcharts, sequences, states, classes, and data models |
| **Exam papers** | Marks with a running total, working space, page breaks, and (a), (i) numbering |

Export to **PDF**, or to **Word** with equations that can still be edited there. Everything works offline. There are no accounts, and your documents are never uploaded.

**Start from a template:** research paper, lab report, maths exam, physics exam, chemistry exam, low-level design, and instructions for AI coding assistants.

> SciePad used to be at [sciepad.vercel.app](https://sciepad.vercel.app/app/), and before that at [offline-markdown-mermaid-editor.vercel.app](https://offline-markdown-mermaid-editor.vercel.app/app/), when it was called "Offline Markdown Editor". Those addresses still work. Browsers keep documents separately for each address, so open the old one and choose **Copy my documents there** to bring yours across.

## Writing on the page

| Do this | To get this |
| --- | --- |
| Click any text | Write there; **Enter** starts a new paragraph or list item |
| Click a formula, molecule, table, or diagram | Change it where it stands, with its tools beside the page |
| Press **/** on an empty line, or **+** beside a block | A list of everything you can insert |
| Press **Esc**, then the arrow keys | Move between blocks; Enter opens one, Del removes it |
| **Ctrl+Z** and **Ctrl+Y** | Undo and redo every change, including drawings and Clear |

The document is always a plain Markdown file underneath. **Split** shows the source beside the page, and **Source** shows only the source. In a narrow window the tools move to the bottom.

## Molecules

![Drawing benzoic acid: a ring is dropped on the page, a bond is pulled out, a double bond and an OH group are added, and the structure is inserted](docs/images/structure-editor.gif)

Choose **Molecule** under Insert, or click a structure on the page. The arrows button gives the drawing the whole window.

| Do this | To get this |
| --- | --- |
| Drop a ring, atom, or group on the canvas | Start a molecule |
| Drop a group on an atom, or a ring on a bond | Attach it, or fuse the two |
| Pull the round **+** on an atom | Draw a bond; release on another atom to join them |
| Double-click a bond, or press 1, 2, or 3 | Single, double, or triple |
| Press a letter such as O or N, or double-click an atom | Change the atom, or type a group such as CH3 |
| Drag an atom or a selection | Move it; drop one atom on another to merge them |
| Tab · Del · Ctrl+Z | Add a bond · remove · undo |

The molecular formula and relative mass update as you draw. Atoms with too many bonds are pointed out, and missing hydrogens can be filled in with one click.

Drawings are saved as [chemfig](https://ctan.org/pkg/chemfig) code, a syntax used in LaTeX, which **Show code** lets you see and edit. Reaction schemes are written as code.

## Chemistry

![A chemistry exam paper with a structural formula and marks](docs/images/chemistry-paper.png)

**Reaction** under Insert (Ctrl+Shift+M) has equations, ions, units, molecules, rings, lone pairs, and reaction schemes to pick from. They work in text, in tables, and between dollar signs.

| Type this | To get this |
| --- | --- |
| `\ce{2H2 + O2 -> 2H2O}` | A reaction equation ([mhchem](https://mhchem.github.io/MathJax-mhchem/) syntax) |
| `\ce{N2 + 3H2 <=>[Fe][450 ^\circ C] 2NH3}` | An equilibrium with conditions |
| `\pu{0.100 mol dm-3}` | A quantity with units |
| `\chemfig{*6(-=-(-OH)=-=)}` | A structure |
| `\schemestart \chemfig{A} \arrow{->[heat]} \chemfig{B} \schemestop` | A reaction scheme |

Structures are drawn by a renderer written for SciePad. It covers atoms, all nine bond types, angles, branches, rings and fused rings, hooks, charges and lone pairs, `\definesubmol`, `\chemname`, and one-line schemes. Electron-pushing arrows (`\chemmove`), vertical or branching schemes, and polymer brackets are not supported. Anything it cannot draw is shown in red with the reason, rather than drawn wrongly.

## Physics

**Physics** under Insert has equations for mechanics, electricity, waves and light, heat, and modern physics, along with units and constants. Click a unit while a value is chosen to add it to that value.

| Type this | To get this |
| --- | --- |
| `$\pu{9.8 m s-2}$`, `$\pu{3.0E8 m s-1}$` | A value with its unit; `E8` becomes × 10⁸ |
| `$\dv{x}{t}$`, `$\dv[2]{x}{t}$` | A derivative, and a second derivative |
| `$\pdv{f}{x}$`, `$\pdv{f}{x}{y}$` | Partial derivatives |
| `$\vb{F}$`, `$\va{F}$`, `$\vu{n}$` | A vector in bold, with an arrow, or a unit vector |
| `$\grad$`, `$\divergence$`, `$\curl$`, `$\laplacian$` | ∇, ∇·, ∇×, ∇² |
| `$\abs{x}$`, `$\norm{v}$`, `$\order{x^2}$`, `$\dd$` | Size, length, order, and an upright d |
| `$\bra{a}$`, `$\ket{b}$`, `$\braket{a \| b}$` | Quantum states |
| `$\ev{A}$`, `$\mel{a}{H}{b}$`, `$\comm{x}{p}$`, `$\acomm{x}{p}$` | Expectation values, matrix elements, and commutators |

The names follow the LaTeX [physics](https://ctan.org/pkg/physics) package. Circuits, force diagrams, and ray diagrams cannot be drawn yet; add those as pictures.

## Maths and exam papers

![An exam paper with fractions, simultaneous equations, marks, and sub-questions](docs/images/exam-paper.png)

**Formula** under Insert (Ctrl+M) has fractions, roots, integrals, matrices, geometry, statistics, and Greek letters. Click a part of the formula, such as the top of a fraction, and type to change it; Tab goes to the next part.

![A formula on the page with one part chosen, and the box and buttons that change it](docs/images/formula-editor.png)

For an exam paper, **Insert > Exam paper** adds questions, parts, marks, and working space. Later questions are numbered again, and the outline shows the marks for each question and in all.

In the source these are written as:

| Type this | To get this |
| --- | --- |
| `$x^2 + 1$` or `\(x^2 + 1\)` | A formula within a sentence |
| `$$x^2 + 1$$` or `\[x^2 + 1\]` | A formula on its own line, centred |
| `[3 marks]` | Marks at the right-hand edge; the total shows in the outline |
| `\vspace{3cm}` on its own line | Blank working space |
| `\newpage` on its own line | A page break in PDF and Word |

In documents with marks, sub-questions are numbered (a), (b) and (i), (ii). Prices such as "$5 and $10" are left as text; write `\$` if a dollar sign is ever mistaken for maths.

## Tables

![A table being edited on the page, with buttons for rows, columns, alignment, and sorting beside it](docs/images/table-editor.png)

Choose **Table** under Insert, or click a table on the page.

| Do this | To get this |
| --- | --- |
| Paste cells from Excel, Google Sheets, or Word | They fill in from the current cell, and the table grows to fit |
| Tab · Enter · arrow keys | Move between cells; Tab or Enter in the last row adds another |
| Drag a row number or column letter, or press Alt+arrow | Move the row or column |
| Ctrl+M | Put a formula in the cell |
| Shift+Enter | A line break inside the cell |

Untick **First row is a heading** for a plain grid, such as a name box or an answer table.

## Diagrams

![Editing a flowchart: a decision is dropped on a line, a new box is pulled out and connected back, a box is recoloured, and the document updates](docs/images/studio-flowchart.gif)

Choose one under **Insert > Diagrams**, or click a diagram on the page. The canvas is the diagram [Mermaid](https://mermaid.js.org) really draws, so what you arrange is what the document shows.

| Do this | To get this |
| --- | --- |
| Drop a shape on a line | Insert it between the two boxes |
| Drop a shape on a box | Connect it before or after that box |
| Drag a round **+** handle to another box | Connect them (click it to add the next box) |
| Drag a box onto a line, a box, or a group | Move it there, swap the two, or put it in the group |
| Drag between lifelines in a sequence diagram | Draw a message; drag messages and names to reorder them |
| Double-click text, or press Enter | Edit it in place |

![Editing a sequence diagram: a message is drawn between two lifelines, wrapped in an if / else, and the participants are reordered](docs/images/studio-sequence.gif)

Flowchart, sequence, state, class, and entity relationship diagrams can be edited visually. Other types, and diagrams using syntax the studio cannot follow, open with live code editing instead, so nothing in them is lost. Diagrams can be saved as SVG or PNG.

| On the page | Class diagrams, using the whole window | Dark mode |
| --- | --- | --- |
| ![A flowchart being edited on the page, with shapes to drag beside it](docs/images/diagram.png) | ![A class diagram in the studio, with the selected class and its members in the side panel](docs/images/studio-class.png) | ![A flowchart with a group in the studio in dark mode](docs/images/studio-dark.png) |

## Documents and sharing

- **Documents** keeps everything you write in this browser or app, saved as you type. A template starts a new document, and never replaces what you have.
- **File > Open file** (Ctrl+O) and **Save to a file** (Ctrl+S) work with ordinary Markdown files, so your writing is never locked in.
- **Export** makes Word, PDF, HTML, and Markdown files. Word keeps headings, lists, tables, and numbering. Formulas and reaction equations become native Word equations; structures and diagrams become pictures.
- **Export > Copy a read-only link** copies a link that contains the document itself. The document travels in the part of the link that browsers never send to a server. Documents with embedded images make long links that some chat or email apps cut off.
- The **eye** button fills the screen for reading. Esc closes it.

## Windows app

**[Download the latest installer](https://github.com/vijayanandraj/sciepad/releases/latest)** for 64-bit Windows. It installs for the current user and opens `.md` and `.markdown` files. If you have Offline Markdown Editor, the installer replaces it and keeps your documents.

It is not code-signed, so Windows SmartScreen may warn the first time it runs; the release notes include a SHA-256 checksum for checking the download. The app can only read and write files you pick in a dialog or open from Explorer. Documents in the app are separate from those in your browser.

## Privacy

Documents are stored on your device: in the browser's local storage (typically about 5 MB per site, shared by all documents and embedded images), or in the Windows app's own folder. There is no account system, and documents are never uploaded. A share link contains the document, so anyone who has the link can read it.

sciepad.com counts visits with [Cloudflare Web Analytics](https://www.cloudflare.com/web-analytics/), which records things like which page was opened, which site the visitor came from, and how fast the page loaded. It uses no cookies, and nothing you write is sent, including what is inside a share link. The Windows app has no analytics.

## For developers

```bash
npm install
npm run build       # copies the libraries into vendor/
```

Then open `index.html`. There is no framework or bundler: the page is `index.html`, and each editor is a plain script in `assets/`.

| Path | What it holds |
| --- | --- |
| `assets/live-page.js` | Writing on the page, and the panel beside it |
| `assets/blocks.js` | Where each part of the page sits in the Markdown source |
| `assets/history.js` | Undo and redo |
| `assets/math.js`, `math-parts.js`, `math-editor.js` | Formulas and chemistry in Markdown, their parts, and their palettes |
| `assets/chemfig.js` | The structure renderer |
| `assets/structure-model.js`, `structure-editor.js` | Drawing molecules, and converting them to and from chemfig |
| `assets/tables.js`, `table-editor.js` | Tables |
| `assets/diagram-models.js`, `diagram-studio.js` | Diagrams |
| `assets/templates.js` | The welcome page, document templates, and starter diagrams |
| `assets/docx-export.js` | Word export |
| `src-tauri/` | The Windows app |
| `site/` | The landing page, its videos, and the sample documents it opens |

```bash
npm test                                             # all of the above, except the screens
cargo test --manifest-path src-tauri/Cargo.toml      # the Windows app
npm run app:dev                                      # run the Windows app from source
npm run app:build                                    # build its installer, in src-tauri/target/release/bundle/nsis/
npm run app:store                                    # package it for the Microsoft Store; see docs/microsoft-store.md
```

The Windows app is built with [Tauri](https://tauri.app). It needs [Node.js](https://nodejs.org), [Rust](https://rustup.rs) (MSVC toolchain), and the Visual Studio C++ Build Tools with a Windows SDK. Cloudflare Pages publishes sciepad.com by running `npm run build:site`, which puts the landing page from `site/` at the top of `public/` and the editor under `public/app/`. The landing page passes older share links on to the editor. Vercel publishes the same site at the earlier addresses, so that people can copy their documents from there.

The app identifier and the browser storage names still say "offline-markdown-editor". That is deliberate: changing them would leave people's existing documents behind.

## Support the project

SciePad is free to use. If it helps you, [star it on GitHub](https://github.com/vijayanandraj/sciepad) to make it easier for others to find.

## License

[MIT](LICENSE). SciePad uses Marked, DOMPurify, Mermaid, KaTeX (with its mhchem extension), and docx, under their own licenses.
