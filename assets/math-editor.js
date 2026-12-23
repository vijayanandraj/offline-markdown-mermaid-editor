/* Formula editor: pick symbols and structures, or type LaTeX, with a live preview. It has a palette for maths and one for
   chemistry: mhchem equations and chemfig structures.
   Text between « and » in a snippet is a placeholder: it is selected after inserting, ready to type over. */
(function (root) {
  'use strict';
  const T = String.raw;
  const GROUPS = [
    ['Common', [T`\frac{«a»}{«b»}`, T`«x»^{«2»}`, T`«x»_{«1»}`, T`\sqrt{«x»}`, T`\sqrt[«3»]{«x»}`, T`\pm`, T`\times`, T`\div`, T`\cdot`, T`=`, T`\neq`, T`\approx`, T`\left(«x»\right)`, T`\lvert «x» \rvert`, T`«50»\%`, T`90^{\circ}`, T`\pi`, T`\infty`, T`\ldots`, T`\text{«words»}`]],
    ['Algebra', [T`\frac{-b \pm \sqrt{b^2 - 4ac}}{2a}`, T`(«a» + «b»)^{«2»}`, T`\begin{cases} «x + y = 5» \\ «x - y = 1» \end{cases}`, T`\begin{aligned} «2x + 3» &= «7» \\ «x» &= «2» \end{aligned}`, T`\log_{«a»} «x»`, T`\ln «x»`, T`e^{«x»}`, T`\binom{«n»}{«r»}`, T`«n»!`, T`\sum_{«r=1»}^{«n»} «r»`, T`\prod_{«r=1»}^{«n»} «r»`, T`f(x) = \begin{cases} «x^2» & «x \ge 0» \\ «-x» & «x < 0» \end{cases}`]],
    ['Calculus', [T`\frac{d«y»}{d«x»}`, T`\frac{d^2 «y»}{d«x»^2}`, T`\frac{\partial «f»}{\partial «x»}`, T`f'(x)`, T`\int «x» \, dx`, T`\int_{«0»}^{«1»} «x» \, dx`, T`\left[ «x^2» \right]_{«0»}^{«1»}`, T`\iint «f» \, dA`, T`\oint «f» \, ds`, T`\lim_{«x \to 0»} «f(x)»`, T`\lim_{n \to \infty} «a_n»`, T`\nabla «f»`]],
    ['Geometry', [T`\angle «ABC»`, T`\triangle «ABC»`, T`\overline{«AB»}`, T`\overrightarrow{«AB»}`, T`\parallel`, T`\perp`, T`\cong`, T`\sim`, T`\sin «\theta»`, T`\cos «\theta»`, T`\tan «\theta»`, T`\sin^{-1} «x»`, T`\sin^2\theta + \cos^2\theta = 1`, T`\frac{a}{\sin A} = \frac{b}{\sin B}`, T`a^2 = b^2 + c^2 - 2bc\cos A`, T`\pi r^2`]],
    ['Sets & logic', [T`\in`, T`\notin`, T`\subset`, T`\subseteq`, T`\cup`, T`\cap`, T`\emptyset`, T`\{ «1, 2, 3» \}`, T`\{ x : «x > 0» \}`, T`\mathbb{N}`, T`\mathbb{Z}`, T`\mathbb{Q}`, T`\mathbb{R}`, T`\mathbb{C}`, T`\forall`, T`\exists`, T`\Rightarrow`, T`\Leftrightarrow`, T`\therefore`, T`\because`]],
    ['Vectors & matrices', [T`\vec{«v»}`, T`\mathbf{«v»}`, T`\hat{\mathbf{«i»}}`, T`\lvert \vec{«v»} \rvert`, T`\vec{«a»} \cdot \vec{«b»}`, T`\vec{«a»} \times \vec{«b»}`, T`\begin{pmatrix} «x» \\ «y» \end{pmatrix}`, T`\begin{pmatrix} «a» & «b» \\ «c» & «d» \end{pmatrix}`, T`\begin{bmatrix} «1» & «0» & «0» \\ «0» & «1» & «0» \\ «0» & «0» & «1» \end{bmatrix}`, T`\begin{vmatrix} «a» & «b» \\ «c» & «d» \end{vmatrix}`, T`«A»^{-1}`, T`«A»^{T}`]],
    ['Statistics', [T`\bar{«x»}`, T`\mu`, T`\sigma`, T`\sigma^2`, T`\frac{\sum «fx»}{\sum «f»}`, T`\sqrt{\frac{\sum (x - \bar{x})^2}{n}}`, T`P(«A»)`, T`P(«A» \mid «B»)`, T`P(«A» \cup «B»)`, T`X \sim B(«n», «p»)`, T`X \sim N(\mu, \sigma^2)`, T`^{«n»}C_{«r»}`, T`^{«n»}P_{«r»}`]],
    ['Greek', 'alpha beta gamma delta epsilon theta lambda mu pi rho sigma tau phi omega Delta Sigma Omega Phi'.split(' ').map(name => '\\' + name)],
    ['Relations', ['<', '>', T`\le`, T`\ge`, T`\ll`, T`\gg`, T`\equiv`, T`\propto`, T`\to`, T`\mapsto`, T`\mid`, T`\nmid`]]
  ];
  /* Chemistry tiles are whole commands, or pieces: { put, show, into } goes inside a \ce{…} or \chemfig{…} at the cursor. */
  const piece = (into, put, show = put) => ({ into, put, show:`\\${into}{${show}}` }), ce = (put, show) => piece('ce', put, show), fig = (put, show) => piece('chemfig', put, show);
  const CHEMISTRY = [
    ['Equations', [T`\ce{«2H2 + O2 -> 2H2O»}`, T`\ce{«N2 + 3H2 <=> 2NH3»}`, ce(' -> ', '->'), ce(' <=> ', '<=>'), ce(' ->[«heat»] ', '->[heat]'), ce(' ->[«H2SO4»][«\\Delta»] ', T`->[H2SO4][\Delta]`), ce('(s)'), ce('(l)'), ce('(g)'), ce('(aq)'), ce(' v', 'X v'), ce(' ^', 'X ^'), ce('^{«2+»}', 'X^{2+}'), ce('_{«2»}', 'X_{2}'), ce('^{«14»}_{«6»}«C»', '^{14}_{6}C'), ce(' * «5»H2O', 'X * 5H2O'), ce('e-')]],
    ['Formulas & ions', ['H2O', 'CO2', 'NH3', 'HCl', 'H2SO4', 'HNO3', 'NaOH', 'CaCO3', 'CuSO4', 'C6H12O6', 'H+', 'OH-', 'Na+', 'Mg^2+', 'Fe^3+', 'Cl-', 'NH4+', 'NO3-', 'SO4^2-', 'CO3^2-', 'PO4^3-', 'MnO4-', '[Cu(NH3)4]^2+'].map(name => ce(name))],
    ['Quantities', [T`\pu{«25.0 cm3»}`, T`\pu{«0.100 mol dm-3»}`, T`\pu{«298 K»}`, T`\pu{«8.31 J K-1 mol-1»}`, T`\Delta H = \pu{«-286 kJ mol-1»}`, T`n = \frac{m}{M}`, T`c = \frac{n}{V}`, T`pV = nRT`, T`K_c = \frac{[\ce{«C»}]^{«2»}}{[\ce{«A»}][\ce{«B»}]}`, T`\text{pH} = -\log_{10}[\ce{H+}]`, T`E^{\circ}_{\text{cell}}`, T`q = mc\Delta T`, T`\text{rate} = k[\ce{«A»}]^{«2»}`]],
    ['Molecules', [T`\chemfig{H-O-[:-75]H}`, T`\chemfig{O=C=O}`, T`\chemfig{N(-[4]H)(-[6]H)-H}`, T`\chemfig{C(-[2]H)(-[4]H)(-[6]H)-H}`, T`\chemfig{C(-[3]H)(-[5]H)=C(-[1]H)-[7]H}`, T`\chemfig{H-C~C-H}`, T`\chemfig{H-C(-[2]H)(-[6]H)-C(-[2]H)(-[6]H)-O-H}`, T`\chemfig{H_3C-C(=[1]O)-[7]OH}`, T`\chemfig{H_2N-C(-[2]H)(-[6]R)-C(=[1]O)-[7]OH}`, T`\chemfig{-[:30]-[:-30]-[:30]OH}`]],
    ['Rings', [T`\chemfig{*6(-=-=-=)}`, T`\chemfig{**6(------)}`, T`\chemfig{*6(------)}`, T`\chemfig{*5(-----)}`, T`\chemfig{*6(-=-(-OH)=-=)}`, T`\chemfig{*6(-=-(-CH_3)=-=)}`, T`\chemfig{*6(=-*6(-=-=-)=-=-)}`, T`\chemfig{*6(-=-(-O-[::-60](=[::-60]O)-[::60])=(-(=[::60]O)-[::-60]OH)-=)}`, T`\chemfig{HO-[2,0.5,2]?<[7,0.7](-[2,0.5]OH)-[,,,,line width=2pt](-[6,0.5]OH)>[1,0.7](-[6,0.5]OH)-[3,0.7]O-[4]?(-[2,0.3]-[3,0.5]OH)}`]],
    ['Bonds', [fig('-«C»', '-[,.8]'), fig('=«C»', '=[,.8]'), fig('~«C»', '~[,.8]'), fig('<[7]«H»', '<[,.8]'), fig('<:[5]«H»', '<:[,.8]'), fig('-[:«30»]', '-[:30,.8]'), fig('-[:«-30»]', '-[:-30,.8]'), fig('-[2]«H»', '-[2,.7]H'), fig('-[6]«H»', '-[6,.7]H'), fig('-[1]«H»', '-[1,.8]H'), fig('-[7]«H»', '-[7,.8]H')]],
    ['Side groups', [fig('(-[2]H)', 'C(-[2,.7]H)'), fig('(-[6]H)', 'C(-[6,.7]H)'), fig('(=[1]O)', 'C(=[1,.8]O)'), fig('(-OH)', '-[,.7]OH'), fig('(-NH_2)', '-[,.7]NH_2'), fig('(-CH_3)', '-[,.7]CH_3'), fig('(-NO_2)', '-[,.7]NO_2'), fig('(-Cl)', '-[,.7]Cl'), fig('(-COOH)', '-[,.7]COOH'), fig('(-(=[::60]O)-[::-60]OH)', '-[,.7](=[1,.7]O)-[7,.7]OH')]],
    ['Electrons', [fig(T`\charge{90=\:}{«O»}`, T`\charge{90=\:}{O}`), fig(T`\charge{45=\:,135=\:}{«O»}`, T`\charge{45=\:,135=\:}{O}`), fig(T`\charge{0=\:,90=\:,180=\:,270=\:}{«Cl»}`, T`\charge{0=\:,90=\:,180=\:,270=\:}{Cl}`), fig(T`\charge{0=\.}{«Cl»}`, T`\charge{0=\.}{Cl}`), fig(T`\charge{45=+}{«N»}`, T`\charge{45=+}{N}`), fig(T`\charge{45=-}{«O»}`, T`\charge{45=-}{O}`)]],
    ['Schemes', [T`\chemname{\chemfig{«*6(-=-=-=)»}}{«Benzene»}`, T`\schemestart \chemfig{«H_2C=CH_2»} \+ \chemfig{«H-Br»} \arrow{->} \chemfig{«H_3C-CH_2-Br»} \schemestop`, T`\schemestart \chemfig{«A»} \arrow{->[«Ni»][«150 °C»]} \chemfig{«B»} \schemestop`, T`\schemestart \chemfig{«A»} \arrow{<=>} \chemfig{«B»} \schemestop`]]
  ];
  const PLACEHOLDERS = { maths:'Pick from above or type, for example \\frac{1}{2}', chemistry:'Pick from above or type, for example \\ce{H2O} or \\chemfig{H-O-H}' };
  let ui = null, state = null;
  const plain = snippet => snippet.replace(/[«»]/g, '');

  function build() {
    const el = tag => document.createElement(tag), dialog = el('dialog'); dialog.className = 'math-dialog'; dialog.setAttribute('aria-labelledby', 'mathDialogTitle');
    dialog.innerHTML = `<header><h2 id="mathDialogTitle">Formula editor</h2><button type="button" class="math-close" aria-label="Close"></button></header>
      <div class="math-tabs" role="tablist" aria-label="Symbol groups"></div><div class="math-tiles" role="tabpanel"></div>
      <div class="math-work"><label for="mathSource">LaTeX</label><textarea id="mathSource" rows="4" spellcheck="false" placeholder="Pick from above or type, for example \\frac{1}{2}"></textarea>
      <span class="math-label">Preview</span><div class="math-preview" aria-live="polite"></div><output class="math-problem"></output></div>
      <footer><label class="math-check"><input type="checkbox"> On its own line, centred</label><span></span><button type="button" class="math-draw">Draw structure…</button><button type="button" class="math-cancel">Cancel</button><button type="button" class="primary math-apply"></button></footer>`;
    const pick = selector => dialog.querySelector(selector); ui = { dialog, tabs:pick('.math-tabs'), tiles:pick('.math-tiles'), source:pick('textarea'), preview:pick('.math-preview'), problem:pick('.math-problem'), display:pick('.math-check input'), apply:pick('.math-apply'), draw:pick('.math-draw') }; ui.draw.prepend(root.Icons.create('molecule', 15)); ui.draw.addEventListener('click', drawStructure);
    pick('.math-close').append(root.Icons.create('close')); document.body.append(dialog);
    const buildTabs = groups => ui.tabs.replaceChildren(...groups.map(([name], index) => { const tab = el('button'); tab.type = 'button'; tab.role = 'tab'; tab.textContent = name; tab.addEventListener('click', () => showGroup(index)); return tab; })); ui.buildTabs = buildTabs;
    ui.tabs.addEventListener('keydown', event => { const step = { ArrowRight:1, ArrowLeft:-1 }[event.key]; if (!step) return; event.preventDefault(); const tabs = [...ui.tabs.children], to = (tabs.indexOf(document.activeElement) + step + tabs.length) % tabs.length; showGroup(to); tabs[to].focus(); });
    ui.source.addEventListener('input', refresh); ui.display.addEventListener('change', refresh);
    ui.source.addEventListener('keydown', event => {
      if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); apply(); }
      // Tab hops to the next {…} so a fraction can be filled in without the mouse.
      if (event.key === 'Tab' && !event.shiftKey) { const slot = /\{([^{}]*)\}/g; slot.lastIndex = ui.source.selectionEnd; const found = slot.exec(ui.source.value); if (found) { event.preventDefault(); ui.source.setSelectionRange(found.index + 1, found.index + 1 + found[1].length); } }
    });
    ui.apply.addEventListener('click', apply); pick('.math-cancel').addEventListener('click', close); pick('.math-close').addEventListener('click', close);
    dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
  }
  function showGroup(index) {
    [...ui.tabs.children].forEach((tab, i) => { tab.setAttribute('aria-selected', String(i === index)); tab.tabIndex = i === index ? 0 : -1; });
    ui.tiles.replaceChildren(...state.groups[index][1].map(snippet => { const tile = document.createElement('button'), tex = plain(snippet.show || snippet); tile.type = 'button'; tile.title = tex; tile.setAttribute('aria-label', tex); root.MathText.draw(tile, tex, false); tile.addEventListener('click', () => insert(snippet)); return tile; }));
  }
  /* Whether the cursor is between the braces of a command. */
  function within(name) { const before = ui.source.value.slice(0, ui.source.selectionStart), at = before.lastIndexOf(`\\${name}{`); if (at < 0) return false; let depth = 0; for (const c of before.slice(at + name.length + 1).replace(/\\[\s\S]/g, '')) depth += c === '{' ? 1 : c === '}' ? -1 : 0; return depth > 0; }
  function insert(snippet) {
    if (snippet.into) snippet = within(snippet.into) ? snippet.put : `\\${snippet.into}{${snippet.put.trim()}}`;
    const { source } = ui, start = source.selectionStart, selected = source.value.slice(start, source.selectionEnd); let text = snippet;
    if (selected && /«/.test(text)) text = text.replace(/«[^»]*»/, () => selected);
    // A command such as \pi must not run into a letter that follows or comes before it.
    const before = source.value.slice(0, start), after = source.value.slice(source.selectionEnd); if (/\\[A-Za-z]+$/.test(before) && /^[A-Za-z]/.test(plain(text))) text = ' ' + text; if (/\\[A-Za-z]+$/.test(plain(text)) && /^[A-Za-z]/.test(after)) text += ' ';
    const hole = /«([^»]*)»/.exec(text), result = plain(text); source.setRangeText(result, start, source.selectionEnd, 'end');
    if (hole) { const at = start + plain(text.slice(0, hole.index)).length; source.setSelectionRange(at, at + hole[1].length); }
    source.focus(); refresh();
  }
  function refresh() {
    const tex = ui.source.value.trim(); ui.apply.disabled = !tex; ui.problem.textContent = ''; ui.preview.classList.toggle('empty', !tex);
    if (!tex) { ui.preview.textContent = state.kind === 'chemistry' ? 'Your equation or structure appears here' : 'Your formula appears here'; return; }
    try { if (root.Chemfig.isStructure(tex)) root.Chemfig.render(tex); else root.katex.renderToString(tex, { displayMode:ui.display.checked, strict:'ignore', trust:false }); } catch (error) { ui.problem.textContent = String(error.message).replace(/^KaTeX parse error: /, ''); }
    root.MathText.draw(ui.preview, tex, ui.display.checked);
  }
  /* Opens the structure at the cursor (or the only one) for drawing, or starts another. */
  function drawStructure() {
    const { source } = ui, at = source.selectionStart, found = [...source.value.matchAll(/\\chemfig\*?\s*(?=\{)/g)].map(m => { try { return { start:m.index, end:root.Chemfig.group(source.value, m.index + m[0].length).end }; } catch (_) { return null; } }).filter(Boolean), here = found.find(f => at >= f.start && at <= f.end) || (found.length === 1 ? found[0] : null), tex = here ? source.value.slice(here.start, here.end) : '';
    if (tex && !root.StructureEditor.canEdit(tex)) { ui.problem.textContent = 'This structure uses code that can only be edited as text.'; return; }
    root.StructureEditor.open({ tex, choosePlace:false, onApply:({ tex:drawn }) => { source.setRangeText(drawn, here ? here.start : source.selectionStart, here ? here.end : source.selectionEnd, 'end'); source.focus(); refresh(); } });
  }
  function close() { ui.dialog.close(); state = null; }
  async function apply() {
    const tex = ui.source.value.trim(); if (!tex || !state) return;
    if (/\n[ \t]*\n/.test(tex) || root.MathText.write(tex, ui.display.checked) === null) { ui.problem.textContent = 'Leave out $ signs (write \\$ for a dollar) and blank lines.'; return; }
    const { onApply } = state, display = ui.display.checked; close(); onApply({ tex, display });
  }
  /* onApply receives { tex, display }. With inline set, the formula has to stay within a line, as in a table cell. */
  function open({ tex = '', display = false, inline = false, isNew = true, kind = root.MathText.isChemistry(tex) ? 'chemistry' : 'maths', onApply }) {
    if (!ui) build(); const groups = kind === 'chemistry' ? CHEMISTRY : GROUPS; state = { onApply, kind, groups }; ui.buildTabs(groups); ui.dialog.querySelector('h2').textContent = kind === 'chemistry' ? 'Chemistry editor' : 'Formula editor'; ui.source.placeholder = PLACEHOLDERS[kind]; ui.dialog.classList.toggle('chemistry', kind === 'chemistry'); ui.draw.hidden = kind !== 'chemistry'; ui.source.value = tex; ui.display.checked = display && !inline; ui.display.parentElement.hidden = inline; ui.apply.textContent = isNew ? 'Insert' : 'Update';
    ui.dialog.showModal(); showGroup(0); refresh(); ui.source.focus(); ui.source.setSelectionRange(tex.length, tex.length);
  }
  root.MathEditor = Object.freeze({ open, groups:GROUPS.map(([name, snippets]) => [name, snippets.map(plain)]), chemistry:CHEMISTRY.map(([name, snippets]) => [name, snippets.map(snippet => plain(snippet.show || snippet))]) });
})(globalThis);
