/* In-app replacements for prompt() and confirm(). They look the same in the browser and the desktop app. */
(function (root) {
  'use strict';
  function show({ title, message, input, buttons }) {
    return new Promise(resolve => {
      const dialog = document.createElement('dialog'); dialog.className = 'ask-dialog';
      const form = document.createElement('form'); form.method = 'dialog';
      const heading = document.createElement('h2'); heading.textContent = title; heading.id = 'ask-' + Math.random().toString(36).slice(2); dialog.setAttribute('aria-labelledby', heading.id); form.append(heading);
      if (message) { const text = document.createElement('p'); text.textContent = message; form.append(text); }
      let field = null;
      if (input !== undefined) { field = document.createElement('input'); field.type = 'text'; field.value = input; field.setAttribute('aria-label', title); form.append(field); }
      const row = document.createElement('div'); row.className = 'ask-buttons';
      for (const { label, value, style } of buttons) { const button = document.createElement('button'); button.type = 'button'; button.textContent = label; if (style) button.className = style; button.addEventListener('click', () => finish(value)); row.append(button); }
      form.append(row); dialog.append(form); document.body.append(dialog);
      const primary = row.querySelector('.primary, .danger') || row.lastChild;
      let done = false;
      function finish(value) { if (done) return; done = true; const result = value === 'ok' && field ? field.value : value; dialog.close(); dialog.remove(); resolve(result); }
      form.addEventListener('submit', event => { event.preventDefault(); primary.click(); });
      dialog.addEventListener('cancel', event => { event.preventDefault(); finish(null); });
      dialog.addEventListener('keydown', event => event.stopPropagation());
      dialog.showModal(); if (field) { field.focus(); field.select(); } else primary.focus();
    });
  }
  root.Ask = Object.freeze({
    /* Resolves to the text, or null when cancelled. */
    text:(title, input = '', action = 'OK') => show({ title, input, buttons:[{ label:'Cancel', value:null }, { label:action, value:'ok', style:'primary' }] }),
    /* Resolves to true or false. */
    confirm:(title, message, action = 'OK', danger = false) => show({ title, message, buttons:[{ label:'Cancel', value:null }, { label:action, value:true, style:danger ? 'danger' : 'primary' }] }).then(Boolean),
    /* Resolves to the chosen value, or null when cancelled. */
    choice:(title, message, buttons) => show({ title, message, buttons })
  });
})(globalThis);
