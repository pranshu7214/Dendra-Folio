/**
 * Dendra Folio — Central Supabase Client & Authentication Core
 * 
 * Provides centralized Supabase v2 client initialization, session persistence,
 * redirect safety validation, and cross-page authentication helpers.
 */

(function () {
  'use strict';

  // --- Project Configuration ---
  const SUPABASE_URL = 'https://riixivxhiphfgzaklcmk.supabase.co';
  const SUPABASE_ANON_KEY = 'sb_publishable_88M6ds5KX79JBuKFvpNblA_a_CP6sci';

  // Allowed redirect origins (Production, Localhost, Current Origin)
  const ALLOWED_ORIGINS = [
    'https://dendrafolio.com',
    'https://www.dendrafolio.com',
    'http://localhost',
    'http://127.0.0.1'
  ];

  let clientInstance = null;

  /**
   * Initialize Supabase client using official v2 CDN library.
   */
  function initClient() {
    if (clientInstance) return clientInstance;

    if (!window.supabase || typeof window.supabase.createClient !== 'function') {
      console.warn('[Dendra Folio Auth] Supabase CDN library is not yet loaded.');
      return null;
    }

    try {
      clientInstance = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
          storage: window.localStorage
        }
      });
      return clientInstance;
    } catch (err) {
      console.error('[Dendra Folio Auth] Failed to initialize Supabase client:', err.message);
      return null;
    }
  }

  // Attempt eager initialization if library is already present
  initClient();

  /**
   * Determine whether the current application context is running on an approved local development origin.
   *
   * @returns {boolean}
   */
  function isCurrentOriginLocal() {
    if (typeof window === 'undefined' || !window.location) return false;
    const hostname = window.location.hostname;
    return hostname === 'localhost' || hostname === '127.0.0.1';
  }

  /**
   * Validate redirect destination to prevent open-redirect attacks.
   * - Localhost and 127.0.0.1 destinations are permitted only when the app is running on a local development origin.
   * - On production domains, all localhost and 127.0.0.1 destinations are strictly rejected.
   * - Only HTTP and HTTPS protocols are accepted for fully qualified URLs.
   * - Explicitly rejects backslashes (\, \\, /\) and encoded backslash variants (%5C, %5c, %255c).
   *
   * @param {string} url - Target URL string
   * @returns {boolean}
   */
  function isAllowedRedirect(url) {
    if (!url || typeof url !== 'string') return false;

    const trimmed = url.trim();
    if (!trimmed) return false;

    const lower = trimmed.toLowerCase();

    // Disallow dangerous URI schemes, protocol-relative paths, backslashes, and encoded backslash variants
    if (
      lower.startsWith('//') ||
      lower.startsWith('\\') ||
      lower.startsWith('/\\') ||
      lower.includes('\\') ||
      lower.includes('%5c') ||
      lower.startsWith('javascript:') ||
      lower.startsWith('data:') ||
      lower.startsWith('vbscript:') ||
      lower.startsWith('ftp:') ||
      lower.startsWith('file:')
    ) {
      return false;
    }

    // Iteratively decode to unwrap potential multi-layer percent-encoded backslashes (%255c, etc.)
    let decoded = lower;
    for (let i = 0; i < 3; i++) {
      try {
        const next = decodeURIComponent(decoded);
        if (next === decoded) break;
        decoded = next;
      } catch {
        break;
      }
    }

    if (
      decoded.startsWith('//') ||
      decoded.startsWith('\\') ||
      decoded.includes('\\') ||
      decoded.includes('%5c') ||
      decoded.startsWith('javascript:') ||
      decoded.startsWith('data:') ||
      decoded.startsWith('vbscript:') ||
      decoded.startsWith('ftp:') ||
      decoded.startsWith('file:')
    ) {
      return false;
    }

    // Relative paths on current site are permitted (must start with single / and contain no backslashes)
    if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
      return true;
    }

    // Fully qualified URLs must match current origin or allowed list
    try {
      const baseOrigin = (typeof window !== 'undefined' && window.location && window.location.origin && window.location.origin !== 'null' && !window.location.origin.startsWith('file:'))
        ? window.location.origin
        : 'https://dendrafolio.com';

      const parsed = new URL(trimmed, baseOrigin);

      // Only HTTP and HTTPS protocols are accepted for fully qualified URLs
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return false;
      }

      const isLocalApp = isCurrentOriginLocal();

      // Localhost and 127.0.0.1 destinations are permitted ONLY when app itself is on local origin.
      // On production domains, localhost and 127.0.0.1 destinations are strictly rejected!
      if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
        return isLocalApp;
      }

      // Allowed production domains (exact origin match, https only)
      if (parsed.protocol === 'https:' && (parsed.origin === 'https://dendrafolio.com' || parsed.origin === 'https://www.dendrafolio.com')) {
        return true;
      }

      // Current origin check (matches current host/port if not null or file)
      if (typeof window !== 'undefined' && window.location && window.location.origin && parsed.origin === window.location.origin) {
        return true;
      }

      return false;
    } catch {
      return false;
    }
  }

  /**
   * Determine the safe base auth callback URL for Supabase email flows.
   * Points to /auth/ on the current origin or production site.
   * Forwards a validated returnUrl query parameter if provided.
   *
   * @param {string|null} [returnUrl] - Optional validated internal return path
   * @returns {string}
   */
  function getAuthRedirectUrl(returnUrl = null) {
    const origin = (typeof window !== 'undefined' && window.location && window.location.origin) ? window.location.origin : '';
    let baseAuthUrl = 'https://dendrafolio.com/auth/';

    // Handle localhost / production cleanly
    if (origin && origin !== 'null' && !origin.startsWith('file:')) {
      baseAuthUrl = `${origin.replace(/\/$/, '')}/auth/`;
    }

    if (returnUrl && typeof returnUrl === 'string' && isAllowedRedirect(returnUrl)) {
      const separator = baseAuthUrl.includes('?') ? '&' : '?';
      return `${baseAuthUrl}${separator}returnUrl=${encodeURIComponent(returnUrl.trim())}`;
    }

    return baseAuthUrl;
  }

  // --- Profile Dropdown State & Helpers ---
  let profileDropdownEl = null;

  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#039;');
  }

  function closeProfileDropdown() {
    if (profileDropdownEl) {
      profileDropdownEl.style.display = 'none';
      profileDropdownEl.classList.remove('open');
    }
  }

  function positionProfileDropdown(targetBtn) {
    if (!profileDropdownEl || !targetBtn) return;
    const rect = targetBtn.getBoundingClientRect();
    const top = rect.bottom + 8;
    let right = window.innerWidth - rect.right;
    if (right < 12) right = 12;

    profileDropdownEl.style.top = `${top}px`;
    profileDropdownEl.style.right = `${right}px`;
  }

  function getOrCreateProfileDropdown(session) {
    if (!profileDropdownEl) {
      profileDropdownEl = document.createElement('div');
      profileDropdownEl.id = 'navProfileDropdown';
      profileDropdownEl.className = 'nav-profile-dropdown';
      profileDropdownEl.style.display = 'none';
      document.body.appendChild(profileDropdownEl);

      // Close on click outside
      document.addEventListener('click', (e) => {
        if (profileDropdownEl && profileDropdownEl.style.display !== 'none') {
          const btn = document.querySelector('.tier-right .sign-in-btn.authenticated, .tier-right .nav-auth-btn.authenticated');
          if (btn && (btn.contains(e.target) || btn === e.target)) return;
          if (!profileDropdownEl.contains(e.target)) {
            closeProfileDropdown();
          }
        }
      });

      // Close on escape
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closeProfileDropdown();
      });

      window.addEventListener('resize', closeProfileDropdown);
      window.addEventListener('scroll', closeProfileDropdown, { passive: true });
    }

    const metadata = session?.user?.user_metadata || {};
    const firstName = metadata.first_name || '';
    const lastName = metadata.last_name || '';
    const fullName = (metadata.full_name || `${firstName} ${lastName}`).trim() || 'Inscribed Reader';
    const email = session?.user?.email || 'reader@dendrafolio.com';

    profileDropdownEl.innerHTML = `
      <div class="profile-dropdown-header">
        <div class="profile-avatar"><i class="fa-solid fa-feather-pointed"></i></div>
        <div class="profile-details">
          <div class="profile-name">${escapeHtml(fullName)}</div>
          <div class="profile-email">${escapeHtml(email)}</div>
          <span class="profile-badge">Inscribed Reader</span>
        </div>
      </div>
      <div class="profile-dropdown-divider"></div>
      <a href="/auth/" class="profile-dropdown-item">
        <i class="fa-solid fa-compass"></i>
        <span>Dashboard</span>
      </a>
      <a href="/auth/#settings" class="profile-dropdown-item">
        <i class="fa-solid fa-sliders"></i>
        <span>Settings</span>
      </a>
      <div class="profile-dropdown-divider"></div>
      <button type="button" class="profile-dropdown-item profile-signout-btn" id="navDropdownSignOut">
        <i class="fa-solid fa-arrow-right-from-bracket"></i>
        <span>Sign Out</span>
      </button>
    `;

    const signoutBtn = profileDropdownEl.querySelector('#navDropdownSignOut');
    if (signoutBtn) {
      signoutBtn.addEventListener('click', async (e) => {
        e.preventDefault();
        closeProfileDropdown();
        if (window.dfAuth) {
          await window.dfAuth.signOut();
        }
        if (window.location.pathname.includes('/auth/')) {
          window.location.reload();
        }
      });
    }

    return profileDropdownEl;
  }

  /**
   * Safely update masthead and mobile menu Sign In links across pages.
   * Preserves returnUrl on unauthenticated content page links.
   *
   * @param {object|null} session - Active Supabase session
   */
  function updateNavAuthUI(session) {
    const desktopAuthBtn = document.querySelector('.tier-right .sign-in-btn, .tier-right .nav-auth-btn');
    const mobileAuthBtn = document.querySelector('.mobile-sign-in-btn, .mobile-nav-auth-btn');

    const isAuthenticated = !!(session && session.user);

    let targetHref = '/auth/';
    if (!isAuthenticated && typeof window !== 'undefined' && window.location) {
      const pathname = window.location.pathname || '';
      // Only attach returnUrl if currently on a reading or content page outside /auth/
      if (pathname && !pathname.includes('/auth/')) {
        const currentUrl = pathname + (window.location.search || '') + (window.location.hash || '');
        if (isAllowedRedirect(currentUrl)) {
          targetHref = `/auth/?returnUrl=${encodeURIComponent(currentUrl)}`;
        }
      }
    }

    const metadata = session?.user?.user_metadata || {};
    const firstName = (metadata.first_name || '').trim();
    const fullName = (metadata.full_name || '').trim();
    const displayName = firstName || (fullName ? fullName.split(' ')[0] : '') || 'My Folio';

    if (desktopAuthBtn) {
      if (isAuthenticated) {
        desktopAuthBtn.innerHTML = `<span>${escapeHtml(displayName)}</span> <i class="fa-solid fa-chevron-down nav-profile-chevron"></i>`;
        desktopAuthBtn.setAttribute('aria-label', `Reader Profile: ${displayName}`);
        desktopAuthBtn.classList.add('authenticated');
        desktopAuthBtn.href = '#profile';

        desktopAuthBtn.onclick = (e) => {
          e.preventDefault();
          e.stopPropagation();
          const dropdown = getOrCreateProfileDropdown(session);
          if (dropdown.style.display === 'block') {
            closeProfileDropdown();
          } else {
            dropdown.style.display = 'block';
            positionProfileDropdown(desktopAuthBtn);
            dropdown.classList.add('open');
          }
        };
      } else {
        desktopAuthBtn.textContent = 'Sign In';
        desktopAuthBtn.setAttribute('aria-label', 'Sign In');
        desktopAuthBtn.classList.remove('authenticated');
        desktopAuthBtn.href = targetHref;
        desktopAuthBtn.onclick = null;
        closeProfileDropdown();
      }
    }

    if (mobileAuthBtn) {
      if (isAuthenticated) {
        mobileAuthBtn.textContent = displayName;
        mobileAuthBtn.setAttribute('aria-label', `Reader Profile: ${displayName}`);
        mobileAuthBtn.classList.add('authenticated');
        mobileAuthBtn.href = '/auth/';
      } else {
        mobileAuthBtn.textContent = 'Sign In';
        mobileAuthBtn.setAttribute('aria-label', 'Sign In');
        mobileAuthBtn.classList.remove('authenticated');
        mobileAuthBtn.href = targetHref;
      }
    }
  }

  // --- Public Interface: window.dfAuth ---
  const dfAuth = {
    /**
     * Get the active Supabase client instance (or initialize on demand).
     */
    getClient() {
      return clientInstance || initClient();
    },

    /**
     * Retrieve the current session.
     */
    async getSession() {
      const client = dfAuth.getClient();
      if (!client) return { data: { session: null }, error: new Error('Supabase client uninitialized') };
      return await client.auth.getSession();
    },

    /**
     * Retrieve the current authenticated user.
     */
    async getUser() {
      const client = dfAuth.getClient();
      if (!client) return { data: { user: null }, error: new Error('Supabase client uninitialized') };
      return await client.auth.getUser();
    },

    /**
     * Subscribe to authentication state changes.
     *
     * @param {function} callback - (event, session) => void
     */
    onAuthStateChange(callback) {
      const client = dfAuth.getClient();
      if (!client) {
        console.warn('[Dendra Folio Auth] Cannot listen to auth state: client uninitialized.');
        return { data: { subscription: { unsubscribe() {} } } };
      }
      return client.auth.onAuthStateChange(callback);
    },

    /**
     * Terminate the active reader session.
     * Supports optional Supabase signOut options (e.g. { scope: 'local' }).
     */
    async signOut(options) {
      const client = dfAuth.getClient();
      if (!client) {
        return { error: new Error('Supabase client uninitialized') };
      }
      const result = await client.auth.signOut(options);
      if (!result || !result.error) {
        updateNavAuthUI(null);
      }
      return result;
    },

    /**
     * Clear any locally persisted authentication tokens for this project
     * after server-side deletion, even if remote sign-out fails.
     *
     * @returns {Promise<{ cleared: boolean, remoteConfirmed: boolean }>}
     */
    async clearPostDeletionSession() {
      const client = dfAuth.getClient();
      let remoteConfirmed = false;

      if (client) {
        try {
          const globalRes = await dfAuth.signOut();
          if (!globalRes || !globalRes.error) {
            remoteConfirmed = true;
          }
        } catch {
          // Remote /logout can fail after server deletion; proceed to local clear
        }

        if (!remoteConfirmed) {
          try {
            await dfAuth.signOut({ scope: 'local' });
          } catch {
            // Fall through to storage cleanup and verification
          }
        }
      }

      const storagePrefix = 'sb-riixivxhiphfgzaklcmk-';
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          const keysToRemove = [];
          for (let i = 0; i < window.localStorage.length; i++) {
            const key = window.localStorage.key(i);
            if (key && key.startsWith(storagePrefix)) {
              keysToRemove.push(key);
            }
          }
          keysToRemove.forEach((key) => window.localStorage.removeItem(key));
        }
      } catch {
        // Storage inspection may fail under restricted privacy modes
      }

      updateNavAuthUI(null);

      let cleared = false;
      try {
        if (client) {
          const { data } = await client.auth.getSession();
          cleared = !data?.session;
        }
        if (cleared && typeof window !== 'undefined' && window.localStorage) {
          if (window.localStorage.getItem(`${storagePrefix}auth-token`)) {
            cleared = false;
          }
        }
      } catch {
        cleared = false;
      }

      return { cleared, remoteConfirmed };
    },

    /**
     * Delete the authenticated reader account via the deployed Supabase Edge Function.
     * Invokes the 'delete-account' Edge Function with the reader's active JWT session and verifies the current password server-side.
     */
    async deleteAccount(password) {
      const client = dfAuth.getClient();
      if (!client) return { data: null, error: new Error('Supabase client uninitialized') };
      return await client.functions.invoke('delete-account', {
        body: { password }
      });
    },

    isAllowedRedirect,
    getAuthRedirectUrl,
    updateNavAuthUI
  };

  // Expose globally
  window.dfAuth = dfAuth;

  // Initialize navigation state when DOM is ready
  document.addEventListener('DOMContentLoaded', () => {
    const client = dfAuth.getClient();
    if (client) {
      client.auth.getSession().then(({ data }) => {
        updateNavAuthUI(data?.session || null);
      }).catch(() => {
        updateNavAuthUI(null);
      });

      client.auth.onAuthStateChange((_event, session) => {
        updateNavAuthUI(session);
      });
    }
  });

})();
