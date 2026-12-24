/* Lets a formula be filled in without knowing LaTeX. It finds the parts a person would want to change, such as the top and
   bottom of a fraction, and turns each into plain text and back: \pi is shown as π and x^{10} as x^10.
   A part is { start, end, kind }, a stretch of the source. "kind" is maths, words or chemistry; the last two also have
   { from, to }, which takes in the command around them. */
(function (root) {
  'use strict';
  const LARGE = /^\\(sum|prod|int|iint|iiint|oint|lim|max|min|bigcup|bigcap|log|limsup|liminf|coprod)$/;
  const WORDS = /^\\(text|textbf|textit|textrm|mathrm|operatorname)$/, CHEMISTRY = /^\\(ce|pu)$/, SIZED = /^\\(left|right|middle|big|Big|bigg|Bigg|bigl|bigr|Bigl|Bigr)$/;
  const SIGNS = { alpha:'α', beta:'β', gamma:'γ', delta:'δ', epsilon:'ϵ', varepsilon:'ε', theta:'θ', lambda:'λ', mu:'μ', pi:'π', rho:'ρ', sigma:'σ', tau:'τ', phi:'ϕ', omega:'ω', eta:'η', kappa:'κ', nu:'ν', xi:'ξ', psi:'ψ', chi:'χ', zeta:'ζ', Delta:'Δ', Sigma:'Σ', Omega:'Ω', Phi:'Φ', Gamma:'Γ', Theta:'Θ', Lambda:'Λ', Pi:'Π', Psi:'Ψ',
    times:'×', div:'÷', pm:'±', mp:'∓', cdot:'·', le:'≤', leq:'≤', ge:'≥', geq:'≥', neq:'≠', ne:'≠', approx:'≈', equiv:'≡', propto:'∝', infty:'∞', to:'→', rightarrow:'→', Rightarrow:'⇒', Leftrightarrow:'⇔', angle:'∠', triangle:'△', perp:'⊥', parallel:'∥', cong:'≅', sim:'∼', in:'∈', notin:'∉', subset:'⊂', subseteq:'⊆', cup:'∪', cap:'∩', emptyset:'∅', forall:'∀', exists:'∃', therefore:'∴', because:'∵', partial:'∂', nabla:'∇', ll:'≪', gg:'≫', ldots:'…', circ:'∘', hbar:'ℏ' };
  const NAMES = Object.fromEntries(Object.entries(SIGNS).reverse().map(([name, sign]) => [sign, name])); // the first name listed for a sign wins

  function closing(tex, at, open = '{', close = '}') { let depth = 0; for (let i = at; i < tex.length; i++) { if (tex[i] === '\\') i++; else if (tex[i] === open) depth++; else if (tex[i] === close && --depth === 0) return i; } return -1; }

  /* Throws when the source is not balanced. */
  function find(tex) {
    const out = [], add = (start, end, kind = 'maths') => { while (start < end && /\s/.test(tex[start])) start++; while (end > start && /\s/.test(tex[end - 1])) end--; out.push({ start, end, kind }); };
    function sequence(from, to) {
      let run = -1, last = ''; const flush = end => { if (run >= 0 && tex.slice(run, end).trim()) add(run, end); run = -1; }, keep = i => { if (run < 0) run = i; };
      const group = (at, kind, command) => { const end = closing(tex, at); if (end < 0 || end >= to) throw new Error('Unbalanced braces'); if (kind) { add(at + 1, end, kind); Object.assign(out.at(-1), { from:command, to:end + 1 }); } else if (!tex.slice(at + 1, end).trim()) add(at + 1, end); else sequence(at + 1, end); return end + 1; };
      let i = from;
      while (i < to) {
        const c = tex[i];
        if (/\s/.test(c)) { i++; continue; }
        if (c === '&') { flush(i); i++; last = ''; continue; }
        if (c === '{') { flush(i); i = group(i); last = 'group'; continue; }
        if (c === '^' || c === '_') {
          let at = i + 1; while (/\s/.test(tex[at] || '')) at++; const braced = tex[at] === '{', end = braced ? closing(tex, at) : at + (tex[at] === '\\' ? /^\\(?:[A-Za-z]+|.)/.exec(tex.slice(at))[0].length : 1) - 1; if (end < 0 || end >= to || tex[at] === undefined) throw new Error('Unfinished script');
          // x^2 reads well as it stands. The limits of a sum, and anything longer, are parts of their own.
          const inside = braced ? tex.slice(at + 1, end) : tex.slice(at, end + 1); if (last === 'plain' && /^(\w+|[+-]?\d+|\\[A-Za-z]+|\w*[+-])$/.test(inside)) { i = end + 1; continue; }
          flush(i); if (braced) i = group(at); else { add(at, end + 1); i = end + 1; } last = last === 'large' ? 'large' : 'group'; continue;
        }
        if (c === '\\') {
          const name = /^\\(?:[A-Za-z]+\*?|[\s\S])/.exec(tex.slice(i))[0], next = i + name.length;
          if (name === '\\\\') { flush(i); i = next; if (tex[i] === '[') i = closing(tex, i, '[', ']') + 1 || to; last = ''; continue; }
          if (name === '\\begin') {
            flush(i); const open = closing(tex, next), env = tex.slice(next + 1, open), stop = matchingEnd(tex, open + 1, env); if (open < 0 || stop < 0 || stop > to) throw new Error('Unfinished environment'); let body = open + 1; if (/^(array|alignedat)/.test(env) && tex[body] === '{') body = closing(tex, body) + 1;
            sequence(body, stop); i = stop + `\\end{${env}}`.length; last = 'group'; continue;
          }
          if (SIZED.test(name)) { flush(i); i = next; while (tex[i] === ' ') i++; i += tex[i] === '\\' ? /^\\(?:[A-Za-z]+|.)/.exec(tex.slice(i))[0].length : 1; last = 'group'; continue; }
          if (/^\\(chemfig|schemestart|chemname)$/.test(name)) throw new Error('A structure has no parts');
          if (LARGE.test(name)) { flush(i); i = next; last = 'large'; continue; }
          let at = next; while (tex[at] === ' ') at++;
          if (tex[at] === '{' || (tex[at] === '[' && /^\\(sqrt|dv|pdv)$/.test(name))) {
            flush(i); if (tex[at] === '[') { const end = closing(tex, at, '[', ']'); if (end < 0) throw new Error('Unbalanced brackets'); add(at + 1, end); at = end + 1; }
            const kind = WORDS.test(name) ? 'words' : CHEMISTRY.test(name) ? 'chemistry' : null; while (tex[at] === '{') { at = group(at, kind, i); if (/^\\(vec|bar|hat|mathbf|mathbb|mathrm|text|ce|pu|overline|sqrt)$/.test(name)) break; } i = at; last = 'group'; continue;
          }
          keep(i); i = next; last = SIGNS[name.slice(1)] || /^\\[A-Za-z]/.test(name) ? 'plain' : last; continue;
        }
        if (c === '}') throw new Error('Unbalanced braces'); keep(i); i++; last = 'plain';
      }
      flush(to);
    }
    sequence(0, tex.length); return out;
  }
  function matchingEnd(tex, from, env) { const mark = /\\(begin|end)\{([^}]*)\}/g; mark.lastIndex = from; let depth = 1; for (let found; (found = mark.exec(tex));) { if (found[2] !== env) continue; depth += found[1] === 'begin' ? 1 : -1; if (!depth) return found.index; } return -1; }
  const parts = tex => { try { return find(tex); } catch (_) { return null; } };

  /* The source with each part marked, so a click on the drawn formula can be traced to it. */
  function marked(tex, list) {
    let out = '', at = 0;
    for (const [index, part] of list.entries()) { const start = part.from ?? part.start, end = part.to ?? part.end, body = tex.slice(start, end); out += tex.slice(at, start); const mark = `\\htmlData{part=${index}}{${/^\s*$/.test(body) ? '\\square' : body}}`; out += /[\^_]\s*$/.test(out) ? `{${mark}}` : mark; at = end; } // a power without braces, as in \frac{a}{b}^2, needs them now
    return out + tex.slice(at);
  }
  /* What a person sees in the box for a part, and what they type turned back into LaTeX. */
  function toPlain(tex, kind = 'maths') {
    if (kind === 'chemistry') return tex; if (kind === 'words') return tex.replace(/\\([%$#&_{}])/g, '$1');
    return tex.replace(/\\([A-Za-z]+)(?![A-Za-z])\s?/g, (all, name) => SIGNS[name] || all).replace(/\\%/g, '%').replace(/([\^_])\{(\w|\d+)\}/g, '$1$2');
  }
  function toTex(text, kind = 'maths') {
    if (kind === 'chemistry') return text.replace(/→/g, '->').replace(/⇌/g, '<=>'); if (kind === 'words') return text.replace(/(?<!\\)[%$#&_{}]/g, '\\$&');
    let out = ''; for (const [i, char] of [...text].entries()) out += NAMES[char] ? '\\' + NAMES[char] + (/[A-Za-z]/.test([...text][i + 1] || '') ? ' ' : '') : char;
    return out.replace(/(?<!\\)%/g, '\\%').replace(/([\^_])(\d{2,})/g, '$1{$2}').replace(/([\^_])(\d+[+-])(?=\s|$)/g, '$1{$2}');
  }
  root.MathParts = Object.freeze({ parts, marked, toPlain, toTex });
})(globalThis);
