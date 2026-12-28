/**
 * D&D 3.5e Supabase Authentication & Multi-User Campaign Module
 * 
 * Handles Google OAuth, Local/Offline Mode, session persistence, page guards,
 * campaign invitation codes, cloud character sharing, and Realtime WebSocket syncing.
 */

const SUPABASE_CONFIG = {
  url: 'https://hruixcdcckaeizaicrtk.supabase.co',
  anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImhydWl4Y2RjY2thZWl6YWljcnRrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI5MTU0MDEsImV4cCI6MjEwODQ5MTQwMX0.ocOfQ2qwgZmojhwO6dwvMmwQpMPSnuDvafyhWW7AIbI'
};

let _supabaseClient = null;
const _memAuthStorage = new Map();
const _DISPOSABLE_CACHE_EXACT = new Set([
  'dnd_dice_history',
  'dnd35_latest_dm_event',
  'dnd35_last_cloud_sync_ts',
  'dnd35_assistant_state'
]);
const _DISPOSABLE_CACHE_PREFIXES = [
  'dnd35_assistant_mru_',
  'dnd35_srd_',
  'dnd35_compendium_'
];

function _evictDisposableCachesForAuth() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const keys = Object.keys(window.localStorage);
    for (const key of keys) {
      if (_DISPOSABLE_CACHE_EXACT.has(key) || _DISPOSABLE_CACHE_PREFIXES.some(p => key.startsWith(p))) {
        try {
          window.localStorage.removeItem(key);
        } catch (e) {
          console.warn('Failed to evict disposable cache key:', key, e);
        }
      }
    }
  } catch (e) {
    console.warn('Cache eviction check error:', e);
  }
}

const _resilientAuthStorage = {
  getItem(key) {
    try {
      const val = window.localStorage.getItem(key);
      if (val !== null && val !== undefined) return val;
    } catch (e) {
      console.warn('localStorage auth getItem error:', e);
    }
    try {
      const sVal = window.sessionStorage.getItem(key);
      if (sVal !== null && sVal !== undefined) return sVal;
    } catch (e) {
      console.warn('sessionStorage auth getItem error:', e);
    }
    return _memAuthStorage.has(key) ? _memAuthStorage.get(key) : null;
  },
  setItem(key, value) {
    const strVal = String(value);
    _memAuthStorage.set(key, strVal);
    try {
      window.localStorage.setItem(key, strVal);
      return;
    } catch (e) {
      console.warn('localStorage auth setItem failed, evicting disposable caches:', e);
    }
    _evictDisposableCachesForAuth();
    try {
      window.localStorage.setItem(key, strVal);
      return;
    } catch (e) {
      console.warn('localStorage auth setItem retry failed, falling back to sessionStorage:', e);
    }
    try {
      window.sessionStorage.setItem(key, strVal);
    } catch (e) {
      console.warn('sessionStorage auth setItem failed, retaining in-memory auth session:', e);
    }
  },
  removeItem(key) {
    _memAuthStorage.delete(key);
    try {
      window.localStorage.removeItem(key);
    } catch (e) {
      console.warn('localStorage auth removeItem error:', e);
    }
    try {
      window.sessionStorage.removeItem(key);
    } catch (e) {
      console.warn('sessionStorage auth removeItem error:', e);
    }
  }
};

function getSupabaseClient() {
  if (_supabaseClient) return _supabaseClient;
  if (typeof window.supabase !== 'undefined' && typeof window.supabase.createClient === 'function') {
    _supabaseClient = window.supabase.createClient(SUPABASE_CONFIG.url, SUPABASE_CONFIG.anonKey, {
      auth: {
        detectSessionInUrl: true,
        persistSession: true,
        autoRefreshToken: true,
        storage: _resilientAuthStorage
      }
    });
    return _supabaseClient;
  }
  return null;
}

const SupabaseAuth = {
  client: null,
  _activeChannels: {},
  _lastAuthError: null,
  _sessionCache: null,
  _sessionCacheTs: 0,
  _sessionInFlight: null,
  _authCacheListenerBound: false,

  _invalidateSessionCache() {
    this._sessionCache = null;
    this._sessionCacheTs = 0;
  },

  getClient() {
    if (!this.client) {
      this.client = getSupabaseClient();
    }
    if (this.client && !this._authCacheListenerBound && this.client.auth && typeof this.client.auth.onAuthStateChange === 'function') {
      this._authCacheListenerBound = true;
      this.client.auth.onAuthStateChange((_event, session) => {
        if (session && session.user) {
          this._sessionCache = session;
          this._sessionCacheTs = Date.now();
        } else {
          this._invalidateSessionCache();
        }
      });
    }
    return this.client;
  },

  isLocalMode() {
    try {
      return localStorage.getItem('dnd35_local_mode') === 'true';
    } catch (e) {
      return false;
    }
  },

  setLocalMode(enabled = true) {
    this._invalidateSessionCache();
    try {
      if (enabled) {
        localStorage.setItem('dnd35_local_mode', 'true');
      } else {
        localStorage.removeItem('dnd35_local_mode');
      }
    } catch (e) {
      console.warn('LocalStorage setLocalMode error:', e);
    }
  },

  getLocalUser() {
    return {
      id: 'local_offline_user',
      email: 'local@device.local',
      user_metadata: {
        name: 'Local Mode',
        full_name: 'Local Mode (Offline)',
        is_local: true
      }
    };
  },

  async getSession(options = {}) {
    this._lastAuthError = null;
    if (this.isLocalMode()) {
      const localUser = this.getLocalUser();
      return { user: localUser, is_local: true };
    }
    const client = this.getClient();
    if (!client) return null;

    const forceRefresh = Boolean(options && options.forceRefresh);
    if (!forceRefresh && this._sessionCache && (Date.now() - this._sessionCacheTs) < 5000) {
      const exp = Number(this._sessionCache.expires_at);
      if (!exp || (exp * 1000 - Date.now()) > 30000) {
        return this._sessionCache;
      }
    }
    if (!forceRefresh && this._sessionInFlight) {
      return await this._sessionInFlight;
    }

    const req = (async () => {
      try {
        const { data, error } = await client.auth.getSession();
        if (error) {
          this._lastAuthError = error.message || String(error);
          this._invalidateSessionCache();
          console.warn('Supabase getSession error:', error);
          return null;
        }
        if (!data || !data.session) {
          this._invalidateSessionCache();
          return null;
        }
        this._sessionCache = data.session;
        this._sessionCacheTs = Date.now();
        return data.session;
      } catch (e) {
        this._lastAuthError = (e && e.message) ? e.message : String(e);
        this._invalidateSessionCache();
        console.warn('Supabase getSession error:', e);
        return null;
      }
    })();

    this._sessionInFlight = req;
    try {
      return await req;
    } finally {
      if (this._sessionInFlight === req) {
        this._sessionInFlight = null;
      }
    }
  },

  _extractOAuthErrorFromUrl() {
    if (typeof window === 'undefined') return null;
    const sources = [];
    const hash = window.location.hash || '';
    if (hash.length > 1) sources.push(new URLSearchParams(hash.slice(1)));
    const search = window.location.search || '';
    if (search.length > 1) sources.push(new URLSearchParams(search));
    for (const params of sources) {
      const errDesc = params.get('error_description');
      const err = params.get('error');
      const errCode = params.get('error_code');
      const base = (errDesc || err || '').trim();
      if (base) {
        const msg = (errCode && !base.includes(errCode)) ? `${base} [${errCode}]` : base;
        return msg.slice(0, 300);
      }
    }
    return null;
  },

  _cleanRedirectPath() {
    if (typeof window === 'undefined') return '/hub';
    const pathname = window.location.pathname || '/hub';
    const params = new URLSearchParams(window.location.search || '');
    for (const k of ['code', 'state', 'error', 'error_description', 'error_code', 'auth_error', 'force_login']) {
      params.delete(k);
    }
    const qs = params.toString();
    return pathname + (qs ? `?${qs}` : '');
  },

  _hasOAuthCallbackParams() {
    if (typeof window === 'undefined') return { hasHash: false, hasCode: false };
    const hash = window.location.hash || '';
    const hasHash = /(?:^|[#&])(?:access_token|refresh_token)=/.test(hash);
    const hasCode = new URLSearchParams(window.location.search || '').has('code');
    return { hasHash, hasCode };
  },

  async _waitForOAuthSession(client, timeoutMs = 4500) {
    if (!client || !client.auth) return null;
    return await new Promise((resolve) => {
      let settled = false;
      let subscription = null;
      const timers = [];

      const finish = (session) => {
        if (settled) return;
        settled = true;
        timers.forEach(id => clearTimeout(id));
        if (subscription && typeof subscription.unsubscribe === 'function') {
          try {
            subscription.unsubscribe();
          } catch (e) {
            console.warn('Auth subscription cleanup error:', e);
          }
        }
        resolve(session || null);
      };

      try {
        if (typeof client.auth.onAuthStateChange === 'function') {
          const res = client.auth.onAuthStateChange((_ev, s) => {
            if (s && s.user) finish(s);
          });
          subscription = res && res.data ? res.data.subscription : null;
        }
      } catch (e) {
        console.warn('onAuthStateChange setup error:', e);
      }

      for (const delay of [350, 1100, 2400]) {
        if (delay >= timeoutMs) continue;
        timers.push(setTimeout(async () => {
          if (settled) return;
          try {
            const { data, error } = await client.auth.getSession();
            if (error) {
              this._lastAuthError = error.message || String(error);
            } else if (data && data.session && data.session.user) {
              finish(data.session);
            }
          } catch (e) {
            this._lastAuthError = (e && e.message) ? e.message : String(e);
          }
        }, delay));
      }

      timers.push(setTimeout(() => finish(null), timeoutMs));
    });
  },

  async getUser() {
    if (this.isLocalMode()) {
      return this.getLocalUser();
    }
    const session = await this.getSession();
    return session ? session.user : null;
  },

  resolveAuthRedirect(customRedirectUrl, origin) {
    const fallback = `${origin}/hub`;
    if (!customRedirectUrl) return fallback;
    try {
      const url = new URL(String(customRedirectUrl), origin);
      return url.origin === origin ? url.href : fallback;
    } catch (e) {
      return fallback;
    }
  },

  async signInWithGoogle(customRedirectUrl = null) {
    const client = this.getClient();
    if (!client) {
      throw new Error('Authentication client could not be loaded. Please check your internet connection and try again.');
    }

    // Yerel modu kapat
    this._invalidateSessionCache();
    this.setLocalMode(false);

    // Yönlendirme adresi belirleme
    // Supabase needs an absolute redirect URL: a relative one (the login page passes "?redirect=/hub") does not
    // match the allow list, so Supabase falls back to the project Site URL and a preview deployment never receives
    // the session. Resolve it against this origin; anything on another origin falls back to this origin's /hub.
    const targetUrl = this.resolveAuthRedirect(customRedirectUrl, window.location.origin);

    const { data, error } = await client.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: targetUrl,
        queryParams: {
          access_type: 'offline',
          prompt: 'select_account'
        }
      }
    });

    if (error) {
      console.error('Google sign in error:', error);
      throw new Error(error.message || 'Google sign-in failed.');
    }
    return data;
  },

  async signOut() {
    this._invalidateSessionCache();
    this.setLocalMode(false);
    if (typeof window !== 'undefined' && window.RulePackImporter && typeof window.RulePackImporter.clearCloudCachesOnSignOut === 'function') {
      try {
        await window.RulePackImporter.clearCloudCachesOnSignOut();
      } catch (e) {
        console.warn('clearCloudCachesOnSignOut error:', e);
      }
    }
    const client = this.getClient();
    if (client) {
      try {
        await client.auth.signOut();
      } catch (e) {
        console.warn('SignOut error:', e);
      }
    }
    // Yerel oturum önbelleklerini temizle ve giriş ekranına yönlendir
    window.location.href = '/login';
  },

  /**
   * Korumalı Sayfa Kalkanı (Auth Guard)
   */
  async requireAuth(options = {}) {
    // Yerel dosya sistemi (file://) protokolünde doğrudan auth kalkanını atla
    const clearAuthPending = () => {
      if (typeof document !== 'undefined' && document.documentElement) {
        delete document.documentElement.dataset.authPending;
      }
    };

    if (typeof window !== 'undefined' && window.location.protocol === 'file:') {
      console.log('SupabaseAuth: Auth guard bypassed on file:// protocol (local mode).');
      const localUser = this.getLocalUser();
      clearAuthPending();
      this.mountUserProfileUI(localUser, options);
      return localUser;
    }

    // Yerel mod aktifse oturumu sağla ve UI'ı bağla
    if (this.isLocalMode()) {
      const localUser = this.getLocalUser();
      clearAuthPending();
      this.mountUserProfileUI(localUser, options);
      return localUser;
    }

    const oauthErr = this._extractOAuthErrorFromUrl();
    if (oauthErr) {
      const redirectParam = encodeURIComponent(this._cleanRedirectPath());
      window.location.href = `/login?redirect=${redirectParam}&auth_error=${encodeURIComponent(oauthErr)}`;
      return null;
    }

    const cbParams = this._hasOAuthCallbackParams();
    const isOAuthCallback = cbParams.hasHash || cbParams.hasCode;

    let client = this.getClient();
    if (!client) {
      const deadline = Date.now() + 2000;
      while (!client && Date.now() < deadline) {
        await new Promise(r => setTimeout(r, 100));
        client = this.getClient();
      }
    }
    if (!client) {
      const redirectParam = encodeURIComponent(this._cleanRedirectPath());
      const loadErr = 'Authentication service could not be loaded. Please check your connection or blocker settings and retry.';
      window.location.href = `/login?redirect=${redirectParam}&auth_error=${encodeURIComponent(loadErr)}`;
      return null;
    }

    let session = await this.getSession({ forceRefresh: isOAuthCallback });
    if ((!session || !session.user) && isOAuthCallback) {
      if (cbParams.hasCode && typeof client.auth.exchangeCodeForSession === 'function') {
        try {
          const { data, error } = await client.auth.exchangeCodeForSession(window.location.href);
          if (error) {
            this._lastAuthError = error.message || String(error);
            console.warn('Supabase exchangeCodeForSession error:', error);
          } else if (data && data.session && data.session.user) {
            session = data.session;
          }
        } catch (e) {
          this._lastAuthError = (e && e.message) ? e.message : String(e);
          console.warn('Supabase exchangeCodeForSession exception:', e);
        }
      }
      if (!session || !session.user) {
        session = await this._waitForOAuthSession(client, 4500);
      }
    }

    if (!session || !session.user) {
      const redirectParam = encodeURIComponent(this._cleanRedirectPath());
      if (isOAuthCallback || this._lastAuthError) {
        const reason = this._lastAuthError || 'Google sign-in completed, but the session could not be established in this browser. Please check browser storage/cookies and try again.';
        window.location.href = `/login?redirect=${redirectParam}&auth_error=${encodeURIComponent(reason)}`;
      } else {
        window.location.href = `/login?redirect=${redirectParam}`;
      }
      return null;
    }

    // Oturum var: Kullanıcı arayüz bileşenlerini bağla
    clearAuthPending();
    this.mountUserProfileUI(session.user, options);
    return session.user;
  },

  async redirectIfLoggedIn(defaultTarget = '/hub') {
    const urlParams = new URLSearchParams(window.location.search || '');
    if (urlParams.has('auth_error') || urlParams.get('force_login') === '1' || this._extractOAuthErrorFromUrl()) {
      return false;
    }
    const safeTarget = this.resolveAuthRedirect(urlParams.get('redirect') || defaultTarget, window.location.origin);
    if (this.isLocalMode()) {
      window.location.href = safeTarget;
      return true;
    }
    const session = await this.getSession();
    if (session && session.user) {
      window.location.href = safeTarget;
      return true;
    }
    return false;
  },

  mountUserProfileUI(user, options = {}) {
    if (!user) return;
    const isLocal = !!user.user_metadata?.is_local;
    const meta = user.user_metadata || {};
    const name = meta.full_name || meta.name || (user.email ? user.email.split('@')[0] : 'User');
    const avatar = meta.avatar_url || meta.picture || '';

    let container = document.getElementById('supabase-user-pill-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'supabase-user-pill-container';
      container.className = 'w-full';

      const targetNav = document.getElementById('user-profile-slot') ||
                        document.querySelector('header .flex.items-center.gap-2') ||
                        document.getElementById('sync-status-pill')?.parentElement;
      if (targetNav) {
        targetNav.prepend(container);
      } else {
        container.className = 'fixed top-3 right-3 z-40 bg-slate-900/90 border border-slate-700/80 px-2.5 py-1.5 rounded-xl shadow-lg flex items-center gap-2';
        document.body.appendChild(container);
      }
    }

    if (container.parentElement?.id === 'user-profile-slot') {
      container.className = 'w-full';
    } else if (!container.className || container.className.includes('inline-flex')) {
      container.className = 'w-full';
    }

    let avatarHtml;
    if (isLocal) {
      avatarHtml = `<div class="w-6 h-6 rounded-full bg-amber-600/90 border border-amber-400 flex items-center justify-center text-[10px] font-bold text-white shrink-0" title="Local Offline Mode">💻</div>`;
    } else if (avatar) {
      avatarHtml = `<img src="${avatar}" alt="${name}" class="w-6 h-6 rounded-full border border-indigo-400 object-cover shrink-0">`;
    } else {
      avatarHtml = `<div class="w-6 h-6 rounded-full bg-indigo-600 flex items-center justify-center text-xs font-bold text-white shrink-0">${name.charAt(0).toUpperCase()}</div>`;
    }

    const titleAttr = isLocal ? 'Local / Offline Mode (Data Stored on Device)' : (user.email || name);
    const displayName = isLocal ? 'Local Mode' : name;
    const badgeColor = isLocal ? 'text-amber-300' : 'text-white';

    container.innerHTML = `
      <div class="w-full h-9 flex items-center justify-between gap-1.5 bg-slate-900/90 border border-slate-700/80 px-2.5 rounded-xl shadow-md">
        <div class="flex items-center gap-2 min-w-0">
          ${avatarHtml}
          <span class="text-xs font-semibold ${badgeColor} max-w-[105px] truncate" title="${titleAttr}">${displayName}</span>
        </div>
        <button type="button" data-action="auth:sign-out" class="px-2 py-0.5 rounded-lg bg-slate-800 hover:bg-rose-950 text-slate-300 hover:text-rose-200 border border-slate-700 hover:border-rose-700 text-[10px] font-bold transition flex items-center gap-1 cursor-pointer shrink-0" title="${isLocal ? 'Exit Local Mode & Return to Login' : 'Sign Out'}">
          <span>🚪</span>
          <span>Sign Out</span>
        </button>
      </div>
    `;

    // Senkronizasyon hapını (sync-status-pill) kullanıcının auth moduna göre otomatik güncelle
    this.updateSyncStatusPill(isLocal ? 'local' : 'cloud_synced');
  },

  /**
   * Üst barda yer alan senkronizasyon hapının (sync-status-pill) görsel durumunu günceller
   * - Supabase bağlı ve yedekliyorsa: Yeşil (🟢 Bulut Senkron)
   * - Yerel modda ise: Sarı (🟡 Yerel Kayıtlı)
   * - Senkronize ediliyorsa: Mavi / İndigo (🔄 Eşitleniyor...)
   */
  updateSyncStatusPill(status = 'local') {
    const pill = document.getElementById('sync-status-pill');
    if (!pill) return;

    const isHub = !!document.getElementById('hub-cards-view');

    if (status === 'cloud_synced' || status === 'connected' || status === 'synced') {
      if (isHub) {
        pill.className = 'cursor-pointer flex items-center justify-center gap-1 sm:gap-1.5 px-2.5 py-1 rounded-xl text-[10px] sm:text-[11px] font-medium bg-emerald-950/80 text-emerald-300 border border-emerald-600 w-full h-9 whitespace-nowrap shadow-sm transition';
      } else {
        pill.className = 'cursor-pointer flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[10px] font-medium bg-emerald-950/80 text-emerald-300 border border-emerald-600 whitespace-nowrap shadow-sm transition truncate';
      }
      pill.title = 'Supabase Cloud Active & Auto-Backing Up (Click for details)';
      pill.innerHTML = `
        <span class="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0"></span>
        <span id="sync-status-text">🟢 <span class="hidden sm:inline">Cloud </span>Synced</span>
      `;
    } else if (status === 'syncing') {
      if (isHub) {
        pill.className = 'cursor-pointer flex items-center justify-center gap-1 sm:gap-1.5 px-2.5 py-1 rounded-xl text-[10px] sm:text-[11px] font-medium bg-indigo-950/80 text-indigo-300 border border-indigo-600 w-full h-9 whitespace-nowrap shadow-sm transition';
      } else {
        pill.className = 'cursor-pointer flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[10px] font-medium bg-indigo-950/80 text-indigo-300 border border-indigo-600 whitespace-nowrap shadow-sm transition truncate';
      }
      pill.title = 'Syncing data to Cloud...';
      pill.innerHTML = `
        <span class="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-ping shrink-0"></span>
        <span id="sync-status-text">🔄 <span class="hidden sm:inline">Cloud </span>Syncing...</span>
      `;
    } else if (status === 'local' || status === 'offline' || status === 'unconfigured') {
      if (isHub) {
        pill.className = 'cursor-pointer flex items-center justify-center gap-1 sm:gap-1.5 px-2.5 py-1 rounded-xl text-[10px] sm:text-[11px] font-medium bg-amber-950/60 text-amber-300 border border-amber-600/70 w-full h-9 whitespace-nowrap shadow-sm transition';
      } else {
        pill.className = 'cursor-pointer flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[10px] font-medium bg-amber-950/60 text-amber-300 border border-amber-600/70 whitespace-nowrap shadow-sm transition truncate';
      }
      pill.title = 'Local Mode (Data Stored in Browser - Click to Connect to Cloud)';
      pill.innerHTML = `
        <span class="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0"></span>
        <span id="sync-status-text">🟡 <span class="hidden sm:inline">Local </span>Saved</span>
      `;
    } else if (status === 'error') {
      if (isHub) {
        pill.className = 'cursor-pointer flex items-center justify-center gap-1 sm:gap-1.5 px-2.5 py-1 rounded-xl text-[10px] sm:text-[11px] font-medium bg-rose-950/80 text-rose-300 border border-rose-600 w-full h-9 whitespace-nowrap shadow-sm transition';
      } else {
        pill.className = 'cursor-pointer flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[10px] font-medium bg-rose-950/80 text-rose-300 border border-rose-600 whitespace-nowrap shadow-sm transition truncate';
      }
      pill.title = 'Cloud Synchronization Error (Click for details)';
      pill.innerHTML = `
        <span class="w-1.5 h-1.5 rounded-full bg-rose-400 shrink-0"></span>
        <span id="sync-status-text">⚠️ <span class="hidden sm:inline">Cloud </span>Error</span>
      `;
    }
  },

  /** The last cloud write error as an escaped HTML block, or '' when there was none. */
  _lastSyncErrorHtml() {
    const err = this._lastSyncError;
    if (!err) return '';
    const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    const time = new Date(err.at).toLocaleTimeString();
    return `
        <div role="alert" class="rounded-xl border border-rose-600 bg-rose-950/80 p-3 text-xs text-rose-300 flex flex-col gap-1">
          <span class="font-bold">Last Sync Error: ${esc(err.where)} (${esc(time)})</span>
          <span class="text-rose-200" style="word-break:break-word">${esc(err.message)}${err.code ? ' [' + esc(err.code) + ']' : ''}</span>
          ${err.details ? `<span class="text-rose-300/80" style="word-break:break-word">${esc(err.details)}</span>` : ''}
        </div>`;
  },

  /** Compact read-only sync diagnostics box for the Cloud Sync modal. */
  _syncDiagnosticsHtml() {
    const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    const ch = (typeof window !== 'undefined' && window.character) ? window.character : null;
    const diag = this._syncDiag || null;
    const fmtTs = (iso) => {
      if (!iso) return 'none';
      const ms = Date.parse(iso);
      if (!Number.isFinite(ms) || ms <= 0) return String(iso);
      return new Date(ms).toLocaleString();
    };
    let storageLabel = 'n/a';
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        let bytes = 0;
        for (let i = 0; i < window.localStorage.length; i++) {
          const k = window.localStorage.key(i) || '';
          const v = window.localStorage.getItem(k) || '';
          bytes += (k.length + v.length) * 2;
        }
        storageLabel = bytes >= 1048576
          ? (bytes / 1048576).toFixed(2) + ' MB'
          : Math.round(bytes / 1024) + ' KB';
      }
    } catch (_) {
      storageLabel = 'unavailable';
    }
    const localTs = ch ? fmtTs(ch._cloudUpdatedAt || ch.lastModified) : (diag?.localCloudTs ? fmtTs(diag.localCloudTs) : 'n/a');
    const cloudTs = diag?.cloudRowTs ? fmtTs(diag.cloudRowTs) : 'unchecked';
    const dirtyTxt = ch && ch._dirtySinceCloudSync ? 'Yes (unsynced local edits)' : 'No';
    const decisionTxt = diag?.decision ? String(diag.decision) : 'idle';
    const bootTxt = diag?.bootPhase ? ` · Boot: ${String(diag.bootPhase)}` : '';
    const quotaLine = diag?.quotaWarn ? `<span class="text-amber-300">Storage Warning: ${esc(diag.quotaWarn)}</span>` : '';
    return `
        <div class="rounded-xl border border-slate-700 bg-slate-900/80 p-3 text-xs text-slate-300 flex flex-col gap-1">
          <span class="font-bold text-slate-200">Sync Diagnostics</span>
          <span>Local Snapshot: ${esc(localTs)}</span>
          <span>Cloud Row: ${esc(cloudTs)}</span>
          <span>Dirty Local Edits: ${esc(dirtyTxt)} · Last Check: ${esc(decisionTxt)}${esc(bootTxt)}</span>
          <span>Browser Storage Used: ${esc(storageLabel)}</span>
          ${quotaLine}
        </div>`;
  },

  /**
   * Senkronizasyon hapına tıklandığında modern bulut yönetim modalını açar
   */
  handlePillClick() {
    // Eski açık modal varsa kapat
    const existing = document.getElementById('cloud-sync-management-modal');
    if (existing) {
      existing.remove();
      return;
    }

    const isLocal = this.isLocalMode();
    const modal = document.createElement('div');
    modal.id = 'cloud-sync-management-modal';
    modal.className = 'fixed inset-0 z-[100000] flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm';
    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.remove();
    });

    if (isLocal) {
      modal.innerHTML = `
        <div class="bg-[#131d33] border border-amber-500/50 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden p-5 sm:p-6 text-slate-100 flex flex-col gap-4 transform transition-all">
          <div class="flex items-start justify-between gap-3 border-b border-slate-700/80 pb-3">
            <div class="flex items-center gap-2.5">
              <span class="text-2xl">🟡</span>
              <div>
                <h3 class="text-base font-extrabold text-white">Local Mode (Offline)</h3>
                <p class="text-[11px] text-amber-300/90 font-medium">Your data is stored locally in this browser only</p>
              </div>
            </div>
            <button type="button" class="text-slate-400 hover:text-white p-1 text-sm rounded-lg transition cursor-pointer" data-action="auth:close-sync-modal">✕</button>
          </div>

          <p class="text-xs text-slate-300 leading-relaxed">
            Sign in with your Google account to automatically back up your characters and campaigns to Supabase Cloud and sync instantaneously across mobile and desktop.
          </p>

          <div class="flex flex-col gap-2 pt-2">
            <button type="button" id="modal-btn-login-google" class="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-500 hover:to-indigo-600 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-indigo-950/50 transition active:scale-95 cursor-pointer">
              <span>🔑</span>
              <span>Sign in with Google</span>
            </button>
            <button type="button" class="w-full py-2 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs border border-slate-700 transition cursor-pointer" data-action="auth:close-sync-modal">
              ✕ Cancel (Continue in Local Mode)
            </button>
          </div>
        </div>
      `;
      document.body.appendChild(modal);

      modal.querySelector('#modal-btn-login-google')?.addEventListener('click', () => {
        modal.remove();
        this.setLocalMode(false);
        const currentPath = window.location.pathname + window.location.search;
        window.location.href = '/login?redirect=' + encodeURIComponent(currentPath) + '&force_login=1';
      });
      return;
    }

    // Bulut Modu Aktif
    const isCharSheet = typeof window.forceCloudSyncPull === 'function';
    modal.innerHTML = `
      <div class="bg-[#131d33] border border-emerald-500/50 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden p-5 sm:p-6 text-slate-100 flex flex-col gap-4 transform transition-all">
        <!-- Başlık -->
        <div class="flex items-start justify-between gap-3 border-b border-slate-700/80 pb-3">
          <div class="flex items-center gap-2.5">
            <span class="w-3 h-3 rounded-full bg-emerald-400 animate-pulse shrink-0"></span>
            <div>
              <h3 class="text-base font-extrabold text-white">Cloud Sync Management</h3>
              <p class="text-[11px] text-emerald-300/90 font-medium">Supabase Multi-Device Synchronization Active</p>
            </div>
          </div>
          <button type="button" class="text-slate-400 hover:text-white p-1 text-sm rounded-lg transition cursor-pointer" data-action="auth:close-sync-modal">✕</button>
        </div>

        <p class="text-xs text-slate-300 leading-relaxed">
          ${isCharSheet 
            ? 'Select an action to synchronize between this screen and your cloud records:' 
            : 'Select an action to synchronize all Hub characters with the cloud immediately:'}
        </p>
${this._lastSyncErrorHtml()}
${this._syncDiagnosticsHtml()}

        <!-- Eylem Butonları -->
        <div class="flex flex-col gap-2.5 pt-1">
          <!-- Buton 1: Buluttan İndir (Çek) -->
          <button type="button" id="modal-btn-sync-pull" class="w-full text-left p-3 rounded-xl bg-slate-900/90 hover:bg-emerald-950/50 border border-emerald-600/60 hover:border-emerald-500 text-white transition duration-150 flex items-center justify-between gap-3 group cursor-pointer shadow-md">
            <div class="min-w-0">
              <div class="text-xs font-black text-emerald-300 group-hover:text-emerald-200 flex items-center gap-1.5">
                <span>⬇️</span>
                <span>Pull from Cloud (Download)</span>
              </div>
              <div class="text-[10px] text-slate-400 mt-0.5 leading-normal">
                ${isCharSheet ? 'Downloads the latest character from the cloud and refreshes this sheet.' : 'Pulls the latest characters and campaigns from the cloud into the Hub.'}
              </div>
            </div>
            <span class="text-emerald-400 font-mono text-xs shrink-0 group-hover:translate-x-0.5 transition">→</span>
          </button>

          <!-- Buton 2: Buluta Yükle (Gönder) -->
          <button type="button" id="modal-btn-sync-push" class="w-full text-left p-3 rounded-xl bg-slate-900/90 hover:bg-amber-950/50 border border-amber-600/60 hover:border-amber-500 text-white transition duration-150 flex items-center justify-between gap-3 group cursor-pointer shadow-md">
            <div class="min-w-0">
              <div class="text-xs font-black text-amber-300 group-hover:text-amber-200 flex items-center gap-1.5">
                <span>⬆️</span>
                <span>Push to Cloud (Upload)</span>
              </div>
              <div class="text-[10px] text-slate-400 mt-0.5 leading-normal">
                ${isCharSheet ? 'Force-pushes the current character on this screen to the cloud.' : 'Force-writes all local characters to the cloud database.'}
              </div>
            </div>
            <span class="text-amber-400 font-mono text-xs shrink-0 group-hover:translate-x-0.5 transition">→</span>
          </button>

          <!-- Buton 3: Vazgeç (Kapat) -->
          <button type="button" class="w-full mt-1 py-2 px-4 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 font-semibold text-xs border border-slate-700 transition cursor-pointer flex items-center justify-center gap-1.5" data-action="auth:close-sync-modal">
            <span>✕</span>
            <span>Cancel (Make No Changes)</span>
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    // Event Listener'lar
    modal.querySelector('#modal-btn-sync-pull')?.addEventListener('click', () => {
      modal.remove();
      if (typeof window.forceCloudSyncPull === 'function') {
        window.forceCloudSyncPull();
      } else if (typeof window.syncCloudUserHub === 'function') {
        this.getUser().then(u => {
          if (u && typeof window.syncCloudUserHub === 'function') {
            window.syncCloudUserHub(u).then(() => {
              if (typeof window.showHubDiceToast === 'function') {
                window.showHubDiceToast({ title: '⚡ Live Sync', text: 'Hub characters updated from Cloud!', color: 'emerald' });
              }
            });
          }
        });
      }
    });

    modal.querySelector('#modal-btn-sync-push')?.addEventListener('click', () => {
      modal.remove();
      if (typeof window.forceCloudSyncPush === 'function') {
        window.forceCloudSyncPush();
      } else if (typeof window.syncCloudUserHub === 'function') {
        this.getUser().then(u => {
          if (u && typeof window.syncCloudUserHub === 'function') {
            window.syncCloudUserHub(u).then(() => {
              if (typeof window.showHubDiceToast === 'function') {
                window.showHubDiceToast({ title: '⚡ Cloud Backup', text: 'Local characters uploaded to Cloud!', color: 'emerald' });
              }
            });
          }
        });
      }
    });
  },

  // =========================================================================
  // 🏰 ÇOK KULLANICILI KAMPANYA & KARAKTER PAYLAŞIM MOTORU (SUPABASE)
  // =========================================================================

  /**
   * Benzersiz, akılda kalıcı D&D temalı davet kodu üretir (Örn: 'RAVEN-7841')
   */
  generateInviteCode() {
    const words = ['DRAGON', 'RAVEN', 'TIGER', 'EAGLE', 'SHADOW', 'WOLF', 'FROST', 'STORM', 'BLADE', 'SPELL', 'TITAN', 'MYTHIC', 'VALOR', 'FORGE', 'VIPER', 'GRIFFIN'];
    const prefix = words[Math.floor(Math.random() * words.length)];
    const num = Math.floor(1000 + Math.random() * 9000);
    return `${prefix}-${num}`;
  },

  /** Resolves canonical ruleset id ('dnd35' | 'pf1' | 'pf2') via RulesetRegistry when loaded. */
  _resolveRuleset(entity, allowLegacyDefault = true) {
    const reg = (typeof window !== 'undefined' && window.RulesetRegistry)
      ? window.RulesetRegistry
      : (typeof globalThis !== 'undefined' ? globalThis.RulesetRegistry : null);
    if (reg && typeof reg.resolveEntityRuleset === 'function') {
      return reg.resolveEntityRuleset(entity, { allowLegacyDefault });
    }
    const raw = (entity && typeof entity === 'object') ? (entity.ruleset || entity.rulesetId) : entity;
    const norm = String(raw || '').trim().toLowerCase();
    if (!norm) return allowLegacyDefault ? 'dnd35' : null;
    return norm;
  },

  /** Validates an entity's ruleset is known & active (never downgrades unknown '5e' to 'dnd35'). */
  _assertActiveRuleset(entity, label = 'Entity') {
    const reg = (typeof window !== 'undefined' && window.RulesetRegistry) ? window.RulesetRegistry : (typeof globalThis !== 'undefined' ? globalThis.RulesetRegistry : null);
    const rs = this._resolveRuleset(entity, true);
    if (!rs) {
      const raw = (entity && typeof entity === 'object') ? (entity.ruleset || entity.rulesetId) : entity;
      throw new Error(`${label} uses unknown game system "${String(raw || 'unknown')}".`);
    }
    if (reg && typeof reg.isActive === 'function' && !reg.isActive(rs)) {
      throw new Error(`${label} game system "${rs}" is not active yet.`);
    }
    return rs;
  },

  /** Detects missing `ruleset` column (42703 / PGRST204) before SQL migration runs on Supabase. */
  _isMissingColumnError(err, colName = 'ruleset') {
    const code = String(err?.code || '');
    const msg = String(err?.message || '');
    if (code === '42703' || code === 'PGRST204') return !colName || msg.includes(colName) || code === 'PGRST204' || code === '42703';
    return new RegExp(`(column .*${colName}.* does not exist|Could not find the '${colName}' column)`, 'i').test(msg);
  },

  /**
   * Bulutta yeni bir DM kampanyası oluşturur
   */
  async createCloudCampaign({ name, description = '', isDmMode = true, ruleset = 'dnd35' }) {
    if (this.isLocalMode()) {
      throw new Error('Please sign in with your Google account to create a cloud campaign.');
    }
    const reg = (typeof window !== 'undefined' && window.RulesetRegistry) ? window.RulesetRegistry : (typeof globalThis !== 'undefined' ? globalThis.RulesetRegistry : null);
    const rs = this._resolveRuleset({ ruleset }, true);
    if (!rs || (reg && typeof reg.isActive === 'function' && !reg.isActive(rs))) {
      throw new Error(`Unsupported or inactive game system "${ruleset || rs || 'unknown'}".`);
    }

    const user = await this.getUser();
    if (!user) throw new Error('Session not found. Please sign in again.');

    const client = this.getClient();
    if (!client) throw new Error('Could not reach the Supabase client.');

    const inviteCode = this.generateInviteCode();

    // 1. campaigns tablosuna ekle
    const baseRow = {
      dm_user_id: user.id,
      name: name.trim(),
      description: description.trim(),
      invite_code: inviteCode,
      is_dm_mode: isDmMode
    };
    let { data: campaign, error: campErr } = await client
      .from('campaigns')
      .insert(Object.assign({}, baseRow, { ruleset: rs }))
      .select()
      .single();

    if (campErr && this._isMissingColumnError(campErr, 'ruleset')) {
      const fb = await client.from('campaigns').insert(baseRow).select().single();
      campaign = fb.data;
      campErr = fb.error;
    }
    if (campErr) throw campErr;
    if (campaign && !campaign.ruleset) campaign.ruleset = rs;

    // 2. DM'i campaign_members tablosuna 'dm' rolüyle ekle
    const { error: memberErr } = await client
      .from('campaign_members')
      .insert({
        campaign_id: campaign.id,
        user_id: user.id,
        role: 'dm'
      });

    if (memberErr) {
      console.warn('Error registering campaign_members (campaign was created):', memberErr);
    }

    return campaign;
  },

  /**
   * Davet kodu ile kampanya bilgilerini ve DM adını sorgular
   */
  async getCampaignByInviteCode(inviteCode) {
    if (!inviteCode) return null;
    const cleanCode = String(inviteCode).toUpperCase().trim();

    const client = this.getClient();
    if (!client) return null;

    let { data, error } = await client
      .from('campaigns')
      .select('id, dm_user_id, name, description, invite_code, is_dm_mode, ruleset, created_at')
      .eq('invite_code', cleanCode)
      .maybeSingle();

    if (error && this._isMissingColumnError(error, 'ruleset')) {
      const fb = await client
        .from('campaigns')
        .select('id, dm_user_id, name, description, invite_code, is_dm_mode, created_at')
        .eq('invite_code', cleanCode)
        .maybeSingle();
      data = fb.data;
      error = fb.error;
    }

    if (error) {
      console.error('getCampaignByInviteCode error:', error);
      return null;
    }
    if (data && !data.ruleset) data.ruleset = 'dnd35';
    return data;
  },

  /**
   * Oyuncunun karakterini davet kodu kullanarak bir kampanyaya bağlar (1 Oyuncu = 1 Aktif Karakter)
   */
  async joinCampaignWithCharacter(inviteCode, characterData) {
    if (this.isLocalMode()) {
      throw new Error('Please sign in with your Google account to join a campaign.');
    }
    const user = await this.getUser();
    if (!user) throw new Error('Not signed in.');

    const campaign = await this.getCampaignByInviteCode(inviteCode);
    if (!campaign) throw new Error(`No active campaign found for invite code "${inviteCode}".`);

    const reg = (typeof window !== 'undefined' && window.RulesetRegistry) ? window.RulesetRegistry : (typeof globalThis !== 'undefined' ? globalThis.RulesetRegistry : null);
    const campRs = this._resolveRuleset(campaign, true);
    const charRs = this._resolveRuleset(characterData, true);
    if (reg && typeof reg.assertCompatible === 'function') {
      const compat = reg.assertCompatible(campRs, charRs, { requireActive: true });
      if (!compat || !compat.ok) {
        throw new Error((compat && compat.message) || `Ruleset mismatch: Campaign uses "${campRs || 'unknown'}" while Character uses "${charRs || 'unknown'}".`);
      }
    } else if (!campRs || !charRs || campRs !== charRs) {
      throw new Error(`Ruleset mismatch: Campaign uses "${campRs || 'unknown'}" while Character uses "${charRs || 'unknown'}".`);
    }

    const client = this.getClient();
    const charId = characterData.id || `char_${Date.now()}`;
    const charName = characterData.name || 'Unnamed Hero';
    const curHp = characterData.hp?.current ?? characterData.hp?.max ?? 10;
    const tmpHp = characterData.hp?.temp ?? 0;
    characterData.ruleset = charRs;

    // 1. campaign_members kaydı oluştur / güncelle
    const { error: memberErr } = await client
      .from('campaign_members')
      .upsert({
        campaign_id: campaign.id,
        user_id: user.id,
        role: 'player'
      }, { onConflict: 'campaign_id,user_id' });

    if (memberErr) console.warn('campaign_members upsert warning:', memberErr);

    // 2. Oyuncunun bu kampanyadaki eski karakterlerinin campaign_id'sini null yap (1 oyuncu = 1 aktif karakter kuralı)
    await client
      .from('characters')
      .update({ campaign_id: null })
      .eq('owner_user_id', user.id)
      .eq('campaign_id', campaign.id);

    // 3. Seçilen karakteri kampanyaya bağla
    const baseCharRow = {
      id: charId,
      owner_user_id: user.id,
      campaign_id: campaign.id,
      name: charName,
      is_npc: !!characterData.isNpc,
      full_data: characterData,
      current_hp: curHp,
      temp_hp: tmpHp,
      last_player_update_ts: Date.now(),
      updated_at: new Date().toISOString()
    };
    let { data: charRow, error: charErr } = await client
      .from('characters')
      .upsert(Object.assign({}, baseCharRow, { ruleset: charRs }), { onConflict: 'id' })
      .select()
      .single();

    if (charErr && this._isMissingColumnError(charErr, 'ruleset')) {
      const fb = await client
        .from('characters')
        .upsert(baseCharRow, { onConflict: 'id' })
        .select()
        .single();
      charRow = fb.data;
      charErr = fb.error;
    }

    if (charErr) throw charErr;

    return {
      campaign,
      character: charRow
    };
  },

  /**
   * Karakteri kampanyadan çıkarır (Karakter silinmez, campaign_id = null yapılır)
   */
  async leaveCampaign(campaignId, characterId) {
    const user = await this.getUser();
    if (!user) return false;
    const client = this.getClient();
    if (!client) return false;

    // Karakterin kampanya bağını kopar
    if (characterId) {
      await client
        .from('characters')
        .update({ campaign_id: null })
        .eq('id', characterId);
    }

    // Üyelik tablosundan kaldır
    if (campaignId) {
      await client
        .from('campaign_members')
        .delete()
        .eq('campaign_id', campaignId)
        .eq('user_id', user.id);
    }
    return true;
  },

  /**
   * Lightweight campaign party roster query (Sprint E2.1).
   * Selects ONLY minimal public-safe roster fields (never `*` or `full_data`).
   * Best-effort under RLS: returns [] gracefully if offline or blocked.
   */
  async fetchCampaignRoster(campaignId) {
    if (!campaignId || this.isLocalMode()) return [];
    const client = this.getClient();
    if (!client) return [];
    try {
      const { data, error } = await client
        .from('characters')
        .select('id, name, is_npc')
        .eq('campaign_id', campaignId)
        .order('name', { ascending: true });
      if (error || !Array.isArray(data)) return [];
      return data
        .filter(r => r && r.id)
        .map(r => ({
          charId: String(r.id),
          name: String(r.name || 'Unnamed Hero').slice(0, 60),
          isNpc: Boolean(r.is_npc)
        }));
    } catch (e) {
      return [];
    }
  },

  /**
   * Belirli bir kampanyaya bağlı tüm karakterleri çeker (DM masası için)
   */
  async fetchCampaignCharacters(campaignId) {
    if (!campaignId) return [];
    const client = this.getClient();
    if (!client) return [];

    const { data, error } = await client
      .from('characters')
      .select('*')
      .eq('campaign_id', campaignId)
      .order('updated_at', { ascending: false });

    if (error) {
      console.error('fetchCampaignCharacters error:', error);
      return [];
    }
    return data || [];
  },

  // ── Campaign DB: rule packs shared by a campaign (table campaign_packs, tools/supabase/campaign_packs.sql) ──

  _campaignPackError(error) {
    const code = error && (error.code || '');
    const msg = String((error && error.message) || error || '');
    const missingTable = code === 'PGRST205' || code === '42P01' || (/campaign_packs/.test(msg) && /(does not exist|schema cache|not find)/i.test(msg));
    const err = new Error(missingTable
      ? 'The Campaign DB cloud table is not installed. Run tools/supabase/campaign_packs.sql once in the Supabase SQL Editor.'
      : `Campaign DB cloud error: ${msg || 'unknown error'}`);
    err.missingTable = missingTable;
    err.code = code;
    return err;
  },

  _hubStateError(error) {
    const code = error && (error.code || '');
    const msg = String((error && error.message) || error || '');
    const missingTable = code === 'PGRST205' || code === '42P01' || (/user_hub_state/.test(msg) && /(does not exist|schema cache|not find)/i.test(msg));
    const err = new Error(missingTable
      ? 'The Hub state cloud table is not installed. Run tools/supabase/user_hub_state.sql once in the Supabase SQL Editor.'
      : `Hub state cloud error: ${msg || 'unknown error'}`);
    err.missingTable = missingTable;
    err.code = code;
    return err;
  },

  /**
   * The signed-in user's Hub state row (campaigns with notes, deleted campaign ids), or null when there is none
   * yet, the user is signed out or in local mode. Throws on a read error (err.missingTable before the SQL runs).
   */
  async fetchUserHubState() {
    if (this.isLocalMode()) return null;
    const client = this.getClient();
    const user = await this.getUser();
    if (!client || !user || user.id === 'local_offline_user') return null;
    const { data, error } = await client
      .from('user_hub_state')
      .select('campaigns, deleted_campaign_ids, updated_at')
      .eq('owner_user_id', user.id)
      .maybeSingle();
    if (error) throw this._hubStateError(error);
    if (!data) return null;
    return {
      campaigns: Array.isArray(data.campaigns) ? data.campaigns : [],
      deletedCampaignIds: Array.isArray(data.deleted_campaign_ids) ? data.deleted_campaign_ids : [],
      updatedAt: data.updated_at || null
    };
  },

  /** Writes the signed-in user's Hub state row. Returns false when signed out / local. Throws on error. */
  async upsertUserHubState(campaigns, deletedCampaignIds) {
    if (this.isLocalMode()) return false;
    const client = this.getClient();
    const user = await this.getUser();
    if (!client || !user || user.id === 'local_offline_user') return false;
    const { error } = await client
      .from('user_hub_state')
      .upsert({
        owner_user_id: user.id,
        campaigns: Array.isArray(campaigns) ? campaigns : [],
        deleted_campaign_ids: Array.isArray(deletedCampaignIds) ? deletedCampaignIds : []
      }, { onConflict: 'owner_user_id' });
    if (error) throw this._hubStateError(error);
    return true;
  },

  _isAssistantStateMissingError(error) {
    const code = String(error?.code || '');
    const msg = String(error?.message || '');
    return code === 'PGRST205' || code === '42P01' || code === '42703' ||
      (/user_assistant_state/i.test(msg) && /(does not exist|schema cache|not found)/i.test(msg));
  },

  /**
   * Reads the signed-in user's private assistant state (prefs + scoped histories).
   * Returns null gracefully when signed out, offline, or before user_assistant_state.sql is run.
   */
  async fetchAssistantState() {
    if (this.isLocalMode()) return null;
    const client = this.getClient();
    const user = await this.getUser();
    if (!client || !user || user.id === 'local_offline_user') return null;
    try {
      const { data, error } = await client
        .from('user_assistant_state')
        .select('state, updated_at')
        .eq('owner_user_id', user.id)
        .maybeSingle();
      if (error) {
        if (this._isAssistantStateMissingError(error)) return null;
        console.warn('fetchAssistantState warning:', error);
        return null;
      }
      if (!data || !data.state || typeof data.state !== 'object') return null;
      return {
        state: data.state,
        updatedAt: data.updated_at || null
      };
    } catch (e) {
      console.warn('fetchAssistantState error:', e);
      return null;
    }
  },

  /**
   * Writes the signed-in user's private assistant state (owner-only RLS).
   * Fails silently to localStorage fallback if user_assistant_state.sql has not been run yet.
   */
  async upsertAssistantState(stateObj) {
    if (this.isLocalMode()) return false;
    const client = this.getClient();
    const user = await this.getUser();
    if (!client || !user || user.id === 'local_offline_user') return false;
    if (!stateObj || typeof stateObj !== 'object' || Array.isArray(stateObj)) return false;
    try {
      const { error } = await client
        .from('user_assistant_state')
        .upsert({
          owner_user_id: user.id,
          state: stateObj
        }, { onConflict: 'owner_user_id' });
      if (error) {
        if (this._isAssistantStateMissingError(error)) return false;
        console.warn('upsertAssistantState warning:', error);
        return false;
      }
      return true;
    } catch (e) {
      console.warn('upsertAssistantState error:', e);
      return false;
    }
  },

  /** Packs of a cloud campaign: [{ packId, name, version, ruleset, entries, updatedAt }]. Throws on a read error. */
  async fetchCampaignPacks(campaignId) {
    const client = this.getClient();
    if (!client || !campaignId) return [];
    let { data, error } = await client
      .from('campaign_packs')
      .select('pack_id, name, version, ruleset, entries, updated_at')
      .eq('campaign_id', campaignId)
      .order('pack_id', { ascending: true });
    if (error && this._isMissingColumnError(error, 'ruleset')) {
      const fb = await client
        .from('campaign_packs')
        .select('pack_id, name, version, entries, updated_at')
        .eq('campaign_id', campaignId)
        .order('pack_id', { ascending: true });
      data = fb.data;
      error = fb.error;
    }
    if (error) throw this._campaignPackError(error);
    return (data || []).map(r => ({
      packId: r.pack_id,
      name: r.name || r.pack_id,
      version: Number(r.version) || 1,
      ruleset: this._resolveRuleset({ ruleset: r.ruleset }, true) || 'dnd35',
      entries: Array.isArray(r.entries) ? r.entries : [],
      updatedAt: r.updated_at || null
    }));
  },

  /** DM only (RLS): inserts or replaces one pack of a cloud campaign. Throws on error. */
  async upsertCampaignPack(campaignId, pack) {
    const client = this.getClient();
    if (!client) throw this._campaignPackError('Supabase client is not available.');
    const packRs = this._assertActiveRuleset(pack, 'Campaign pack');
    const baseRow = {
      campaign_id: campaignId,
      pack_id: pack.packId,
      name: pack.name || pack.packId,
      version: Number(pack.version) || 1,
      entries: pack.entries || []
    };
    let { error } = await client
      .from('campaign_packs')
      .upsert(Object.assign({}, baseRow, { ruleset: packRs }), { onConflict: 'campaign_id,pack_id' });
    if (error && this._isMissingColumnError(error, 'ruleset')) {
      const fb = await client
        .from('campaign_packs')
        .upsert(baseRow, { onConflict: 'campaign_id,pack_id' });
      error = fb.error;
    }
    if (error) throw this._campaignPackError(error);
    return true;
  },

  /** DM only (RLS): removes one pack from a cloud campaign. Throws on error. */
  async deleteCampaignPack(campaignId, packId) {
    const client = this.getClient();
    if (!client) throw this._campaignPackError('Supabase client is not available.');
    const { error } = await client
      .from('campaign_packs')
      .delete()
      .eq('campaign_id', campaignId)
      .eq('pack_id', packId);
    if (error) throw this._campaignPackError(error);
    return true;
  },

  /** Calls handlePackChange() whenever a pack of the campaign is added, changed or removed (character sheet, phase 3). */
  subscribeCampaignPacks(campaignId, handlePackChange) {
    const client = this.getClient();
    if (!client || !campaignId) return null;
    const key = `packs_${campaignId}`;
    if (this._activeChannels[key]) this.unsubscribeCampaignPacks(campaignId);
    const notify = () => { if (typeof handlePackChange === 'function') handlePackChange(); };
    // Supabase Realtime does not apply filters to DELETE events, so a filtered '*' listener never sees the DM
    // removing a pack. DELETE is heard unfiltered; the handler re-fetches this campaign's packs (RLS-checked),
    // so a delete in another campaign only costs one extra fetch.
    const channel = client.channel(`campaign_packs_${campaignId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'campaign_packs', filter: `campaign_id=eq.${campaignId}` }, notify)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'campaign_packs', filter: `campaign_id=eq.${campaignId}` }, notify)
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'campaign_packs' }, notify)
      .subscribe();
    this._activeChannels[key] = channel;
    return channel;
  },

  unsubscribeCampaignPacks(campaignId) {
    const key = `packs_${campaignId}`;
    const channel = this._activeChannels[key];
    if (!channel) return;
    const client = this.getClient();
    if (client) client.removeChannel(channel);
    delete this._activeChannels[key];
  },

  _isMissingRelationError(err) {
    const code = String(err?.code || '');
    const msg = String(err?.message || '');
    return code === 'PGRST205' || code === '42P01' || code === '42703' ||
      /(does not exist|schema cache|Could not find the table)/i.test(msg);
  },

  _isValidCloudPackStoragePath(storagePath) {
    const s = String(storagePath || '').trim();
    if (!s || s.includes('..') || s.includes('\\')) return false;
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[a-z0-9][a-z0-9-]{0,127}\.json\.gz$/i.test(s);
  },

  _normalizeCloudPackId(rawId) {
    let s = String(rawId || '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 128).replace(/-+$/g, '');
    if (!s) return '';
    if (!/^[a-z0-9]/.test(s)) s = `pack-${s}`.slice(0, 128);
    return /^[a-z0-9][a-z0-9-]{0,127}$/.test(s) ? s : '';
  },

  async _gzipTextToBlob(text) {
    const rawStr = String(text || '');
    if (typeof CompressionStream === 'function' && typeof Blob !== 'undefined' && typeof Response !== 'undefined') {
      try {
        const srcBlob = new Blob([rawStr], { type: 'application/json' });
        const gzStream = srcBlob.stream().pipeThrough(new CompressionStream('gzip'));
        const ab = await new Response(gzStream).arrayBuffer();
        return { blob: new Blob([ab], { type: 'application/gzip' }), contentType: 'application/gzip' };
      } catch (e) {
        console.warn('Cloud rule pack gzip fallback:', e);
      }
    }
    return { blob: new Blob([rawStr], { type: 'application/json' }), contentType: 'application/json' };
  },

  async _gunzipBlobToText(blob) {
    if (!blob) return '';
    const buf = typeof blob.arrayBuffer === 'function' ? await blob.arrayBuffer() : blob;
    const bytes = new Uint8Array(buf);
    const isGzip = bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
    if (isGzip) {
      if (typeof DecompressionStream !== 'function' || typeof Blob === 'undefined' || typeof Response === 'undefined') {
        throw new Error('This browser cannot decompress gzipped cloud rule packs (DecompressionStream unavailable).');
      }
      const ds = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      const outBuf = await new Response(ds).arrayBuffer();
      return new TextDecoder('utf-8').decode(outBuf);
    }
    return new TextDecoder('utf-8').decode(bytes);
  },

  /** Checks whether the signed-in user is allowlisted to upload private cloud rule packs. */
  async checkCloudPackUploadAllowed() {
    if (this.isLocalMode()) return { allowed: false, maxBytes: 0, missingTable: false };
    const client = this.getClient();
    const user = await this.getUser();
    if (!client || !user || user.id === 'local_offline_user') {
      return { allowed: false, maxBytes: 0, missingTable: false };
    }
    try {
      const { data, error } = await client
        .from('cloud_pack_allowlist')
        .select('user_id, max_bytes')
        .eq('user_id', user.id)
        .maybeSingle();
      if (error) {
        if (this._isMissingRelationError(error)) return { allowed: false, maxBytes: 0, missingTable: true };
        console.warn('checkCloudPackUploadAllowed warning:', error);
        return { allowed: false, maxBytes: 0, missingTable: false };
      }
      if (!data) return { allowed: false, maxBytes: 0, missingTable: false };
      return { allowed: true, maxBytes: Number(data.max_bytes) || 52428800, missingTable: false };
    } catch (e) {
      console.warn('checkCloudPackUploadAllowed error:', e);
      return { allowed: false, maxBytes: 0, missingTable: false };
    }
  },

  /** Lists all cloud campaigns the user belongs to (both DM-owned and player-joined), deduplicated by id. */
  async fetchAllMyCampaigns() {
    if (this.isLocalMode()) return [];
    const client = this.getClient();
    const user = await this.getUser();
    if (!client || !user || user.id === 'local_offline_user') return [];
    const byId = new Map();
    try {
      let [dmRes, memRes] = await Promise.all([
        client.from('campaigns').select('id, name, ruleset').eq('dm_user_id', user.id),
        client.from('campaign_members').select('campaign_id').eq('user_id', user.id)
      ]);
      if (dmRes.error && this._isMissingColumnError(dmRes.error, 'ruleset')) {
        dmRes = await client.from('campaigns').select('id, name').eq('dm_user_id', user.id);
      }
      if (dmRes.error) console.warn('fetchAllMyCampaigns dm query warning:', dmRes.error);
      if (memRes.error) console.warn('fetchAllMyCampaigns member query warning:', memRes.error);
      if (!dmRes.error && Array.isArray(dmRes.data)) {
        dmRes.data.forEach((c) => {
          if (c && c.id) byId.set(c.id, { id: c.id, name: c.name || 'Campaign', role: 'dm', ruleset: this._resolveRuleset(c, true) || 'dnd35' });
        });
      }
      const memberIds = (!memRes.error && Array.isArray(memRes.data))
        ? Array.from(new Set(memRes.data.map(m => m && m.campaign_id).filter(cid => cid && !byId.has(cid))))
        : [];
      if (memberIds.length > 0) {
        let { data: campRows, error: campErr } = await client
          .from('campaigns')
          .select('id, name, ruleset')
          .in('id', memberIds);
        if (campErr && this._isMissingColumnError(campErr, 'ruleset')) {
          const fb = await client.from('campaigns').select('id, name').in('id', memberIds);
          campRows = fb.data;
          campErr = fb.error;
        }
        if (campErr) console.warn('fetchAllMyCampaigns member campaigns warning:', campErr);
        if (!campErr && Array.isArray(campRows)) {
          campRows.forEach((c) => {
            if (c && c.id && !byId.has(c.id)) {
              byId.set(c.id, { id: c.id, name: c.name || 'Campaign', role: 'player', ruleset: this._resolveRuleset(c, true) || 'dnd35' });
            }
          });
        }
        memberIds.forEach((cid) => {
          if (!byId.has(cid)) {
            byId.set(cid, { id: cid, name: 'Campaign', role: 'player', ruleset: null, rulesetUnknown: true });
          }
        });
      }
    } catch (e) {
      console.warn('fetchAllMyCampaigns error:', e);
    }
    return Array.from(byId.values()).sort((a, b) => String(a.name).localeCompare(String(b.name)));
  },

  /** Lists all private & campaign-shared cloud rule pack metadata visible to the signed-in user via RLS. */
  async fetchCloudRulePacks() {
    if (this.isLocalMode()) {
      return { ok: false, packs: [], userId: null, missingTable: false, error: 'Local mode active' };
    }
    const client = this.getClient();
    const user = await this.getUser();
    if (!client || !user || user.id === 'local_offline_user') {
      return { ok: false, packs: [], userId: null, missingTable: false, error: 'Not signed in' };
    }
    try {
      const { data, error } = await client
        .from('user_rule_packs')
        .select('id, owner_user_id, pack_id, name, version, ruleset, license, entry_count, book_counts, content_hash, storage_path, byte_size, share_mode, shared_campaign_ids, updated_at')
        .order('name', { ascending: true });
      if (error) {
        if (this._isMissingRelationError(error)) {
          return { ok: false, packs: [], userId: user.id, missingTable: true, error: null };
        }
        throw error;
      }
      const packs = (Array.isArray(data) ? data : []).map((r) => ({
        id: r.id,
        ownerUserId: r.owner_user_id,
        packId: r.pack_id,
        name: r.name || r.pack_id,
        version: Number(r.version) || 1,
        ruleset: r.ruleset || 'dnd35',
        license: r.license || 'Private',
        entryCount: Number(r.entry_count) || 0,
        bookCounts: r.book_counts && typeof r.book_counts === 'object' ? r.book_counts : {},
        contentHash: r.content_hash || '',
        storagePath: r.storage_path || '',
        byteSize: Number(r.byte_size) || 0,
        shareMode: r.share_mode === 'campaigns' ? 'campaigns' : 'private',
        sharedCampaignIds: Array.isArray(r.shared_campaign_ids) ? r.shared_campaign_ids.slice() : [],
        updatedAt: r.updated_at || '',
        isOwner: r.owner_user_id === user.id
      }));
      return { ok: true, packs, userId: user.id, missingTable: false, error: null };
    } catch (e) {
      console.warn('fetchCloudRulePacks warning:', e);
      return { ok: false, packs: [], userId: user.id, missingTable: false, error: e.message || String(e) };
    }
  },

  /** Uploads a gzipped V3 pack envelope to private Storage and upserts owner metadata in user_rule_packs. */
  async uploadCloudRulePack(packEnvelope, opts = {}) {
    if (this.isLocalMode()) throw new Error('Sign in with Google to upload cloud rule packs.');
    const client = this.getClient();
    const user = await this.getUser();
    if (!client || !user || user.id === 'local_offline_user') {
      throw new Error('Sign in with Google to upload cloud rule packs.');
    }
    const perm = await this.checkCloudPackUploadAllowed();
    if (!perm.allowed) {
      throw new Error(perm.missingTable
        ? 'Cloud rule pack schema is not configured in Supabase yet.'
        : 'Cloud pack upload is restricted to allowlisted accounts; your pack remains stored locally.');
    }
    const meta = (packEnvelope && packEnvelope.pack) || {};
    const packId = this._normalizeCloudPackId(meta.id || opts.packId || '');
    if (!packId) throw new Error('Pack ID is missing or invalid.');
    const packRs = this._assertActiveRuleset(meta, 'Rule pack');
    const entries = Array.isArray(packEnvelope && packEnvelope.entries) ? packEnvelope.entries : [];
    const jsonText = JSON.stringify(packEnvelope);
    const { blob, contentType } = await this._gzipTextToBlob(jsonText);
    if (blob.size > perm.maxBytes) {
      throw new Error(`Compressed pack (${Math.ceil(blob.size / 1024)} KB) exceeds allowed cloud quota.`);
    }
    const storagePath = `${user.id}/${packId}.json.gz`;
    if (!this._isValidCloudPackStoragePath(storagePath)) {
      throw new Error('Invalid cloud storage path.');
    }
    const { data: existingRow } = await client
      .from('user_rule_packs')
      .select('id')
      .eq('owner_user_id', user.id)
      .eq('pack_id', packId)
      .maybeSingle();

    const { error: upErr } = await client.storage
      .from('rule-packs')
      .upload(storagePath, blob, { upsert: true, contentType });
    if (upErr) throw upErr;

    const cleanIds = Array.isArray(opts.sharedCampaignIds)
      ? Array.from(new Set(opts.sharedCampaignIds.map(x => String(x || '').trim()).filter(Boolean)))
      : [];
    const shareMode = (opts.shareMode === 'campaigns' && cleanIds.length > 0) ? 'campaigns' : 'private';
    const row = {
      owner_user_id: user.id,
      pack_id: packId,
      name: String(meta.name || packId).slice(0, 200),
      version: Math.max(1, Number(meta.version) || 1),
      ruleset: packRs,
      license: String(meta.license || 'Private').slice(0, 64),
      entry_count: entries.length,
      book_counts: meta.bookCounts && typeof meta.bookCounts === 'object' ? meta.bookCounts : {},
      content_hash: String(meta.contentHash || '').slice(0, 128),
      storage_path: storagePath,
      byte_size: blob.size,
      share_mode: shareMode,
      shared_campaign_ids: shareMode === 'campaigns' ? cleanIds : []
    };
    const { data, error: dbErr } = await client
      .from('user_rule_packs')
      .upsert(row, { onConflict: 'owner_user_id,pack_id' })
      .select('id, owner_user_id, pack_id, name, version, ruleset, license, entry_count, book_counts, content_hash, storage_path, byte_size, share_mode, shared_campaign_ids, updated_at')
      .single();
    if (dbErr) {
      if (!existingRow) {
        try {
          await client.storage.from('rule-packs').remove([storagePath]);
        } catch (rmErr) {
          console.warn('Rollback storage remove warning:', rmErr);
        }
      }
      throw dbErr;
    }
    return {
      id: data.id,
      ownerUserId: data.owner_user_id,
      packId: data.pack_id,
      name: data.name || data.pack_id,
      version: Number(data.version) || 1,
      ruleset: data.ruleset || 'dnd35',
      license: data.license || 'Private',
      entryCount: Number(data.entry_count) || 0,
      bookCounts: data.book_counts || {},
      contentHash: data.content_hash || '',
      storagePath: data.storage_path || storagePath,
      byteSize: Number(data.byte_size) || blob.size,
      shareMode: data.share_mode === 'campaigns' ? 'campaigns' : 'private',
      sharedCampaignIds: Array.isArray(data.shared_campaign_ids) ? data.shared_campaign_ids.slice() : [],
      updatedAt: data.updated_at || '',
      isOwner: true
    };
  },

  /** Updates sharing mode and allowed campaign IDs for an owner's cloud rule pack without re-uploading. */
  async updateCloudRulePackSharing(packId, { shareMode, sharedCampaignIds } = {}) {
    if (this.isLocalMode()) throw new Error('Sign in required.');
    const client = this.getClient();
    const user = await this.getUser();
    if (!client || !user || user.id === 'local_offline_user') throw new Error('Sign in required.');
    const cleanIds = Array.isArray(sharedCampaignIds)
      ? Array.from(new Set(sharedCampaignIds.map(x => String(x || '').trim()).filter(Boolean)))
      : [];
    const cleanMode = (shareMode === 'campaigns' && cleanIds.length > 0) ? 'campaigns' : 'private';
    const { data, error } = await client
      .from('user_rule_packs')
      .update({ share_mode: cleanMode, shared_campaign_ids: cleanMode === 'campaigns' ? cleanIds : [] })
      .eq('owner_user_id', user.id)
      .eq('pack_id', String(packId || '').trim())
      .select('pack_id, share_mode, shared_campaign_ids, updated_at')
      .single();
    if (error) throw error;
    return {
      packId: data.pack_id,
      shareMode: data.share_mode === 'campaigns' ? 'campaigns' : 'private',
      sharedCampaignIds: Array.isArray(data.shared_campaign_ids) ? data.shared_campaign_ids.slice() : [],
      updatedAt: data.updated_at || ''
    };
  },

  /** Downloads and gunzips a private/shared rule pack JSON envelope from Supabase Storage. */
  async downloadCloudRulePackBlob(storagePath) {
    if (this.isLocalMode()) throw new Error('Sign in required.');
    const client = this.getClient();
    if (!client || !this._isValidCloudPackStoragePath(storagePath)) {
      throw new Error('Invalid cloud rule pack storage path.');
    }
    const { data, error } = await client.storage.from('rule-packs').download(storagePath);
    if (error) throw error;
    const text = await this._gunzipBlobToText(data);
    return JSON.parse(text);
  },

  /** Removes a cloud rule pack row and its gzipped Storage object for the signed-in owner. */
  async deleteCloudRulePack(packId, storagePath) {
    if (this.isLocalMode()) throw new Error('Sign in required.');
    const client = this.getClient();
    const user = await this.getUser();
    if (!client || !user || user.id === 'local_offline_user') throw new Error('Sign in required.');
    const cleanPackId = String(packId || '').trim();
    const targetPath = this._isValidCloudPackStoragePath(storagePath)
      ? storagePath
      : `${user.id}/${this._normalizeCloudPackId(cleanPackId) || cleanPackId}.json.gz`;
    const { error: dbErr } = await client
      .from('user_rule_packs')
      .delete()
      .eq('owner_user_id', user.id)
      .eq('pack_id', cleanPackId);
    if (dbErr) throw dbErr;
    if (this._isValidCloudPackStoragePath(targetPath)) {
      const { error: stErr } = await client.storage.from('rule-packs').remove([targetPath]);
      if (stErr) console.warn('Storage deleteCloudRulePack warning:', stErr);
    }
    return true;
  },

  /**
   * DM Yetkisi: Oyuncunun canını doğrudan ve anında bulutta günceller
   */
  async updateCharacterHpAsDm(characterId, currentHp, tempHp = 0) {
    const client = this.getClient();
    if (!client || !characterId) return false;

    const now = Date.now();
    const { error } = await client
      .from('characters')
      .update({
        current_hp: Number(currentHp),
        temp_hp: Number(tempHp),
        last_dm_hp_update_ts: now,
        updated_at: new Date().toISOString()
      })
      .eq('id', characterId);

    if (error) {
      console.error('updateCharacterHpAsDm error:', error);
      this._recordSyncError('Hit Points update', error);
      return false;
    }
    return true;
  },

  /** Keeps the last cloud write error so the sync status window can show it. */
  _recordSyncError(where, error) {
    const e = error || {};
    this._lastSyncError = {
      at: Date.now(),
      where: String(where || 'Cloud sync'),
      message: String(e.message || e.error_description || e || 'Unknown error'),
      code: e.code ? String(e.code) : '',
      details: e.details ? String(e.details) : (e.hint ? String(e.hint) : '')
    };
  },

  /**
   * Oturum Açmış Kullanıcının Karakterini Otomatik Buluta Yedekler (Upsert)
   * Kampanyaya bağlı olmasa bile Google hesabı altında kalıcı olarak saklanır.
   */
  async upsertUserCharacter(characterData) {
    if (this.isLocalMode() || !characterData) return null;
    const user = await this.getUser();
    if (!user || user.id === 'local_offline_user') return null;

    const client = this.getClient();
    if (!client) return null;

    const charId = characterData.id || characterData._hubId || `char_${Date.now()}`;
    characterData.id = charId;
    characterData._hubId = charId;
    const nowIso = new Date().toISOString();
    characterData.lastModified = nowIso;
    characterData._cloudUpdatedAt = nowIso;
    const curHp = characterData.hp?.current ?? characterData.hp?.max ?? 10;
    const tmpHp = characterData.hp?.temp ?? 0;

    const reg = (typeof window !== 'undefined' && window.RulesetRegistry) ? window.RulesetRegistry : (typeof globalThis !== 'undefined' ? globalThis.RulesetRegistry : null);
    const charRs = this._resolveRuleset(characterData, true);
    if (!charRs || (reg && typeof reg.isActive === 'function' && !reg.isActive(charRs))) {
      console.warn('upsertUserCharacter blocked unsupported/inactive ruleset:', characterData?.ruleset);
      return null;
    }
    characterData.ruleset = charRs;

    const cleanFullData = Object.assign({}, characterData);
    delete cleanFullData._dirtySinceCloudSync;
    delete cleanFullData._cloudSyncRev;

    const row = {
      id: charId,
      owner_user_id: user.id,
      campaign_id: characterData.cloudCampaignId || null,
      name: characterData.name || 'Unnamed Hero',
      is_npc: !!characterData.isNpc,
      full_data: cleanFullData,
      current_hp: curHp,
      temp_hp: tmpHp,
      last_player_update_ts: Date.now(),
      updated_at: nowIso
    };

    this.updateSyncStatusPill('syncing');

    let { data, error } = await client
      .from('characters')
      .upsert(Object.assign({}, row, { ruleset: charRs }), { onConflict: 'id' })
      .select()
      .maybeSingle();

    if (error && this._isMissingColumnError(error, 'ruleset')) {
      const fb = await client
        .from('characters')
        .upsert(row, { onConflict: 'id' })
        .select()
        .maybeSingle();
      data = fb.data;
      error = fb.error;
    }

    if (error) {
      console.warn('upsertUserCharacter warning:', error);
      this._recordSyncError('Character save', error);
      this.updateSyncStatusPill('error');
      return null;
    }
    this.updateSyncStatusPill('cloud_synced');
    return data;
  },

  /**
   * Oturum açmış kullanıcının karakterini Supabase veritabanından kalıcı olarak siler
   */
  async deleteCharacter(characterId) {
    if (this.isLocalMode() || !characterId) return false;
    const user = await this.getUser();
    if (!user || user.id === 'local_offline_user') return false;

    const client = this.getClient();
    if (!client) return false;

    const { error } = await client
      .from('characters')
      .delete()
      .eq('id', characterId)
      .eq('owner_user_id', user.id);

    if (error) {
      console.warn('deleteCharacter cloud error:', error);
      return false;
    }
    await this.recordTombstone(characterId);
    return true;
  },

  /**
   * Silinen karakter mezar taşlarını (Tombstone) Supabase user_metadata ve yerel depolamadan çeker
   */
  async fetchTombstones() {
    const local = this.getLocalTombstones();
    if (this.isLocalMode()) return local;

    try {
      const client = this.getClient();
      if (!client) return local;

      const user = await this.getUser();
      if (!user || user.id === 'local_offline_user') return local;

      const cloudList = Array.isArray(user.user_metadata?.deleted_character_ids)
        ? user.user_metadata.deleted_character_ids
        : [];

      const merged = Array.from(new Set([...cloudList, ...local]));
      this.saveLocalTombstones(merged);
      return merged;
    } catch (e) {
      console.warn('fetchTombstones warning:', e);
      return local;
    }
  },

  /**
   * Bir karakter silindiğinde hem yerel hem de bulut user_metadata'ya mezar taşı bırakır
   */
  async recordTombstone(characterId) {
    if (!characterId) return;
    const cleanId = String(characterId).trim();

    // 1. Yerel Mezar Taşı Kaydı
    const local = this.getLocalTombstones();
    if (!local.includes(cleanId)) {
      local.push(cleanId);
      if (local.length > 300) local.shift();
      this.saveLocalTombstones(local);
    }

    if (this.isLocalMode()) return;

    try {
      const client = this.getClient();
      if (!client) return;

      const user = await this.getUser();
      if (!user || user.id === 'local_offline_user') return;

      const currentList = Array.isArray(user.user_metadata?.deleted_character_ids)
        ? user.user_metadata.deleted_character_ids
        : [];

      if (!currentList.includes(cleanId)) {
        currentList.push(cleanId);
        if (currentList.length > 300) currentList.shift();

        await client.auth.updateUser({
          data: {
            deleted_character_ids: currentList
          }
        });
      }
    } catch (e) {
      console.warn('recordTombstone cloud warning:', e);
    }
  },

  getLocalTombstones() {
    try {
      const raw = localStorage.getItem('dnd35_tombstones');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) { if (typeof reportError === 'function') reportError('Local tombstones read', e); }
    return [];
  },

  saveLocalTombstones(list) {
    try {
      localStorage.setItem('dnd35_tombstones', JSON.stringify(list || []));
    } catch (e) {}
  },

  /**
   * Oturum açmış kullanıcının sahip olduğu bir kampanyayı Supabase veritabanından kalıcı olarak siler
   */
  async deleteCampaign(campaignId) {
    if (this.isLocalMode() || !campaignId) return false;
    const user = await this.getUser();
    if (!user || user.id === 'local_offline_user') return false;

    const client = this.getClient();
    if (!client) return false;

    // Kampanyayı sil (dm_user_id kontrolü ile güvenli silme)
    const { error } = await client
      .from('campaigns')
      .delete()
      .eq('id', campaignId)
      .eq('dm_user_id', user.id);

    if (error) {
      console.warn('deleteCampaign cloud error:', error);
      return false;
    }

    // Aktif Realtime kanalı varsa kapat
    if (this._activeChannels && this._activeChannels[campaignId]) {
      this.unsubscribeCampaignRealtime(campaignId);
    }

    return true;
  },

  /**
   * Lightweight metadata fetch for delta cloud sync (avoids downloading megabytes of unchanged full_data JSONB on every Hub boot)
   */
  async fetchUserCharacterMeta() {
    if (this.isLocalMode()) return [];
    const user = await this.getUser();
    if (!user || user.id === 'local_offline_user') return [];

    const client = this.getClient();
    if (!client) return null;

    let { data, error } = await client
      .from('characters')
      .select('id, owner_user_id, campaign_id, name, is_npc, ruleset, current_hp, temp_hp, last_dm_hp_update_ts, updated_at')
      .eq('owner_user_id', user.id)
      .order('updated_at', { ascending: false });

    if (error && this._isMissingColumnError(error, 'ruleset')) {
      const fb = await client
        .from('characters')
        .select('id, owner_user_id, campaign_id, name, is_npc, current_hp, temp_hp, last_dm_hp_update_ts, updated_at')
        .eq('owner_user_id', user.id)
        .order('updated_at', { ascending: false });
      data = fb.data;
      error = fb.error;
    }

    if (error) {
      console.warn('fetchUserCharacterMeta error:', error);
      return null;
    }
    return data || [];
  },

  /**
   * Fetches full character rows only for the requested character IDs (delta cloud sync companion)
   */
  async fetchUserCharactersByIds(ids) {
    if (this.isLocalMode() || !Array.isArray(ids) || ids.length === 0) return [];
    const user = await this.getUser();
    if (!user || user.id === 'local_offline_user') return [];

    const client = this.getClient();
    if (!client) return [];

    const { data, error } = await client
      .from('characters')
      .select('*')
      .eq('owner_user_id', user.id)
      .in('id', ids);

    if (error) {
      console.warn('fetchUserCharactersByIds error:', error);
      return [];
    }
    return data || [];
  },

  /**
   * Lightweight single-character metadata check for Sheet delta sync (avoids downloading all characters)
   */
  async fetchUserCharacterMetaById(charId) {
    if (this.isLocalMode() || !charId) return { ok: true, row: null };
    const user = await this.getUser();
    if (!user || user.id === 'local_offline_user') return { ok: false, error: 'Not signed in' };

    const client = this.getClient();
    if (!client) return { ok: false, error: 'Client unavailable' };

    let { data, error } = await client
      .from('characters')
      .select('id, owner_user_id, campaign_id, name, is_npc, ruleset, current_hp, temp_hp, last_dm_hp_update_ts, updated_at')
      .eq('owner_user_id', user.id)
      .eq('id', charId)
      .maybeSingle();

    if (error && this._isMissingColumnError(error, 'ruleset')) {
      const fb = await client
        .from('characters')
        .select('id, owner_user_id, campaign_id, name, is_npc, current_hp, temp_hp, last_dm_hp_update_ts, updated_at')
        .eq('owner_user_id', user.id)
        .eq('id', charId)
        .maybeSingle();
      data = fb.data;
      error = fb.error;
    }

    if (error) {
      console.warn('fetchUserCharacterMetaById error:', error);
      this._recordSyncError('Character check', error);
      return { ok: false, error };
    }
    return { ok: true, row: data || null };
  },

  /**
   * Fetches one full character row by ID for Sheet delta sync
   */
  async fetchUserCharacterById(charId) {
    if (this.isLocalMode() || !charId) return { ok: true, row: null };
    const user = await this.getUser();
    if (!user || user.id === 'local_offline_user') return { ok: false, error: 'Not signed in' };

    const client = this.getClient();
    if (!client) return { ok: false, error: 'Client unavailable' };

    const { data, error } = await client
      .from('characters')
      .select('*')
      .eq('owner_user_id', user.id)
      .eq('id', charId)
      .maybeSingle();

    if (error) {
      console.warn('fetchUserCharacterById error:', error);
      this._recordSyncError('Character fetch', error);
      return { ok: false, error };
    }
    return { ok: true, row: data || null };
  },

  /**
   * Oturum açmış kullanıcının sahip olduğu tüm karakterleri çeker (Çoklu cihaz senkronizasyonu için)
   */
  async fetchUserCharacters() {
    if (this.isLocalMode()) return [];
    const user = await this.getUser();
    if (!user || user.id === 'local_offline_user') return [];

    const client = this.getClient();
    if (!client) return [];

    const { data, error } = await client
      .from('characters')
      .select('*')
      .eq('owner_user_id', user.id)
      .order('updated_at', { ascending: false });

    if (error) {
      console.warn('fetchUserCharacters error:', error);
      this._recordSyncError('Character list', error);
      return [];
    }
    return data || [];
  },

  /**
   * Oturum açmış kullanıcının DM'i olduğu tüm bulut kampanyalarını çeker
   */
  async fetchUserCampaigns() {
    if (this.isLocalMode()) return [];
    const user = await this.getUser();
    if (!user || user.id === 'local_offline_user') return [];

    const client = this.getClient();
    if (!client) return [];

    const { data, error } = await client
      .from('campaigns')
      .select('*')
      .eq('dm_user_id', user.id)
      .order('created_at', { ascending: false });

    if (error) {
      console.warn('fetchUserCampaigns error:', error);
      return [];
    }
    return data || [];
  },

  /**
   * Oyuncu Yetkisi: Kendi karakterinin tam verisini buluta kaydeder
   */
  async saveCharacterDataAsPlayer(characterId, fullData) {
    const client = this.getClient();
    if (!client || !characterId || !fullData) return false;

    const nowIso = new Date().toISOString();
    const reg = (typeof window !== 'undefined' && window.RulesetRegistry) ? window.RulesetRegistry : (typeof globalThis !== 'undefined' ? globalThis.RulesetRegistry : null);
    const charRs = this._resolveRuleset(fullData, true);
    if (!charRs || (reg && typeof reg.isActive === 'function' && !reg.isActive(charRs))) {
      console.warn('saveCharacterDataAsPlayer blocked unsupported/inactive ruleset:', fullData?.ruleset);
      return false;
    }
    fullData.ruleset = charRs;
    fullData.lastModified = nowIso;
    fullData._cloudUpdatedAt = nowIso;
    const curHp = fullData.hp?.current ?? 10;
    const tmpHp = fullData.hp?.temp ?? 0;

    const { error } = await client
      .from('characters')
      .update({
        name: fullData.name || 'Unnamed Hero',
        full_data: fullData,
        current_hp: curHp,
        temp_hp: tmpHp,
        last_player_update_ts: Date.now(),
        updated_at: nowIso
      })
      .eq('id', characterId);

    if (error) {
      console.error('saveCharacterDataAsPlayer error:', error);
      return false;
    }
    return true;
  },

  /**
   * DM'in yerel bir kampanyasını tek tıkla Supabase bulutuna taşır
   */
  async migrateLocalCampaignToCloud(localCampaign, localCharacters = []) {
    const user = await this.getUser();
    if (!user || this.isLocalMode()) {
      throw new Error('You must sign in with your Google account before migrating a campaign to the cloud.');
    }

    const campRs = this._assertActiveRuleset(localCampaign, 'Campaign');
    const cloudCamp = await this.createCloudCampaign({
      name: localCampaign.name || 'Unnamed Campaign',
      description: localCampaign.description || '',
      isDmMode: localCampaign.isDmMode !== false,
      ruleset: campRs
    });

    const client = this.getClient();

    // Yerel karakterleri / canavarları da buluta aktar (yalnızca aynı kural setindekileri)
    for (const char of localCharacters) {
      const fd = (char && char.fullData && typeof char.fullData === 'object') ? char.fullData : char;
      const charRs = this._resolveRuleset(fd, true);
      if (!charRs || charRs !== campRs) {
        console.warn(`migrateLocalCampaignToCloud skipped mismatched character "${char?.name || char?.id}":`, charRs, 'vs', campRs);
        continue;
      }
      if (fd && typeof fd === 'object') fd.ruleset = charRs;
      const cId = char.id || `char_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`;
      try {
        const baseInsert = {
          id: cId,
          owner_user_id: user.id,
          campaign_id: cloudCamp.id,
          name: char.name || 'Canavar/NPC',
          is_npc: char.isNpc !== false,
          full_data: fd,
          current_hp: char.hp?.current ?? 10,
          temp_hp: char.hp?.temp ?? 0,
          last_dm_hp_update_ts: Date.now()
        };
        const { error: insErr } = await client.from('characters').insert(Object.assign({}, baseInsert, { ruleset: charRs }));
        if (insErr && this._isMissingColumnError(insErr, 'ruleset')) {
          await client.from('characters').insert(baseInsert);
        }
      } catch (e) {
        console.warn('Error migrating character to cloud:', char.name, e);
      }
    }

    return cloudCamp;
  },

  /**
   * Realtime WebSocket Dinleyicisi
   * Kampanyadaki karakterlerin HP veya durum değişikliklerini canlı dinler
   */
  subscribeCampaignRealtime(campaignId, { onHpChange, onCharacterUpdate, onCharacterJoined, onCharacterLeft } = {}) {
    const client = this.getClient();
    if (!client || !campaignId) return null;

    // Varsa eski kanalı kapat
    if (this._activeChannels[campaignId]) {
      this.unsubscribeCampaignRealtime(campaignId);
    }

    const channelName = `campaign_sync_${campaignId}`;
    const channel = client.channel(channelName);

    channel
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'characters',
          filter: `campaign_id=eq.${campaignId}`
        },
        (payload) => {
          const { eventType, new: newRow, old: oldRow } = payload;

          if (eventType === 'UPDATE' && newRow) {
            // HP Değişimi kontrolü
            if (oldRow && (oldRow.current_hp !== newRow.current_hp || oldRow.temp_hp !== newRow.temp_hp)) {
              if (typeof onHpChange === 'function') {
                onHpChange({
                  characterId: newRow.id,
                  currentHp: newRow.current_hp,
                  tempHp: newRow.temp_hp,
                  lastDmHpUpdateTs: newRow.last_dm_hp_update_ts,
                  isDmUpdate: newRow.last_dm_hp_update_ts > (oldRow.last_dm_hp_update_ts || 0)
                });
              }
            }

            // Genel karakter güncellemesi
            if (typeof onCharacterUpdate === 'function') {
              onCharacterUpdate(newRow);
            }
          } else if (eventType === 'INSERT' && newRow) {
            if (typeof onCharacterJoined === 'function') {
              onCharacterJoined(newRow);
            }
          } else if (eventType === 'DELETE' && oldRow) {
            if (typeof onCharacterLeft === 'function') {
              onCharacterLeft(oldRow);
            }
          }
        }
      )
      .subscribe((status) => {
        console.log(`Supabase Realtime [${channelName}] status:`, status);
      });

    this._activeChannels[campaignId] = channel;
    return channel;
  },

  unsubscribeCampaignRealtime(campaignId) {
    const channel = this._activeChannels[campaignId];
    if (channel) {
      const client = this.getClient();
      if (client) {
        client.removeChannel(channel);
      }
      delete this._activeChannels[campaignId];
    }
  },

  /**
   * Kullanıcının kendi karakterlerini (bağımsız veya kampanyada fark etmeksizin) canlı dinler
   */
  subscribeUserCharactersRealtime(onCharacterChange) {
    if (this.isLocalMode()) return null;
    const client = this.getClient();
    if (!client) return null;

    const channelName = 'user_characters_sync_channel';
    if (this._activeChannels[channelName]) {
      this.unsubscribeCampaignRealtime(channelName);
    }

    const channel = client.channel(channelName);
    channel
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'characters'
        },
        (payload) => {
          if (typeof onCharacterChange === 'function') {
            onCharacterChange(payload);
          }
        }
      )
      .subscribe((status) => {
        console.log(`Supabase Realtime [${channelName}] status:`, status);
      });

    this._activeChannels[channelName] = channel;
    return channel;
  },

  // ===========================================================================
  // Live Campaign Fast Lane (Realtime Broadcast on private channels — ADR-043 & Sprint E2).
  // Topics: hp:user:<auth user id> (own devices), hp:campaign:<campaign id> (campaign members).
  // Policies: tools/supabase/hp_live_broadcast.sql (authorizes all broadcast events on these topics).
  // ===========================================================================
  _hpLive: { channels: {}, senderId: '', warned: false },
  _CAMPAIGN_LIVE_EVENTS: Object.freeze([
    'hp',
    'campaign_buff',
    'campaign_buff_ack',
    'campaign_buff_revoke',
    'campaign_round',
    'round_ack',
    'round_report',
    'roster_ping',
    'roster_here'
  ]),

  /** Random id for this tab, sent with every live event so a tab can ignore its own echo. */
  getHpLiveSenderId() {
    if (!this._hpLive.senderId) {
      this._hpLive.senderId = 'tab_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
    }
    return this._hpLive.senderId;
  },

  /** Resolves to 'hp:user:<auth user id>', or null in Local Mode / when signed out. */
  async getHpLiveUserTopic() {
    if (this.isLocalMode()) return null;
    const user = await this.getUser();
    if (!user || !user.id || user.id === 'local_offline_user') return null;
    return `hp:user:${user.id}`;
  },

  getHpLiveCampaignTopic(campaignId) {
    return campaignId ? `hp:campaign:${campaignId}` : null;
  },

  _warnHpLiveOnce(topic, reason, err) {
    if (this._hpLive.warned) return;
    this._hpLive.warned = true;
    const msg = `Live Campaign channel unavailable (${topic}: ${reason}); using the regular cloud save path.`;
    if (typeof reportError === 'function') {
      try { reportError('supabase_auth:joinCampaignLive', new Error(msg + (err && err.message ? ` ${err.message}` : ''))); return; } catch (e) { /* fall through */ }
    }
    console.warn(msg, err || '');
  },

  /**
   * Joins a private campaign/user live topic once (idempotent per topic) and binds a whitelist of
   * broadcast events. Subsequent calls on the same topic merge handlers without resubscribing.
   * Resolves to true when subscribed, false when unavailable.
   */
  joinCampaignLive(topic, handlersByEvent = {}) {
    if (!topic || this.isLocalMode()) return Promise.resolve(false);
    const channels = this._hpLive.channels;
    const existing = channels[topic];
    const validHandlers = {};
    this._CAMPAIGN_LIVE_EVENTS.forEach(evName => {
      if (typeof handlersByEvent[evName] === 'function') validHandlers[evName] = handlersByEvent[evName];
    });
    if (existing) {
      Object.assign(existing.handlers, validHandlers);
      return existing.ready;
    }
    const client = this.getClient();
    if (!client || typeof client.channel !== 'function') return Promise.resolve(false);

    const entry = { handlers: validHandlers, channel: null, subscribed: false, failed: false, ready: null };
    channels[topic] = entry;
    entry.ready = (async () => {
      try {
        if (client.realtime && typeof client.realtime.setAuth === 'function') await client.realtime.setAuth();
      } catch (authErr) { /* the join below reports the failure */ }
      if (entry.failed || channels[topic] !== entry) return false;
      return new Promise((resolve) => {
        let settled = false;
        const settle = (ok, reason, err) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          if (!ok) {
            entry.failed = true;
            entry.subscribed = false;
            this._warnHpLiveOnce(topic, reason, err);
            try { client.removeChannel(entry.channel); } catch (e) { /* already closed */ }
          }
          resolve(ok);
        };
        const timer = setTimeout(() => settle(false, 'TIMED_OUT'), 10000);
        try {
          const channel = client.channel(topic, { config: { private: true, broadcast: { self: false } } });
          entry.channel = channel;
          const eventsToBind = String(topic).startsWith('hp:campaign:')
            ? this._CAMPAIGN_LIVE_EVENTS
            : ['hp', 'campaign_round', 'round_ack', 'round_report'];
          eventsToBind.forEach(evName => {
            channel.on('broadcast', { event: evName }, (msg) => {
              const p = msg && msg.payload;
              if (!p || typeof p !== 'object' || p.senderId === this.getHpLiveSenderId()) return;
              const fn = entry.handlers[evName];
              if (typeof fn !== 'function') return;
              try { fn(p, topic, evName); } catch (hErr) { console.warn(`Live Campaign (${evName}) handler error:`, hErr); }
            });
          });
          channel.subscribe((status, err) => {
            if (status === 'SUBSCRIBED') {
              entry.subscribed = true;
              settle(true);
            } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
              entry.subscribed = false;
              settle(false, status, err);
            }
          });
        } catch (subErr) {
          settle(false, 'SUBSCRIBE_FAILED', subErr);
        }
      });
    })();
    return entry.ready;
  },

  /**
   * Sends a whitelisted broadcast event on a joined topic.
   * Returns 'sent' | 'queued' | 'offline'.
   */
  sendCampaignEvent(topic, event, payload) {
    if (!topic || !payload || !this._CAMPAIGN_LIVE_EVENTS.includes(event)) return 'offline';
    const entry = this._hpLive.channels[topic];
    if (!entry || entry.failed) return 'offline';
    const body = Object.assign({}, payload, { senderId: this.getHpLiveSenderId() });
    const doSend = () => {
      if (!entry.subscribed || !entry.channel) return false;
      try {
        const res = entry.channel.send({ type: 'broadcast', event, payload: body });
        if (res && typeof res.catch === 'function') res.catch(() => {});
      } catch (e) {
        return false;
      }
      return true;
    };
    if (entry.subscribed) return doSend() ? 'sent' : 'offline';
    if (entry.ready && typeof entry.ready.then === 'function') {
      entry.ready.then(ok => { if (ok) doSend(); }, () => {});
      return 'queued';
    }
    return 'offline';
  },

  /** Backward-compatible thin wrapper for Live Hit Points (keeps hub.html untouched). */
  joinHpLive(topic, onEvent) {
    return this.joinCampaignLive(topic, typeof onEvent === 'function' ? { hp: onEvent } : {});
  },

  leaveHpLive(topic) {
    const entry = topic && this._hpLive.channels[topic];
    if (!entry) return;
    delete this._hpLive.channels[topic];
    entry.failed = true;
    entry.subscribed = false;
    const client = this.getClient();
    if (client && entry.channel) {
      try { client.removeChannel(entry.channel); } catch (e) { /* already closed */ }
    }
  },

  /** Backward-compatible thin wrapper for Live Hit Points broadcast. */
  sendHpLive(topic, payload) {
    return this.sendCampaignEvent(topic, 'hp', payload) !== 'offline';
  }
};

window.SupabaseAuth = SupabaseAuth;

(function registerAuthActions() {
  const handleSignOut = () => SupabaseAuth.signOut();
  const handleCloseSyncModal = () => document.getElementById('cloud-sync-management-modal')?.remove();

  if (window.Actions && typeof window.Actions.register === 'function') {
    const actionsApi = window.Actions;
    actionsApi.register('auth:sign-out', handleSignOut);
    actionsApi.register('auth:close-sync-modal', handleCloseSyncModal);
  } else if (typeof document !== 'undefined') {
    document.addEventListener('click', (e) => {
      const btn = e.target?.closest?.('[data-action]');
      if (!btn || btn.disabled) return;
      const act = btn.dataset.action;
      if (act === 'auth:sign-out') handleSignOut();
      else if (act === 'auth:close-sync-modal') handleCloseSyncModal();
    });
  }
})();
