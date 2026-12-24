/* Formula editor: pick symbols and structures, or type LaTeX, with a live preview. It has a palette for maths, one for
   physics, and one for chemistry: mhchem equations and chemfig structures.
   Text between « and » in a snippet is a placeholder: it is selected after inserting, ready to type over.
   open() shows it in a window. mount() puts the same tools beside a formula on the page, which then changes as you type. */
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
  /* Physics tiles. A unit goes inside a \pu{…} at the cursor, or makes one. */
  const unit = put => piece('pu', ' ' + put, put);
  const PHYSICS = [
    ['Values & units', [T`\pu{«9.8 m s-2»}`, T`\pu{«3.0E8 m s-1»}`, T`\pu{«(9.8 +- 0.1) m s-2»}`, T`«2.5» \times 10^{«3»}`, ...['m', 'kg', 's', 'm s-1', 'm s-2', 'N', 'J', 'W', 'Pa', 'Hz', 'K', '^\\circ C', 'A', 'V', '\\Omega', 'C', 'F', 'T', 'Wb', 'H', 'N m', 'kg m-3', 'kW h', 'eV'].map(unit)]],
    ['Mechanics', [T`v = u + at`, T`s = ut + \frac{1}{2}at^2`, T`v^2 = u^2 + 2as`, T`v = \frac{\Delta s}{\Delta t}`, T`F = ma`, T`W = mg`, T`p = mv`, T`F = \frac{\Delta p}{\Delta t}`, T`W = Fs\cos\theta`, T`E_k = \frac{1}{2}mv^2`, T`E_p = mgh`, T`P = \frac{W}{t}`, T`\tau = Fd`, T`F = \mu N`, T`F = \frac{mv^2}{r}`, T`\omega = \frac{2\pi}{T}`, T`F = \frac{Gm_1m_2}{r^2}`, T`\rho = \frac{m}{V}`, T`P = \frac{F}{A}`, T`P = h\rho g`, T`F = kx`, T`T = 2\pi\sqrt{\frac{l}{g}}`]],
    ['Electricity', [T`V = IR`, T`Q = It`, T`P = VI`, T`P = I^2R`, T`P = \frac{V^2}{R}`, T`R = R_1 + R_2`, T`\frac{1}{R} = \frac{1}{R_1} + \frac{1}{R_2}`, T`R = \frac{\rho l}{A}`, T`\varepsilon = I(R + r)`, T`C = \frac{Q}{V}`, T`E = \frac{1}{2}CV^2`, T`F = \frac{1}{4\pi\varepsilon_0}\frac{q_1q_2}{r^2}`, T`E = \frac{F}{q}`, T`F = BIl\sin\theta`, T`F = qvB\sin\theta`, T`\Phi = BA\cos\theta`, T`\varepsilon = -N\frac{\Delta\Phi}{\Delta t}`, T`\frac{V_s}{V_p} = \frac{N_s}{N_p}`]],
    ['Waves & light', [T`v = f\lambda`, T`f = \frac{1}{T}`, T`y = A\sin(\omega t - kx)`, T`n = \frac{\sin i}{\sin r}`, T`n_1\sin\theta_1 = n_2\sin\theta_2`, T`n = \frac{c}{v}`, T`\sin c = \frac{1}{n}`, T`\frac{1}{f} = \frac{1}{v} - \frac{1}{u}`, T`\frac{1}{f} = \frac{1}{u} + \frac{1}{v}`, T`m = \frac{h_i}{h_o}`, T`P = \frac{1}{f}`, T`\lambda = \frac{ax}{D}`, T`d\sin\theta = n\lambda`, T`I = \frac{P}{4\pi r^2}`]],
    ['Heat', [T`Q = mc\Delta T`, T`Q = mL`, T`pV = nRT`, T`\frac{p_1V_1}{T_1} = \frac{p_2V_2}{T_2}`, T`\frac{3}{2}kT`, T`\Delta U = Q - W`, T`\eta = 1 - \frac{T_c}{T_h}`, T`\Delta S = \frac{Q}{T}`, T`P = \sigma AT^4`]],
    ['Modern', [T`E = hf`, T`E = \frac{hc}{\lambda}`, T`hf = \phi + E_{k,\text{max}}`, T`\lambda = \frac{h}{p}`, T`E = mc^2`, T`\gamma = \frac{1}{\sqrt{1 - \frac{v^2}{c^2}}}`, T`N = N_0e^{-\lambda t}`, T`T_{1/2} = \frac{\ln 2}{\lambda}`, T`A = \lambda N`, T`E_n = -\frac{\pu{13.6 eV}}{n^2}`, T`\Delta x \, \Delta p \ge \frac{\hbar}{2}`, T`\ce{«^{226}_{88}Ra -> ^{222}_{86}Rn + ^{4}_{2}He»}`, T`\ce{«^{14}_{6}C -> ^{14}_{7}N + ^{0}_{-1}e»}`]],
    ['Vectors & calculus', [T`\vb{«F»}`, T`\va{«F»}`, T`\vu{«n»}`, T`\abs{«x»}`, T`\norm{\vb{«v»}}`, T`\dv{«x»}{«t»}`, T`\dv[2]{«x»}{«t»}`, T`\pdv{«f»}{«x»}`, T`\pdv[2]{«f»}{«x»}`, T`\pdv{«f»}{«x»}{«y»}`, T`\dot{«x»}`, T`\ddot{«x»}`, T`\nabla «V»`, T`\nabla \cdot \vb{«E»}`, T`\nabla \times \vb{«B»}`, T`\nabla^2 «V»`, T`\int «F» \, \dd «x»`, T`\oint \vb{«B»} \cdot \dd \vb{«l»}`]],
    ['Quantum', [T`\ket{«\psi»}`, T`\bra{«\phi»}`, T`\braket{«\phi | \psi»}`, T`\ev{«A»}`, T`\mel{«\phi»}{«A»}{«\psi»}`, T`\comm{«x»}{«p»}`, T`\hat{«H»}`, T`\hbar`, T`\hat{H}\psi = E\psi`, T`i\hbar\pdv{\Psi}{t} = \hat{H}\Psi`, T`-\frac{\hbar^2}{2m}\dv[2]{\psi}{x} + V\psi = E\psi`, T`\abs{\psi}^2`]],
    ['Constants', [T`g = \pu{9.8 m s-2}`, T`c = \pu{3.00E8 m s-1}`, T`G = \pu{6.67E-11 N m2 kg-2}`, T`h = \pu{6.63E-34 J s}`, T`e = \pu{1.60E-19 C}`, T`m_e = \pu{9.11E-31 kg}`, T`m_p = \pu{1.67E-27 kg}`, T`k = \pu{1.38E-23 J K-1}`, T`N_A = \pu{6.02E23 mol-1}`, T`R = \pu{8.31 J K-1 mol-1}`, T`\varepsilon_0 = \pu{8.85E-12 F m-1}`, T`\mu_0 = \pu{1.26E-6 H m-1}`, T`\sigma = \pu{5.67E-8 W m-2 K-4}`, T`\pu{1 eV} = \pu{1.60E-19 J}`]]
  ];
  const PALETTES = { maths:GROUPS, physics:PHYSICS, chemistry:CHEMISTRY };
  const PLACEHOLDERS = { maths:'Pick from above or type, for example \\frac{1}{2}', physics:'Pick from above or type, for example \\pu{9.8 m s-2} or \\dv{x}{t}', chemistry:'Pick from above or type, for example \\ce{H2O} or \\chemfig{H-O-H}' };
  let ui = null, state = null;
  const plain = snippet => snippet.replace(/[«»]/g, '');

  function build() {
    const el = tag => document.createElement(tag), dialog = el('dialog'); dialog.className = 'math-dialog'; dialog.setAttribute('aria-labelledby', 'mathDialogTitle');
    dialog.innerHTML = `<header><h2 id="mathDialogTitle">Formula editor</h2><button type="button" class="math-close" aria-label="Close"></button></header>
      <div class="math-panel"><div class="math-kinds" role="group" aria-label="Kind of formula" hidden></div><div class="math-tabs" role="tablist" aria-label="Symbol groups"></div><div class="math-tiles" role="tabpanel"></div>
      <div class="math-work"><div class="math-part" hidden><label for="mathPart">Click a part of the formula, then type</label><input id="mathPart" type="text" autocomplete="off" autocapitalize="off" spellcheck="false"><div class="math-hop"><button type="button" data-hop="-1">Previous part</button><button type="button" data-hop="1">Next part (Tab)</button></div></div><button type="button" class="math-code" aria-expanded="false" hidden>Show code</button>
      <div class="math-source"><label for="mathSource">LaTeX</label><textarea id="mathSource" rows="4" spellcheck="false" placeholder="Pick from above or type, for example \\frac{1}{2}"></textarea></div>
      <span class="math-label">Preview</span><div class="math-preview" aria-live="polite"></div><output class="math-problem"></output></div></div>
      <footer><label class="math-check"><input type="checkbox"> On its own line, centred</label><span></span><button type="button" class="math-draw">Draw structure…</button><button type="button" class="math-cancel">Cancel</button><button type="button" class="primary math-apply"></button></footer>`;
    const pick = selector => dialog.querySelector(selector); ui = { dialog, panel:pick('.math-panel'), kinds:pick('.math-kinds'), foot:pick('footer'), partBox:pick('.math-part'), part:pick('.math-part input'), codeToggle:pick('.math-code'), sourceBox:pick('.math-source'), tabs:pick('.math-tabs'), tiles:pick('.math-tiles'), source:pick('textarea'), preview:pick('.math-preview'), problem:pick('.math-problem'), display:pick('.math-check input'), apply:pick('.math-apply'), draw:pick('.math-draw') }; ui.draw.prepend(root.Icons.create('molecule', 15)); ui.draw.addEventListener('click', drawStructure);
    pick('.math-close').append(root.Icons.create('close')); document.body.append(dialog);
    const buildTabs = groups => ui.tabs.replaceChildren(...groups.map(([name], index) => { const tab = el('button'); tab.type = 'button'; tab.role = 'tab'; tab.textContent = name; tab.addEventListener('click', () => showGroup(index)); return tab; })); ui.buildTabs = buildTabs;
    ui.tabs.addEventListener('keydown', event => { const step = { ArrowRight:1, ArrowLeft:-1 }[event.key]; if (!step) return; event.preventDefault(); const tabs = [...ui.tabs.children], to = (tabs.indexOf(document.activeElement) + step + tabs.length) % tabs.length; showGroup(to); tabs[to].focus(); });
    ui.kinds.append(...[['maths', 'Maths'], ['physics', 'Physics'], ['chemistry', 'Chemistry']].map(([kind, name]) => { const button = el('button'); button.type = 'button'; button.dataset.kind = kind; button.textContent = name; button.addEventListener('click', () => { setKind(kind); ui.source.focus({ preventScroll:true }); }); return button; }));
    ui.source.addEventListener('input', () => { if (state.live) { state.parts = null; state.part = -1; } refresh(); });
    ui.part.addEventListener('input', partTyped); ui.part.addEventListener('keydown', partKey); pick('.math-hop').addEventListener('click', event => { const step = Number(event.target.dataset.hop); if (step) hop(step, true); });
    ui.codeToggle.addEventListener('click', () => showCode(ui.sourceBox.hidden)); ui.display.addEventListener('change', refresh);
    ui.source.addEventListener('keydown', event => {
      if (state.live && undoKey(event)) return;
      if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); if (state.live) state.onDone(); else apply(); }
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
    if (state.live && ui.sourceBox.hidden) { insertPart(snippet); return; }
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
    if (!tex) { ui.preview.textContent = state.kind === 'chemistry' ? 'Your equation or structure appears here' : 'Your formula appears here'; if (state.live) tell(''); return; }
    try { if (root.Chemfig.isStructure(tex)) root.Chemfig.render(tex); else root.katex.renderToString(tex, { displayMode:ui.display.checked, strict:'ignore', trust:false }); } catch (error) { ui.problem.textContent = String(error.message).replace(/^KaTeX parse error: /, ''); }
    root.MathText.draw(ui.preview, tex, ui.display.checked); if (state.live) tell(tex);
  }
  /* While mounted, every change goes straight to the document. onChange returns a problem when it cannot be written there. */
  function tell(tex) { if (tex === state.told) return; state.told = tex; state.steps.record(tex, { group:'typing' }); const problem = state.onChange(tex); if (problem) ui.problem.textContent = problem; }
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
  /* ---------- Filling in a formula without its code ---------- */
  /* The parts of the formula, and an empty one after it for adding more. */
  function findParts() {
    const tex = ui.source.value, list = tex.trim() ? root.MathParts.parts(tex) : []; if (!list) return null; const last = list.at(-1), end = tex.trimEnd().length;
    // Text that ends the formula can simply be continued. After a fraction there is nothing to click, so a place to go on is added.
    if (!last || last.end !== end || last.kind !== 'maths') list.push({ start:end, end, kind:root.MathText.isChemistry(tex) || (!tex.trim() && state.kind === 'chemistry') ? 'reaction' : 'maths', extra:true }); return list;
  }
  /* The command a part is inside, such as ce or pu. */
  const commandOf = part => part.kind === 'reaction' ? 'ce' : part.from === undefined ? '' : /^\\([A-Za-z]+)/.exec(ui.source.value.slice(part.from))?.[1] || '';
  function pickPart(index, { caret = 'all', focus = true } = {}) {
    state.parts = findParts(); const code = !state.parts; if (code && ui.sourceBox.hidden) showCode(true); ui.partBox.hidden = code; if (code) { state.part = -1; state.onPart(); return; }
    state.part = Math.max(0, Math.min(index, state.parts.length - 1)); const part = state.parts[state.part], plainKind = part.kind === 'reaction' ? 'chemistry' : part.kind; ui.part.value = root.MathParts.toPlain(ui.source.value.slice(part.start, part.end), plainKind);
    ui.part.placeholder = part.extra ? part.kind === 'reaction' ? 'Type here, for example 2H2 + O2 -> 2H2O' : ui.source.value.trim() ? 'Add more after it' : 'Type here, or press a button below' : 'Empty'; ui.part.previousElementSibling.textContent = { words:'These words', chemistry:commandOf(part) === 'pu' ? 'This value and its unit' : 'This formula or reaction', reaction:'Formula or reaction' }[part.kind] || (part.extra ? 'After the formula' : 'This part of the formula');
    if (!ui.source.value.trim()) ui.part.previousElementSibling.textContent = state.kind === 'chemistry' ? 'Your formula or reaction' : 'Your formula';
    if (focus) { ui.part.focus({ preventScroll:true }); if (caret === 'all') ui.part.select(); else ui.part.setSelectionRange(caret, caret); } state.onPart();
  }
  function writePart(text) {
    const part = state.parts[state.part], kind = part.kind === 'reaction' ? 'chemistry' : part.kind, before = ui.source.value.slice(0, part.start), after = ui.source.value.slice(part.end); let tex = root.MathParts.toTex(text, kind), lead = '';
    if (part.kind === 'reaction' && tex.trim()) { lead = '\\ce{'; tex = lead + tex + '}'; } else if (/\\[A-Za-z]+$/.test(before) && /^[A-Za-z]/.test(tex)) lead = ' '; if (lead === ' ') tex = lead + tex;
    ui.source.value = before + tex + after; const start = before.length + lead.length; Object.assign(part, { start, end:before.length + tex.length - (part.kind === 'reaction' && lead ? 1 : 0), kind:part.kind === 'reaction' && lead ? 'chemistry' : part.kind, extra:false }); const moved = ui.source.value.length - before.length - after.length; return { start, moved };
  }
  function partTyped() { const { selectionStart:caret } = ui.part; writePart(ui.part.value); const list = findParts(), at = state.parts[state.part].start; refresh(); if (!list) return; const index = list.findIndex(part => !part.extra && part.start === at); if (index >= 0 && ui.part.value.trim()) { state.parts = list; state.part = index; state.onPart(); } else if (!ui.part.value.trim()) pickPart(Math.max(0, list.findIndex(part => part.start >= at)), { caret }); }
  function hop(step, focus) { const list = findParts(); if (!list) return; pickPart((state.part + step + list.length) % list.length, { focus }); }
  function partKey(event) {
    if (undoKey(event)) return; if (event.key === 'Tab') { const next = state.part + (event.shiftKey ? -1 : 1), list = findParts(); if (list && next >= 0 && next < list.length) { event.preventDefault(); pickPart(next); } } else if (event.key === 'Enter') { event.preventDefault(); state.onDone(); }
  }
  /* A tile goes in at the cursor. Its first gap, such as the top of a fraction, is chosen ready to type. */
  function insertPart(snippet) {
    if (state.part < 0) pickPart(0); if (!state.parts) return; const into = snippet.into, part = state.parts[state.part], chemistry = part.kind === 'chemistry' || part.kind === 'reaction', inside = chemistry && into === commandOf(part), input = ui.part; let text = into ? (inside ? snippet.put : `\\${into}{${snippet.put.trim()}}`) : snippet;
    if (chemistry && !inside) { // a formula beside a reaction or a value, not inside it
      const at = part.to ?? part.end, tex = plain(text), gap = /«/.exec(text); ui.source.value = ui.source.value.slice(0, at) + (at ? ' ' : '') + tex + ui.source.value.slice(at); finishInsert(at, at + tex.length + 1, gap ? at + (at ? 1 : 0) + gap.index : at); return;
    }
    const a = input.selectionStart, b = input.selectionEnd, picked = input.value.slice(a, b); if (picked && /«/.test(text)) text = text.replace(/«[^»]*»/, () => root.MathParts.toTex(picked, part.kind === 'words' ? 'maths' : part.kind)); const hole = /«([^»]*)»/.exec(text);
    if (chemistry) { const value = plain(text); input.setRangeText(value, a, b, 'end'); const caret = input.selectionStart; if (hole) input.setSelectionRange(a + plain(text.slice(0, hole.index)).length, a + plain(text.slice(0, hole.index)).length + hole[1].length); const from = input.selectionStart, to = input.selectionEnd; partTyped(); pickPart(state.part); input.setSelectionRange(hole ? from : caret, hole ? to : caret); return; }
    const kind = part.kind, before = root.MathParts.toTex(input.value.slice(0, a), kind), after = root.MathParts.toTex(input.value.slice(b), kind); let value = plain(text), lead = 0; if (/\\[A-Za-z]+$/.test(before) && /^[A-Za-z]/.test(value)) { value = ' ' + value; lead = 1; } if (/\\[A-Za-z]+$/.test(value) && /^[A-Za-z]/.test(after)) value += ' ';
    const start = part.start + before.length; ui.source.value = ui.source.value.slice(0, part.start) + before + value + after + ui.source.value.slice(part.end); finishInsert(start, start + value.length, hole ? start + lead + hole.index : null);
  }
  /* gap is where the first thing to fill in begins, or null. Anything before it, such as the order of a derivative, is passed over. */
  function finishInsert(start, end, gap = null) {
    refresh(); const list = findParts(); if (!list) { pickPart(0); return; } if (gap !== null) { const index = list.findIndex(part => part.start >= start && part.start < end && part.end >= gap); if (index >= 0 && !list[index].extra) { pickPart(index); return; } }
    const index = list.findIndex(part => part.start <= end && part.end >= end); if (index < 0) { pickPart(list.length - 1); return; } const part = list[index]; pickPart(index, { caret:root.MathParts.toPlain(ui.source.value.slice(part.start, Math.max(part.start, end)), part.kind).length });
  }
  function showCode(on) { ui.sourceBox.hidden = !on; ui.codeToggle.textContent = on ? 'Hide code' : 'Show code'; ui.codeToggle.setAttribute('aria-expanded', String(on)); if (on && state.live) ui.source.focus({ preventScroll:true }); }
  function undoKey(event) { const key = event.key.toLowerCase(); if (!(event.ctrlKey || event.metaKey) || !['z', 'y'].includes(key)) return false; event.preventDefault(); event.stopPropagation(); travel(key === 'y' || event.shiftKey ? 1 : -1); return true; }
  /* Steps through the changes made to this formula. Returns false when there are none left. */
  function travel(by) { if (!state?.live) return false; const step = by < 0 ? state.steps.undo() : state.steps.redo(); if (!step) return false; state.told = step.text; ui.source.value = step.text; const problem = state.onChange(step.text); refresh(); if (problem) ui.problem.textContent = problem; pickPart(state.part < 0 ? 0 : state.part, { focus:ui.sourceBox.hidden }); return true; }
  /* The formula with each part marked, for drawing on the page. */
  const view = () => { if (!state?.live || !state.parts) return null; const tex = ui.source.value, list = state.parts.filter(part => !part.extra); return tex.trim() ? { tex:root.MathParts.marked(tex, list), part:state.part } : null; };

  function setKind(kind) {
    const groups = PALETTES[kind]; Object.assign(state, { kind, groups }); ui.buildTabs(groups); ui.source.placeholder = PLACEHOLDERS[kind]; ui.panel.classList.toggle('chemistry', kind === 'chemistry'); ui.draw.hidden = kind !== 'chemistry';
    for (const button of ui.kinds.querySelectorAll('[data-kind]')) button.setAttribute('aria-pressed', String(button.dataset.kind === kind)); showGroup(0);
  }
  const kindOf = tex => root.MathText.isChemistry(tex) ? 'chemistry' : root.Physics?.isPhysics(tex) ? 'physics' : 'maths';
  /* Puts the tools in a host element. onChange(tex) runs on every change; onDone when Ctrl+Enter is pressed. */
  function mount({ host, tex = '', kind = kindOf(tex), display = false, onChange, onPart, onDone }) {
    if (!ui) build(); state = { live:true, onChange, onPart, onDone, told:tex, steps:new root.TextHistory(tex), part:-1, parts:null }; ui.codeToggle.hidden = false; showCode(false); ui.source.value = tex; ui.display.checked = display; ui.kinds.hidden = false; ui.kinds.append(ui.draw); ui.panel.querySelector('.math-work').after(ui.panel.querySelector('.math-tabs'), ui.tiles); host.append(ui.panel); setKind(kind); refresh(); pickPart(0);
  }
  function unmount() { if (!state?.live) return; state = null; ui.kinds.hidden = ui.partBox.hidden = ui.codeToggle.hidden = true; ui.sourceBox.hidden = false; ui.panel.querySelector('.math-work').before(ui.panel.querySelector('.math-tabs'), ui.tiles); ui.dialog.querySelector('header').after(ui.panel); ui.foot.querySelector('span').after(ui.draw); }
  /* onApply receives { tex, display }. With inline set, the formula has to stay within a line, as in a table cell. */
  function open({ tex = '', display = false, inline = false, isNew = true, kind = kindOf(tex), onApply }) {
    if (!ui) build(); unmount(); state = { onApply }; ui.dialog.querySelector('h2').textContent = { physics:'Physics editor', chemistry:'Chemistry editor' }[kind] || 'Formula editor'; ui.dialog.classList.toggle('chemistry', kind !== 'maths'); ui.source.value = tex; ui.display.checked = display && !inline; ui.display.parentElement.hidden = inline; ui.apply.textContent = isNew ? 'Insert' : 'Update';
    ui.dialog.showModal(); setKind(kind); refresh(); ui.source.focus(); ui.source.setSelectionRange(tex.length, tex.length);
  }
  root.MathEditor = Object.freeze({ open, mount, unmount, view, travel, choose:index => pickPart(index), get isOpen() { return !!state && !state.live; }, ...Object.fromEntries([['groups', GROUPS], ['physics', PHYSICS], ['chemistry', CHEMISTRY]].map(([key, groups]) => [key, groups.map(([name, snippets]) => [name, snippets.map(snippet => plain(snippet.show || snippet))])])) });
})(globalThis);
