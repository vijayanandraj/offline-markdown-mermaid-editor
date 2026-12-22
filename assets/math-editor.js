/* Formula editor: pick symbols and structures, or type LaTeX, with a live preview.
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
  let ui = null, state = null;
  const plain = snippet => snippet.replace(/[«»]/g, '');

  function build() {
    const el = tag => document.createElement(tag), dialog = el('dialog'); dialog.className = 'math-dialog'; dialog.setAttribute('aria-labelledby', 'mathDialogTitle');
    dialog.innerHTML = `<header><h2 id="mathDialogTitle">Formula editor</h2><button type="button" class="math-close" aria-label="Close"></button></header>
      <div class="math-tabs" role="tablist" aria-label="Symbol groups"></div><div class="math-tiles" role="tabpanel"></div>
      <div class="math-work"><label for="mathSource">LaTeX</label><textarea id="mathSource" rows="4" spellcheck="false" placeholder="Pick from above or type, for example \\frac{1}{2}"></textarea>
      <span class="math-label">Preview</span><div class="math-preview" aria-live="polite"></div><output class="math-problem"></output></div>
      <footer><label class="math-check"><input type="checkbox"> On its own line, centred</label><span></span><button type="button" class="math-cancel">Cancel</button><button type="button" class="primary math-apply"></button></footer>`;
    const pick = selector => dialog.querySelector(selector); ui = { dialog, tabs:pick('.math-tabs'), tiles:pick('.math-tiles'), source:pick('textarea'), preview:pick('.math-preview'), problem:pick('.math-problem'), display:pick('.math-check input'), apply:pick('.math-apply') };
    pick('.math-close').append(root.Icons.create('close')); document.body.append(dialog);
    GROUPS.forEach(([name], index) => { const tab = el('button'); tab.type = 'button'; tab.role = 'tab'; tab.textContent = name; tab.addEventListener('click', () => showGroup(index)); ui.tabs.append(tab); });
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
    ui.tiles.replaceChildren(...GROUPS[index][1].map(snippet => { const tile = document.createElement('button'), tex = plain(snippet); tile.type = 'button'; tile.title = tex; tile.setAttribute('aria-label', tex); root.MathText.draw(tile, tex, false); tile.addEventListener('click', () => insert(snippet)); return tile; }));
  }
  function insert(snippet) {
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
    if (!tex) { ui.preview.textContent = 'Your formula appears here'; return; }
    try { root.katex.renderToString(tex, { displayMode:ui.display.checked, strict:'ignore', trust:false }); } catch (error) { ui.problem.textContent = String(error.message).replace(/^KaTeX parse error: /, ''); }
    root.MathText.draw(ui.preview, tex, ui.display.checked);
  }
  function close() { ui.dialog.close(); state = null; }
  async function apply() {
    const tex = ui.source.value.trim(); if (!tex || !state) return;
    if (/(?<!\\)\$/.test(tex) || /\n[ \t]*\n/.test(ui.source.value.trim())) { ui.problem.textContent = 'Leave out $ signs (write \\$ for a dollar) and blank lines.'; return; }
    const { onApply } = state, display = ui.display.checked; close(); onApply({ tex, display });
  }
  /* onApply receives { tex, display }. With inline set, the formula has to stay within a line, as in a table cell. */
  function open({ tex = '', display = false, inline = false, isNew = true, onApply }) {
    if (!ui) build(); state = { onApply }; ui.source.value = tex; ui.display.checked = display && !inline; ui.display.parentElement.hidden = inline; ui.apply.textContent = isNew ? 'Insert' : 'Update';
    ui.dialog.showModal(); showGroup(0); refresh(); ui.source.focus(); ui.source.setSelectionRange(tex.length, tex.length);
  }
  root.MathEditor = Object.freeze({ open, groups:GROUPS.map(([name, snippets]) => [name, snippets.map(plain)]) });
})(globalThis);
