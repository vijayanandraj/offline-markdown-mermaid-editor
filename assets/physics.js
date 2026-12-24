/* Shorthand for physics, named as in the LaTeX "physics" package: \dv{x}{t}, \pdv[2]{f}{x}, \vb{E}, \ev{A} and so on.
   \bra, \ket and \braket come with KaTeX. Needs KaTeX to be loaded first, and applies to every formula drawn after it. */
(function (root) {
  'use strict';
  const T = String.raw;
  const SHORTHAND = {
    dd:T`\mathrm{d}`, vb:T`\mathbf{#1}`, va:T`\vec{\mathbf{#1}}`, vu:T`\hat{\mathbf{#1}}`,
    grad:T`\nabla`, divergence:T`\nabla\cdot`, curl:T`\nabla\times`, laplacian:T`\nabla^2`,
    abs:T`\left\lvert #1 \right\rvert`, norm:T`\left\lVert #1 \right\rVert`, order:T`\mathcal{O}\left( #1 \right)`,
    ev:T`\left\langle #1 \right\rangle`, mel:T`\left\langle #1 \middle| #2 \middle| #3 \right\rangle`, comm:T`\left[ #1, #2 \right]`, acomm:T`\left\{ #1, #2 \right\}`
  };
  /* The source of an argument that has been read. KaTeX keeps its tokens last first; a command needs a space after it again. */
  const source = tokens => tokens.slice().reverse().map(({ text }) => /^\\[A-Za-z@]+$/.test(text) ? text + ' ' : text).join('');
  /* \dv{x}, \dv{f}{x} and \dv[n]{f}{x}. With "mixed", \pdv{f}{x}{y} as well. */
  const derivative = (d, mixed) => context => {
    const follows = text => { context.consumeSpaces(); return context.future().text === text; }; let order = '';
    if (follows('[')) { context.popToken(); order = source(context.consumeArg([']']).tokens); }
    const args = [source(context.consumeArg().tokens)]; while (args.length < (mixed && !order ? 3 : 2) && follows('{')) args.push(source(context.consumeArg().tokens));
    const power = order && `^{${order}}`, [f, x, y] = args.length > 1 ? args : ['', args[0]];
    return y === undefined ? `\\frac{${d}${power} ${f}}{${d} ${x}${power}}` : `\\frac{${d}^2 ${f}}{${d} ${x}\\,${d} ${y}}`;
  };
  if (root.katex) {
    for (const [name, meaning] of Object.entries(SHORTHAND)) root.katex.__defineMacro('\\' + name, meaning);
    root.katex.__defineMacro('\\dv', derivative(T`\mathrm{d}`, false)); root.katex.__defineMacro('\\pdv', derivative(T`\partial`, true));
  }
  const USED = new RegExp(`\\\\(${[...Object.keys(SHORTHAND), 'dv', 'pdv', 'bra', 'ket', 'braket', 'hbar'].join('|')})(?![A-Za-z])`);
  /* Whether a formula uses the shorthand, so that it opens with the physics buttons. */
  const isPhysics = tex => USED.test(tex);
  root.Physics = Object.freeze({ isPhysics });
})(globalThis);
