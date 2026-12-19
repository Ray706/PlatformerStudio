// PR32.13: accessible replacements for window.alert, confirm, and prompt.
// The native <dialog> element opened with showModal() supplies the focus trap,
// inerts the page behind it, and cancels on Escape. This module adds the Promise
// API (so callers await the answer instead of blocking), restores focus to the
// element that opened the dialog, and styles it to match the editor.

// Injected once, on the first dialog, so the page does not need dialog CSS
// in its stylesheet. Every rule is scoped to .ps-dialog.
let stylesInjected = false;
let dialogId = 0;

function ensureStyles() {
  if (stylesInjected) return;
  stylesInjected = true;
  const style = document.createElement('style');
  style.textContent = `
    dialog.ps-dialog { background: #1d1f24; color: #eee; border: 1px solid #444; border-radius: 8px;
      padding: 16px; max-width: min(460px, 90vw); font: 14px system-ui, sans-serif; }
    dialog.ps-dialog::backdrop { background: rgba(0, 0, 0, 0.5); }
    .ps-dialog p { white-space: pre-wrap; margin: 0 0 12px; line-height: 1.4; }
    .ps-dialog input { width: 100%; box-sizing: border-box; margin-bottom: 12px; padding: 6px 8px;
      background: #111; color: #eee; border: 1px solid #555; border-radius: 4px; }
    .ps-dialog-actions { display: flex; gap: 8px; justify-content: flex-end; flex-direction: row-reverse; }
    .ps-dialog button { padding: 6px 12px; border-radius: 4px; border: 1px solid #555;
      background: #2a2d34; color: #eee; cursor: pointer; }
    .ps-dialog button.primary { background: #3b6fd8; border-color: #3b6fd8; }
    .ps-dialog button.danger { background: #b33a3a; border-color: #b33a3a; }
    .ps-dialog ul.ps-dialog-list { margin: 0 0 12px; padding-left: 20px; max-height: 50vh; overflow: auto; line-height: 1.4; }
  `;
  document.head.append(style);
}

/**
 * Open a dialog and resolve when the user closes it. Resolves with the field text
 * (or null when cancelled) for a prompt, and true or false for confirm and alert.
 * Each form button sets dialog.returnValue to "ok" or "cancel". Escape closes the
 * dialog with an empty returnValue, which counts as cancel when there is a cancel
 * button (confirm, prompt) and as OK when there is none (alert).
 * @param {{ message: string, input?: { value?: string } | null, okLabel?: string, cancelLabel?: string | null, danger?: boolean }} options
 */
function openDialog({ message, input = null, okLabel = 'OK', cancelLabel = null, danger = false }) {
  ensureStyles();
  const opener = document.activeElement;
  return new Promise(resolve => {
    const dialog = document.createElement('dialog');
    dialog.className = 'ps-dialog';
    const form = document.createElement('form');
    form.method = 'dialog';

    const text = document.createElement('p');
    text.id = `ps-dialog-message-${++dialogId}`;
    text.textContent = message;
    dialog.setAttribute('aria-labelledby', text.id);
    form.append(text);

    /** @type {HTMLInputElement | null} */
    let field = null;
    if (input) {
      field = document.createElement('input');
      field.type = 'text';
      field.value = input.value ?? '';
      field.setAttribute('aria-label', message);
      form.append(field);
    }

    // OK is first in the DOM so Enter in the text field submits it (the form's
    // default button); CSS row-reverse keeps the visual order Cancel, OK.
    const actions = document.createElement('div');
    actions.className = 'ps-dialog-actions';
    const ok = document.createElement('button');
    ok.type = 'submit';
    ok.value = 'ok';
    ok.className = danger ? 'danger' : 'primary';
    ok.textContent = okLabel;
    actions.append(ok);
    if (cancelLabel !== null) {
      const cancel = document.createElement('button');
      cancel.type = 'submit';
      cancel.value = 'cancel';
      cancel.textContent = cancelLabel;
      actions.append(cancel);
    }
    form.append(actions);
    dialog.append(form);
    document.body.append(dialog);

    // "close" fires once per dialog, whether a button, Enter, or Escape closed it.
    // The element is removed here so no dialog nodes are left in the DOM.
    dialog.addEventListener('close', () => {
      const accepted = dialog.returnValue === 'ok' || (cancelLabel === null && dialog.returnValue !== 'cancel');
      const value = field ? (accepted ? field.value : null) : accepted;
      dialog.remove();
      if (opener && typeof (/** @type {HTMLElement} */ (opener)).focus === 'function' && opener.isConnected) /** @type {HTMLElement} */ (opener).focus();
      resolve(value);
    });
    // showModal() makes the rest of the page inert and traps focus. Focus goes to the
    // text field when there is one, otherwise to OK.
    dialog.showModal();
    (field || ok).focus();
  });
}

// PR33.7 busy guard. Keys whose handler is currently awaiting a dialog answer.
const busyKeys = new Set();

/**
 * Run `fn` for `key` unless the same key is already running. A second call
 * made while the first is still waiting on a confirm or prompt returns undefined
 * at once, so a double click or a repeated Enter cannot queue a second delete.
 * The key is released when `fn` settles, even if it throws.
 */
export async function runExclusive(/** @type {any} */ key, /** @type {any} */ fn) {
  if (busyKeys.has(key)) return undefined;
  busyKeys.add(key);
  try {
    return await fn();
  } finally {
    busyKeys.delete(key);
  }
}

/**
 * Lists problems and stays open until the user closes it (Close or Escape). "Copy list"
 * puts the plain text on the clipboard and keeps the dialog open.
 * @param {{ title: string, lines: string[] }} options
 */
export function openReportDialog({ title, lines }) {
  ensureStyles();
  const opener = document.activeElement;
  return /** @type {Promise<void>} */ (new Promise(resolve => {
    const dialog = document.createElement('dialog');
    dialog.className = 'ps-dialog';
    const heading = document.createElement('p');
    heading.id = `ps-dialog-message-${++dialogId}`;
    heading.textContent = title;
    dialog.setAttribute('aria-labelledby', heading.id);
    const list = document.createElement('ul');
    list.className = 'ps-dialog-list';
    for (const line of lines) {
      const item = document.createElement('li');
      item.textContent = line;
      list.append(item);
    }
    const actions = document.createElement('div');
    actions.className = 'ps-dialog-actions';
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'primary';
    close.textContent = 'Close';
    close.addEventListener('click', () => dialog.close());
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.textContent = 'Copy list';
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText([title, ...lines].join('\n'));
        copy.textContent = 'Copied';
      } catch {
        copy.textContent = 'Copy failed';
      }
    });
    actions.append(close, copy);
    dialog.append(heading, list, actions);
    document.body.append(dialog);
    dialog.addEventListener('close', () => {
      dialog.remove();
      if (opener && typeof (/** @type {HTMLElement} */ (opener)).focus === 'function' && opener.isConnected) /** @type {HTMLElement} */ (opener).focus();
      resolve();
    });
    dialog.showModal();
    close.focus();
  }));
}

/** Replacement for window.alert. Resolves when the user dismisses it. */
export async function showAlert(/** @type {any} */ message) {
  await openDialog({ message, okLabel: 'OK' });
}

/** Replacement for window.confirm. Resolves true for OK, false otherwise. */
export function askConfirm(/** @type {any} */ message, { okLabel = 'OK', cancelLabel = 'Cancel', danger = false } = {}) {
  return openDialog({ message, okLabel, cancelLabel, danger }).then(Boolean);
}

/** Replacement for window.prompt. Resolves with the text, or null when cancelled. */
export function askText(/** @type {any} */ message, defaultValue = '', { okLabel = 'OK', cancelLabel = 'Cancel' } = {}) {
  return openDialog({ message, input: { value: defaultValue }, okLabel, cancelLabel });
}
