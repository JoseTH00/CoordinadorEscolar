const Notifications = (function () {
  'use strict';

  // Escapar HTML para evitar inyección en mensajes dinámicos
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g,
      c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  const ICONS = { success: '✓', error: '✕', warning: '⚠', info: 'ℹ' };
  const TYPE_CLASS = { success: 'success', error: 'error', warning: 'warning', info: 'info' };

  // --- Inyectar estilos (sin tocar styles.css) ---
  function injectStyles() {
    if (document.getElementById('notifications-styles')) return;
    const style = document.createElement('style');
    style.id = 'notifications-styles';
    style.textContent = `
      /* --- Toasts (popover en Top Layer para quedar sobre diálogos) --- */
      #notifications-toast-container {
        position: fixed;
        inset: 0;
        margin: auto;
        padding: 0;
        border: 0;
        background: transparent;
        color: inherit;
        overflow: visible;
        z-index: 20000;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 0.75rem;
        pointer-events: none;
        width: -moz-fit-content;
        width: fit-content;
        height: -moz-fit-content;
        height: fit-content;
        max-width: calc(100vw - 2rem);
        max-height: calc(100vh - 2rem);
        max-height: calc(100dvh - 2rem);
      }
      #notifications-toast-container:not(:popover-open) {
        display: none;
      }
      @media (max-width: 600px) {
        #notifications-toast-container {
          width: calc(100vw - 2rem);
          max-width: none;
        }
      }
      .notif-toast {
        pointer-events: auto;
        display: flex;
        align-items: flex-start;
        gap: 0.75rem;
        padding: 0.9rem 1rem;
        border-radius: 10px;
        border: 1px solid var(--line);
        background: var(--surface);
        color: var(--ink);
        box-shadow: var(--shadow);
        min-width: 300px;
        max-width: 440px;
        animation: notif-slide-in 0.25s ease-out forwards;
        font-size: 0.9rem;
        line-height: 1.4;
      }
      @media (max-width: 600px) {
        .notif-toast { min-width: auto; width: 100%; max-width: none; }
      }
      .notif-toast .notif-icon {
        flex-shrink: 0;
        width: 26px;
        height: 26px;
        display: grid;
        place-items: center;
        border-radius: 50%;
        font-size: 0.9rem;
        font-weight: 700;
      }
      .notif-toast .notif-body { flex: 1; min-width: 0; }
      .notif-toast .notif-title {
        margin: 0 0 0.25rem;
        font-weight: 700;
        font-size: 0.95rem;
        display: flex;
        align-items: center;
        gap: 0.45rem;
      }
      .notif-toast .notif-desc { margin: 0; color: var(--mute); font-size: 0.88rem; }
      .notif-toast .notif-close {
        flex-shrink: 0;
        background: transparent;
        border: 1px solid var(--line);
        color: var(--mute);
        border-radius: 6px;
        width: 28px;
        height: 28px;
        cursor: pointer;
        display: grid;
        place-items: center;
        line-height: 1;
        font-size: 0.9rem;
      }
      .notif-toast .notif-close:hover { color: var(--ink); border-color: var(--mute); }
      .notif-toast .notif-progress {
        position: absolute;
        left: 0; bottom: 0; height: 3px;
        border-radius: 0 0 10px 10px;
        transform-origin: left;
        transform: scaleX(1);
        transition: transform 0.1s linear;
      }
      .notif-toast.success .notif-progress { background: var(--success); }
      .notif-toast.error .notif-progress { background: var(--error); }
      .notif-toast.warning .notif-progress { background: var(--warning); }
      .notif-toast.info .notif-progress { background: var(--info); }
      .notif-toast.success .notif-icon { background: var(--success-bg); color: var(--success-text); }
      .notif-toast.error .notif-icon { background: var(--error-bg); color: var(--error-text); }
      .notif-toast.warning .notif-icon { background: var(--warning-bg); color: var(--warning-text); }
      .notif-toast.info .notif-icon { background: var(--info-bg); color: var(--info-text); }
      @keyframes notif-slide-in {
        from { opacity: 0; transform: translateX(120%); }
        to { opacity: 1; transform: translateX(0); }
      }
      @keyframes notif-slide-out {
        to { opacity: 0; transform: translateX(120%); }
      }
      .notif-toast.exiting { animation: notif-slide-out 0.2s ease-in forwards; pointer-events: none; }

      /* --- Diálogos modales (Top Layer via <dialog showModal>) --- */
      .notif-dialog {
        position: fixed;
        inset: 0;
        margin: auto;
        border: 1px solid var(--line);
        border-radius: 12px;
        padding: 0;
        background: var(--surface);
        box-shadow: var(--shadow);
        width: min(460px, 92vw);
        max-height: 85vh;
        overflow: hidden;
      }
      .notif-dialog::backdrop {
        background: var(--backdrop);
      }
      .notif-dialog-panel {
        padding: 1.5rem;
        display: flex;
        flex-direction: column;
        gap: 1rem;
        height: 100%;
        overflow-y: auto;
      }
      .notif-dialog-panel h3 {
        margin: 0;
        font-size: 1.1rem;
        color: var(--ink);
      }
      .notif-dialog-panel p {
        margin: 0;
        color: var(--ink);
        line-height: 1.5;
        font-size: 0.95rem;
      }
      .notif-dialog-actions {
        display: flex;
        gap: 0.6rem;
        justify-content: flex-end;
        flex-wrap: wrap;
        margin-top: 0.5rem;
      }
      .notif-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 0.4rem;
        padding: 0.5rem 1rem;
        border-radius: 8px;
        border: 1px solid var(--line);
        background: var(--white);
        color: var(--ink);
        font: inherit;
        font-weight: 600;
        font-size: 0.9rem;
        cursor: pointer;
        min-width: 90px;
      }
      .notif-btn:hover { background: var(--surface-subtle); border-color: var(--primary); }
      .notif-btn:focus-visible { outline: 3px solid var(--focus); outline-offset: 1px; }
      .notif-btn.ok { background: var(--primary); border-color: var(--primary); color: var(--institution-white); }
      .notif-btn.ok:hover { background: var(--primary-hover); border-color: var(--primary-hover); }
      .notif-btn.danger { background: var(--error); border-color: var(--error); color: var(--institution-white); }
      .notif-btn.danger:hover { background: #9E1B10; border-color: #9E1B10; }
      html[data-theme="oscuro"] .notif-btn {
        background: var(--surface-subtle);
        color: var(--ink);
        border-color: var(--line);
      }
      html[data-theme="oscuro"] .notif-btn:hover { background: var(--line); }
      html[data-contrast="alto"] .notif-btn { border-width: 2px; }
    `;
    document.head.appendChild(style);
  }

  // --- Toast ---
  let toastContainer;
  function getToastContainer() {
    if (!toastContainer) {
      injectStyles();
      toastContainer = document.createElement('div');
      toastContainer.id = 'notifications-toast-container';
      toastContainer.setAttribute('popover', 'manual');
      toastContainer.setAttribute('aria-live', 'polite');
      toastContainer.setAttribute('aria-atomic', 'true');
      document.body.appendChild(toastContainer);
      // Subir los toasts cuando se abre un diálogo externo (editor, importador)
      document.addEventListener('toggle', e => {
        if (e.target instanceof HTMLDialogElement && e.target.open &&
            !e.target.classList.contains('notif-dialog')) raiseToasts();
      }, true);
    }
    return toastContainer;
  }

  function raiseToasts() {
    if (!toastContainer || !toastContainer.isConnected || !toastContainer.childElementCount) return;
    if (typeof toastContainer.showPopover !== 'function') return;
    if (toastContainer.matches(':popover-open')) toastContainer.hidePopover();
    toastContainer.showPopover();
  }

  function toast(type, title, description, opts = {}) {
    const container = getToastContainer();
    const el = document.createElement('div');
    el.className = `notif-toast ${TYPE_CLASS[type]}`;
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', type === 'error' ? 'assertive' : 'polite');

    const progress = document.createElement('div');
    progress.className = 'notif-progress';

    el.innerHTML = `
      <div class="notif-icon" aria-hidden="true">${ICONS[type]}</div>
      <div class="notif-body">
        <h4 class="notif-title">${esc(title)}</h4>
        ${description ? `<p class="notif-desc">${esc(description)}</p>` : ''}
      </div>
      <button class="notif-close" aria-label="Cerrar notificación">✕</button>
    `;
    el.appendChild(progress);
    container.appendChild(el);
    if (!container.matches(':popover-open') || document.querySelector('dialog[open]')) raiseToasts();

    let timer = null;
    const duration = opts.duration || (type === 'error' ? 8000 : 5000);

    function close() {
      if (!el.isConnected) return;
      el.classList.add('exiting');
      clearTimeout(timer);
      setTimeout(() => {
        if (el.isConnected) el.remove();
        if (toastContainer && !toastContainer.childElementCount &&
            toastContainer.matches(':popover-open')) {
          toastContainer.hidePopover();
        }
      }, 200);
    }

    el.querySelector('.notif-close').addEventListener('click', close);

    if (!opts.persistent) {
      timer = setTimeout(close, duration);
    }

    el.addEventListener('mouseenter', () => clearTimeout(timer));
    el.addEventListener('mouseleave', () => {
      if (!opts.persistent && !el.classList.contains('exiting')) {
        timer = setTimeout(close, duration);
      }
    });

    return el;
  }

  // --- Diálogos modales (Top Layer via <dialog showModal>) ---
  function createDialog(htmlContent, actionsHtml) {
    injectStyles();

    // Cerrar cualquier diálogo previo del mismo tipo
    const prev = document.querySelector('.notif-dialog');
    if (prev) prev.close();

    const dialog = document.createElement('dialog');
    dialog.className = 'notif-dialog';
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');

    dialog.innerHTML = `
      <div class="notif-dialog-panel">
        ${htmlContent}
        <div class="notif-dialog-actions">${actionsHtml}</div>
      </div>
    `;

    document.body.appendChild(dialog);

    const panel = dialog.querySelector('.notif-dialog-panel');
    const titleEl = dialog.querySelector('h3');
    if (titleEl) titleEl.id = 'notif-dialog-title';

    const lastFocused = document.activeElement;
    let resolved = false;

    return new Promise((resolve) => {
      function resolveValue(value) {
        if (resolved) return;
        resolved = true;
        dialog.close();
        dialog.remove();
        // Restaurar foco al elemento que lo abrió (o al body si no hay)
        if (lastFocused && typeof lastFocused.focus === 'function') {
          try { lastFocused.focus(); } catch (_) {}
        }
        resolve(value);
      }

      // Clic en botones de acción
      dialog.querySelectorAll('.notif-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          resolveValue(btn.dataset.action);
        });
      });

      // Escape o clic en backdrop → cancelar
      dialog.addEventListener('cancel', (e) => {
        e.preventDefault(); // controlamos el cierre nosotros
        resolveValue(null);
      });

      // Abrir en Top Layer
      dialog.showModal();
      raiseToasts();

      // Enfocar primer elemento enfocable (input si lo hay, si no el primer botón)
      const focusable = dialog.querySelector('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
      if (focusable) focusable.focus();
    });
  }

  function confirm({title, text, okLabel = 'Aceptar', cancelLabel = 'Cancelar', destructive = false}) {
    const html = `<h3 id="notif-dialog-title">${esc(title)}</h3><p>${esc(text)}</p>`;
    const dangerClass = destructive ? ' danger' : '';
    const actions = `
      <button class="notif-btn cancel" data-action="cancel">${esc(cancelLabel)}</button>
      <button class="notif-btn ok${dangerClass}" data-action="ok">${esc(okLabel)}</button>
    `;
    return createDialog(html, actions).then((result) => result === 'ok');
  }

  function alert({title, text, okLabel = 'Aceptar'}) {
    const html = `<h3 id="notif-dialog-title">${esc(title)}</h3><p>${esc(text)}</p>`;
    const actions = `<button class="notif-btn ok" data-action="ok">${esc(okLabel)}</button>`;
    return createDialog(html, actions).then(() => undefined);
  }

  function prompt({title, label, value = '', okLabel = 'Aceptar', cancelLabel = 'Cancelar'}) {
    const html = `
      <h3 id="notif-dialog-title">${esc(title)}</h3>
      <p>${esc(label)}</p>
      <input type="text" id="notif-prompt-input" value="${esc(value)}"
        style="width:100%;padding:0.5rem;border:1px solid var(--line);border-radius:6px;margin-bottom:1rem;">
    `;
    const actions = `
      <button class="notif-btn cancel" data-action="cancel">${esc(cancelLabel)}</button>
      <button class="notif-btn ok" data-action="submit">${esc(okLabel)}</button>
    `;
    return createDialog(html, actions).then((result) => {
      if (result === null || result === 'cancel') return null;
      const input = document.getElementById('notif-prompt-input');
      return input ? input.value : null;
    });
  }

  return {
    success: (title, desc, opts) => toast('success', title, desc, opts),
    error: (title, desc, opts) => toast('error', title, desc, opts),
    warning: (title, desc, opts) => toast('warning', title, desc, opts),
    info: (title, desc, opts) => toast('info', title, desc, opts),
    confirm,
    alert,
    prompt
  };
})();
