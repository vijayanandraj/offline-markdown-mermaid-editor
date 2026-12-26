# SciePad in the Microsoft Store

What goes into each page of the Partner Center submission, and how to make the package.

## Making the package

1. Put the values from **Product identity** in Partner Center into `src-tauri/store/identity.json`:

   ```json
   {
     "name": "Package/Identity/Name",
     "publisher": "Package/Identity/Publisher",
     "publisherDisplayName": "Package/Properties/PublisherDisplayName"
   }
   ```

2. Run `npm run app:store`. The package appears in `src-tauri/target/release/bundle/msix/`.

The Store signs the package, so no certificate is needed. Each upload needs a higher version in `package.json` than the last one.

To try the package first, turn on Developer Mode in Windows, run `node scripts/build-store.mjs --trial` after a build, and then:

```powershell
Add-AppxPackage -Register src-tauri\target\release\bundle\msix\files\AppxManifest.xml
```

`Get-AppxPackage SciePad.Trial | Remove-AppxPackage` removes it, along with the documents in it.

## How it differs from the installer version

- Documents are kept in the package's own folder. The first time it starts, it copies the documents of the installer version. After that the two are separate.
- Removing it deletes the documents kept in the app, without asking. The uninstaller of the other version asks first.
- The Store updates it.

## Pricing and availability

Free (a base price of 0), in all markets, public. The currency list looks empty until you type in it.

## Properties

| Field | Value |
| --- | --- |
| Category | Productivity |
| Privacy policy | https://sciepad.com/privacy/ |
| Website | https://sciepad.com |
| Support | https://github.com/vijayanandraj/sciepad/issues |
| Uses personal information | Yes. Microsoft counts opening documents and photos as this |
| Backups to OneDrive | Off, because SciePad says documents stay on the device |

## Age ratings

The questionnaire is a declaration by the publisher. The facts it asks about: SciePad is a utility with no violence, sexual content, gambling, purchases, or advertising. People cannot talk to each other or share content through it, it does not share their location, and it does not collect personal information.

## Submission options

**Why the app needs `runFullTrust`:**

> SciePad is a Win32 desktop app, built with Tauri (Rust) and Microsoft Edge WebView2, and packaged as MSIX. It needs runFullTrust because it is a classic desktop program, which cannot run in an app container. It uses this only to show its window and to open and save the Markdown, Word, HTML, and picture files that the user chooses in the standard Windows dialogs or opens from File Explorer. It does not ask for administrator rights, install services or drivers, or run in the background.

**Notes for certification:**

> No account or sign-in is needed, and everything works offline. To see the main features: open Documents and choose a template such as "Chemistry exam paper", then click a formula, structure, table, or diagram on the page to edit it. Export makes Word, PDF, HTML, and Markdown files. SciePad opens .md and .markdown files from File Explorer, but does not make itself the default app for them.

## Store listing (English, United States)

**Short description**

> For writing that needs more than words. Add formulas, molecules, tables, and diagrams to question papers, notes, lab reports, and design documents by clicking.

**Description**

> SciePad needs Microsoft Edge WebView2, which is part of Windows 11 and of up-to-date Windows 10.
>
> SciePad is for writing that needs more than words: question papers, class notes, lab reports, and design documents. You write straight onto the finished page. Click a formula, molecule, table, or diagram and its tools appear beside it, so you do not need to know LaTeX or Markdown.
>
> FORMULAS: Build maths and physics from buttons, then click any part to fill it in. Or type LaTeX if you know it.
>
> MOLECULES: Drag rings, atoms, and groups together. SciePad works out the molecular formula and relative mass, and points out atoms with too many bonds.
>
> TABLES: Edit them like a small spreadsheet, and paste cells from Excel or Google Sheets.
>
> DIAGRAMS: Drag shapes to make flowcharts, sequence, state, class, and entity relationship diagrams.
>
> EXAM PAPERS: Marks add themselves up, questions number themselves, and working space can be dragged to size.
>
> Start from a template, and export to PDF, or to Word with equations that can still be edited there.
>
> Your work stays on your device. There is no account, nothing you write is uploaded, and everything works offline. Documents are ordinary Markdown files underneath, so you can take them anywhere. Documents kept inside the app are deleted if you uninstall it, so save files of anything that matters.
>
> SciePad is free and open source under the MIT license.

**Product features**

- Write on the finished page, with tools beside it
- Formulas, physics equations, and chemical reactions from buttons
- Drag-and-drop structure editor for molecules
- Visual editor for flowcharts and four other kinds of diagram
- Tables that take a paste from Excel or Google Sheets
- Exam papers with marks that add themselves up
- Export to Word with editable equations, PDF, HTML, and Markdown
- Works offline, with no account

**Search terms** (at most seven)

equation editor, chemistry editor, exam paper maker, markdown editor, lab report, diagram editor, LaTeX

**Copyright**

© 2026 Vijay Anand Raj

**Screenshots**, in this order

| File | Caption |
| --- | --- |
| `docs/images/store-page.png` | Write on the finished page, with everything you can insert beside it |
| `docs/images/chemistry-paper.png` | Draw molecules where they stand in an exam paper |
| `docs/images/diagram.png` | Drag shapes to make a diagram |
| `docs/images/table-editor.png` | Edit tables like a small spreadsheet |
| `docs/images/store-exam.png` | Set an exam paper with marks that add themselves up |

**Store logo** (1:1, 300 × 300): `src-tauri/store/Assets/Square150x150Logo.scale-200.png`
