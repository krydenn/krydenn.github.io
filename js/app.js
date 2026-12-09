/**
 * Reapify — app.js
 * ---------------------------------------------------------------------------
 * Boots straight into the music player: configure Drive, mount the Reapify UI,
 * load the index (bundled data/library.json first, crawl only when forced) and
 * play. No lock screen, no hub, no video module.
 */

import { drive, DRIVE_API_KEY } from './drive.js?v=20261201m';
import { reapify } from './reapify.js?v=20261201m';

const REAPIFY_ROOT_FOLDER_ID = '1rRAIhZZiqPc_f1TcbIQ-R11tDl0RRV2L';

/* ===========================================================================
 * Tiny DOM helpers
 * =========================================================================== */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const esc = (value) =>
  String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const state = {
  rootFolderId: null,
  booted: false,
  syncing: false,
};

let activeModalClose = null;

const TOAST_ICONS = {
  success: 'i-check',
  error: 'i-alert',
  info: 'i-info',
};

function toast(message, type = 'success', duration = 2600) {
  const stack = $('#toast-stack');
  if (!stack) return;

  const el = document.createElement('div');
  el.className = `toast${type === 'error' ? ' toast--error' : type === 'info' ? ' toast--info' : ''}`;
  el.innerHTML = `<svg class="icon"><use href="#${TOAST_ICONS[type] || 'i-check'}" /></svg><span>${esc(
    message
  )}</span>`;
  stack.appendChild(el);

  const remove = () => {
    el.classList.add('is-out');
    window.setTimeout(() => el.remove(), 320);
  };
  const timer = window.setTimeout(remove, duration);
  el.addEventListener('click', () => {
    window.clearTimeout(timer);
    remove();
  });

  while (stack.children.length > 4) stack.firstElementChild.remove();
}

/* ===========================================================================
 * Modals
 * =========================================================================== */

/**
 * @param {{ title: string, subtitle?: string, body?: string, footer?: string, size?: string,
 *           onMount?: (root: HTMLElement, close: () => void) => void }} options
 * @returns {() => void} close
 */
function openModal(options) {
  const root = $('#modal-root');
  const shell = $('#modal-shell');
  const content = $('#modal-content');
  if (!root || !shell || !content) return () => {};

  const close = () => {
    root.hidden = true;
    content.innerHTML = '';
    activeModalClose = null;
  };

  shell.className = `modal${options.size === 'lg' ? ' modal--lg' : ''}`;
  content.innerHTML = `
    <div class="modal-head">
      <div class="modal-head-text">
        <h2 class="modal-title" id="modal-title">${esc(options.title || '')}</h2>
        ${options.subtitle ? `<p class="modal-sub">${esc(options.subtitle)}</p>` : ''}
      </div>
      <button class="modal-close" type="button" data-close="1" aria-label="Close dialog">
        <svg class="icon"><use href="#i-x" /></svg>
      </button>
    </div>
    <div class="modal-body" id="modal-body">${options.body || ''}</div>
    ${options.footer ? `<div class="modal-foot">${options.footer}</div>` : ''}
  `;

  root.hidden = false;
  activeModalClose = close;

  $$('[data-close]', content).forEach((btn) => btn.addEventListener('click', close));
  if (typeof options.onMount === 'function') options.onMount(content, close);

  const autoFocus = content.querySelector('[data-autofocus]');
  if (autoFocus) window.setTimeout(() => autoFocus.focus(), 40);

  return close;
}

function closeModal() {
  if (activeModalClose) activeModalClose();
}

/**
 * Resolve when the modal root is hidden, however it was hidden
 * (button, scrim, Escape, or programmatic close).
 * @param {() => void} callback
 * @returns {() => void} unsubscribe
 */
function watchModalClose(callback) {
  const root = $('#modal-root');
  if (!root) return () => {};
  const observer = new MutationObserver(() => {
    if (root.hidden) {
      observer.disconnect();
      callback();
    }
  });
  observer.observe(root, { attributes: true, attributeFilter: ['hidden'] });
  return () => observer.disconnect();
}

/**
 * @param {{ title: string, message: string, confirmLabel?: string, danger?: boolean }} options
 * @returns {Promise<boolean>}
 */
function confirmDialog(options) {
  return new Promise((resolve) => {
    let settled = false;
    let unsubscribe = () => {};

    const finish = (value) => {
      if (settled) return;
      settled = true;
      unsubscribe();
      resolve(value);
      close();
    };

    const close = openModal({
      title: options.title,
      body: `<p class="about-text" style="padding-top:4px">${esc(options.message)}</p>`,
      footer: `<button class="btn btn--text" type="button" data-cancel>Cancel</button>
        <button class="btn ${options.danger ? 'btn--danger' : 'btn--filled'}" type="button" data-confirm>
          ${esc(options.confirmLabel || 'Confirm')}
        </button>`,
      onMount(root) {
        root.querySelector('[data-cancel]').addEventListener('click', () => finish(false));
        root.querySelector('[data-confirm]').addEventListener('click', () => finish(true));
      },
    });

    unsubscribe = watchModalClose(() => {
      if (settled) return;
      settled = true;
      resolve(false);
    });
  });
}

/**
 * @param {{ title: string, label: string, value?: string, placeholder?: string, confirmLabel?: string, hint?: string }} options
 * @returns {Promise<string|null>}
 */
function promptDialog(options) {
  return new Promise((resolve) => {
    let settled = false;
    let unsubscribe = () => {};

    const finish = (value) => {
      if (settled) return;
      settled = true;
      unsubscribe();
      resolve(value);
      close();
    };

    const close = openModal({
      title: options.title,
      body: `<form id="prompt-form" autocomplete="off">
        <div class="field">
          <label class="field-label" for="prompt-input">${esc(options.label || 'Value')}</label>
          <input class="input" id="prompt-input" type="text" maxlength="120" data-autofocus
            value="${esc(options.value || '')}" placeholder="${esc(options.placeholder || '')}" />
          ${options.hint ? `<span class="field-hint">${esc(options.hint)}</span>` : ''}
        </div>
      </form>`,
      footer: `<button class="btn btn--text" type="button" data-cancel>Cancel</button>
        <button class="btn btn--filled" type="submit" form="prompt-form">
          ${esc(options.confirmLabel || 'Save')}
        </button>`,
      onMount(root) {
        const form = root.querySelector('#prompt-form');
        const input = root.querySelector('#prompt-input');
        form.addEventListener('submit', (event) => {
          event.preventDefault();
          const value = input.value.trim();
          if (!value) {
            input.focus();
            return;
          }
          finish(value);
        });
        root.querySelector('[data-cancel]').addEventListener('click', () => finish(null));
        input.select();
      },
    });

    unsubscribe = watchModalClose(() => {
      if (settled) return;
      settled = true;
      resolve(null);
    });
  });
}

/* ===========================================================================
 * About
 * =========================================================================== */


/* ===========================================================================
 * Sync orchestration
 * =========================================================================== */

async function syncLibrary(options = {}) {
  if (state.syncing) {
    if (options.force) toast('A sync is already running…', 'info', 2000);
    return null;
  }
  state.syncing = true;
  const sources = reapify.getSources();
  const manual = Boolean(options.force);

  if (manual) toast('Scanning Drive for new files…', 'info', 2600);

  try {
    const result = await drive.loadIndex({
      force: Boolean(options.force),
      sources,
      onProgress(progress) {
        if (progress.phase === 'warn') toast(progress.message, 'info', 4200);
      },
    });

    await drive.loadMeta({ force: true });
    reapify.onLibraryUpdated();

    if (manual) {
      const stats = drive.stats;
      toast(
        `Library updated — ${stats.tracks} tracks · ${stats.albums} albums`,
        'success',
        3400
      );
    }

    return result;
  } catch (err) {
    console.error('[app] sync failed', err);
    if (drive.library) {
      toast('Drive unreachable — showing the cached library.', 'info', 4200);
      reapify.onLibraryUpdated();
      return null;
    }
    throw err;
  } finally {
    state.syncing = false;
  }
}

/* ===========================================================================
 * Router — Reapify only
 * =========================================================================== */

function routeSegments() {
  const raw = String(window.location.hash || '')
    .replace(/^#\/?/, '')
    .trim();
  if (!raw) return [];
  return raw.split('/').filter(Boolean).map((part) => decodeURIComponent(part));
}

function go() {
  window.location.hash = '#/reapify';
}

function applyRoute() {
  const parts = routeSegments();
  const rest = parts[0] === 'reapify' ? parts.slice(1) : [];
  if (parts[0] !== 'reapify') {
    history.replaceState(null, '', `${location.origin}${location.pathname}${location.search}#/reapify`);
  }
  $$('.view').forEach((view) => view.classList.toggle('is-active', view.id === 'view-reapify'));
  reapify.applyRoute(rest);
  document.title = 'Reapify';
}

/* ===========================================================================
 * Boot
 * =========================================================================== */

let modulesMounted = false;

function mountModules() {
  if (modulesMounted) return;
  modulesMounted = true;
  reapify.mount({
    toast,
    openModal,
    confirm: confirmDialog,
    prompt: promptDialog,
    syncLibrary,
    go,
  });
}

function bindGlobal() {
  const scrim = $('.modal-scrim');
  if (scrim) scrim.addEventListener('click', closeModal);

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && activeModalClose) closeModal();
  });

  window.addEventListener('hashchange', applyRoute);
}

async function boot() {
  state.rootFolderId = REAPIFY_ROOT_FOLDER_ID;

  const app = $('#app');
  if (app) app.hidden = false;

  drive.configure({ apiKey: DRIVE_API_KEY, rootFolderId: REAPIFY_ROOT_FOLDER_ID });

  mountModules();
  bindGlobal();

  if (!String(window.location.hash || '').startsWith('#/reapify')) {
    history.replaceState(null, '', `${location.origin}${location.pathname}${location.search}#/reapify`);
  }
  applyRoute();

  try {
    await syncLibrary({ force: false });
  } catch (err) {
    console.error('[app] boot failed', err);
    toast(err && err.message ? err.message : 'Could not reach Google Drive.', 'error', 8000);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
