/**
 * FOUNDER-LOGIN
 *
 * Der ganze Founder-Bereich liegt verschlüsselt in data/tresor.js (AES-256-GCM,
 * Schlüssel per PBKDF2 aus dem Passwort). Hier steht weder das Passwort noch ein
 * Hash davon: Es stimmt genau dann, wenn sich der Tresor öffnen lässt.
 *
 * WICHTIG: Dieses Repository ist öffentlich. Niemals Passwörter, Tokens oder
 * unverschlüsselte interne Inhalte hier ablegen.
 */
(function () {
  const KEY_STORAGE = 'methalox_founder_vault_key_v1';
  const OLD_LOGIN = 'founder_roadmap_auth_v1';
  const $ = id => document.getElementById(id);
  let app = null;

  const fromB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const toB64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));

  // Reste des alten Logins entfernen
  try {
    localStorage.removeItem(OLD_LOGIN);
    document.cookie = OLD_LOGIN + '=; max-age=0; path=/; SameSite=Lax';
  } catch (e) {}

  function forget() {
    try {
      localStorage.removeItem(KEY_STORAGE);
      sessionStorage.removeItem(KEY_STORAGE);
    } catch (e) {}
  }

  /** Entschlüsselt den Tresor. Mit falschem Schlüssel schlägt decrypt fehl. */
  async function decryptVault(rawKey) {
    const v = window.FOUNDER_VAULT;
    const key = await crypto.subtle.importKey('raw', rawKey, 'AES-GCM', false, ['decrypt']);
    const text = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(v.iv) }, key, fromB64(v.data));
    return JSON.parse(new TextDecoder().decode(text));
  }

  function startApp(content) {
    const script = document.createElement('script');
    script.textContent = content.app;
    document.head.appendChild(script);
    script.remove();
    app = window.FOUNDER_START(content, () => {
      forget();
      location.reload();
    });
    delete window.FOUNDER_START;
  }

  function render() {
    ['roadmap-nav-lock-icon', 'roadmap-mobile-lock-icon'].forEach(id => {
      if ($(id)) $(id).textContent = app ? '🔓' : '🔒';
    });
    $('roadmap-login-gate').classList.toggle('hidden', !!app);
    $('roadmap-protected-mount').classList.toggle('hidden', !app);
    if (app) app.render();
  }

  async function login() {
    const input = $('founder-password-input');
    const error = $('founder-login-error');
    const button = $('founder-unlock-submit');
    const v = window.FOUNDER_VAULT;
    let text = '';
    button.disabled = true;
    button.textContent = 'Wird geöffnet';
    try {
      const clean = input.value.toLowerCase().replace(/[\s-]/g, '');
      const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(clean), 'PBKDF2', false, ['deriveBits']);
      const raw = await crypto.subtle.deriveBits(
        { name: 'PBKDF2', hash: 'SHA-256', salt: fromB64(v.salt), iterations: v.iterations },
        base,
        256
      );
      const content = await decryptVault(raw).catch(() => null);
      if (content) {
        startApp(content);
        input.value = '';
        try {
          ($('founder-remember').checked ? localStorage : sessionStorage).setItem(KEY_STORAGE, toB64(raw));
        } catch (e) {}
      } else {
        text = 'Das Passwort stimmt nicht.';
      }
    } catch (e) {
      text = 'Dieser Browser kann den Bereich nicht öffnen. Bitte lade die Seite neu oder nimm einen anderen Browser.';
    }
    button.disabled = false;
    button.textContent = 'Entsperren';
    error.textContent = text;
    error.classList.toggle('hidden', !text);
    render();
    if (app) window.scrollTo({ top: 0, behavior: 'instant' });
  }

  async function init() {
    let stored = null;
    try {
      stored = sessionStorage.getItem(KEY_STORAGE) || localStorage.getItem(KEY_STORAGE);
    } catch (e) {}
    if (stored) {
      try {
        startApp(await decryptVault(fromB64(stored)));
      } catch (e) {
        forget();
      }
    }
    render();
  }

  window.FOUNDER_ROADMAP_APP = { renderProtectedRoadmap: render, handleLoginSubmit: login };
  window.addEventListener('DOMContentLoaded', init);
})();
