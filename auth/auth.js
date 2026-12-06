/**
 * Dendra Folio — Authentication Controller
 * 
 * Handles client-side validation, Supabase authentication flows,
 * callback URL and hash handling, error formatting, and view transitions.
 */

(function () {
  'use strict';

  // --- DOM Elements ---
  const alertEl = document.getElementById('authAlert');
  const tabsNav = document.getElementById('authTabs');
  const allTabs = document.querySelectorAll('.auth-tab-btn');
  const allViews = document.querySelectorAll('.auth-view');

  // Views
  const viewSignIn = document.getElementById('viewSignIn');
  const viewSignUp = document.getElementById('viewSignUp');
  const viewMagic = document.getElementById('viewMagic');
  const viewForgot = document.getElementById('viewForgot');
  const viewReset = document.getElementById('viewReset');
  const viewConfirmationSent = document.getElementById('viewConfirmationSent');
  const viewAuthenticated = document.getElementById('viewAuthenticated');
  const viewSettings = document.getElementById('viewSettings');

  // Forms
  const signinForm = document.getElementById('signinForm');
  const signupForm = document.getElementById('signupForm');
  const magicForm = document.getElementById('magicForm');
  const forgotForm = document.getElementById('forgotForm');
  const resetForm = document.getElementById('resetForm');

  // Buttons & Links
  const signinSubmitBtn = document.getElementById('signinSubmitBtn');
  const signupSubmitBtn = document.getElementById('signupSubmitBtn');
  const magicSubmitBtn = document.getElementById('magicSubmitBtn');
  const forgotSubmitBtn = document.getElementById('forgotSubmitBtn');
  const resetSubmitBtn = document.getElementById('resetSubmitBtn');
  const btnSignOut = document.getElementById('btnSignOut');
  const confirmSentToSignin = document.getElementById('confirmSentToSignin');
  const btnToSettings = document.getElementById('btnToSettings');
  const linkBackToDashboard = document.getElementById('linkBackToDashboard');
  const btnDeleteAccountPrompt = document.getElementById('btnDeleteAccountPrompt');

  // Change Password & Deletion Confirmation Elements
  const changePasswordForm = document.getElementById('changePasswordForm');
  const currentPasswordInput = document.getElementById('currentPassword');
  const changeNewPasswordInput = document.getElementById('changeNewPassword');
  const changeConfirmPasswordInput = document.getElementById('changeConfirmPassword');
  const changePasswordMismatchError = document.getElementById('changePasswordMismatchError');
  const btnChangePasswordSubmit = document.getElementById('btnChangePasswordSubmit');
  const deleteAccountPasswordInput = document.getElementById('deleteAccountPassword');
  const deletePasswordError = document.getElementById('deletePasswordError');

  // Settings Menu Elements
  const btnSettingsEmail = document.getElementById('btnSettingsEmail');
  const btnSettingsPassword = document.getElementById('btnSettingsPassword');
  const btnSettingsDelete = document.getElementById('btnSettingsDelete');
  const btnSettingsSignOut = document.getElementById('btnSettingsSignOut');
  const backToSettingsBtns = document.querySelectorAll('.btn-back-to-settings');

  // View switch links
  const linkToForgot = document.getElementById('linkToForgot');
  const linkToMagic = document.getElementById('linkToMagic');
  const linkToSigninFromSignup = document.getElementById('linkToSigninFromSignup');
  const linkToSigninFromMagic = document.getElementById('linkToSigninFromMagic');
  const linkToSigninFromForgot = document.getElementById('linkToSigninFromForgot');

  // Authenticated state text
  const authenticatedUserName = document.getElementById('authenticatedUserName');
  const authenticatedUserEmail = document.getElementById('authenticatedUserEmail');
  const confirmSentDescription = document.getElementById('confirmSentDescription');

  // Registration & Validation elements
  const signupFirstNameInput = document.getElementById('signupFirstName');
  const signupLastNameInput = document.getElementById('signupLastName');
  const signupPasswordInput = document.getElementById('signupPassword');
  const signupConfirmInput = document.getElementById('signupConfirmPassword');
  const signupConfirmError = document.getElementById('signupConfirmError');
  const signupTermsInput = document.getElementById('signupTerms');

  // Resend confirmation elements
  const resendSignupSection = document.getElementById('resendSignupSection');
  const btnResendConfirmation = document.getElementById('btnResendConfirmation');
  const resendFeedback = document.getElementById('resendFeedback');

  // Password visibility buttons
  const passwordToggleBtns = document.querySelectorAll('.toggle-password-btn');

  // --- Utility Functions ---

  /**
   * Safely display notifications without raw HTML injection.
   *
   * @param {'error'|'success'|'info'} type - Alert type
   * @param {string} message - User-facing message
   */
  function showAlert(type, message) {
    if (!alertEl) return;

    alertEl.className = `auth-alert ${type}`;
    alertEl.innerHTML = ''; // Clear previous

    const icon = document.createElement('i');
    if (type === 'error') {
      icon.className = 'fa-solid fa-triangle-exclamation';
    } else if (type === 'success') {
      icon.className = 'fa-solid fa-circle-check';
    } else {
      icon.className = 'fa-solid fa-circle-info';
    }

    const textSpan = document.createElement('span');
    textSpan.textContent = message;

    alertEl.appendChild(icon);
    alertEl.appendChild(textSpan);
    alertEl.style.display = 'flex';
  }

  /**
   * Clear active alert banner.
   */
  function clearAlert() {
    if (!alertEl) return;
    alertEl.style.display = 'none';
    alertEl.innerHTML = '';
  }

  /**
   * Toggle button loading state and prevent duplicate submissions.
   *
   * @param {HTMLButtonElement} btn - Target button
   * @param {boolean} isLoading - Active state
   * @param {string} [loadingText] - Optional display text
   */
  function setButtonLoading(btn, isLoading, loadingText = 'Processing...') {
    if (!btn) return;
    if (isLoading) {
      btn.dataset.originalContent = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = `<i class="fa-solid fa-circle-notch fa-spin"></i> <span>${loadingText}</span>`;
    } else {
      btn.disabled = false;
      if (btn.dataset.originalContent) {
        btn.innerHTML = btn.dataset.originalContent;
      }
    }
  }

  /**
   * Simple client-side email format validator.
   */
  function isValidEmail(email) {
    if (!email || typeof email !== 'string') return false;
    const regex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return regex.test(email.trim());
  }

  /**
   * Validate password against live Supabase Auth complexity policy
   * (minimum 8 chars, lowercase, uppercase, digit, symbol).
   *
   * @param {string} password
   * @returns {string|null} Error message if invalid, or null if valid
   */
  function validatePasswordPolicy(password) {
    if (typeof password !== 'string' || password.length < 8) {
      return 'Passwords must be at least 8 characters and include uppercase, lowercase, a number, and a symbol.';
    }
    const hasLower = /[a-z]/.test(password);
    const hasUpper = /[A-Z]/.test(password);
    const hasDigit = /[0-9]/.test(password);
    const hasSymbol = /[^A-Za-z0-9]/.test(password);
    if (!hasLower || !hasUpper || !hasDigit || !hasSymbol) {
      return 'Passwords must be at least 8 characters and include uppercase, lowercase, a number, and a symbol.';
    }
    return null;
  }

  // Pending registration state & resend cooldown
  let pendingSignupEmail = '';
  try {
    pendingSignupEmail = sessionStorage.getItem('df_pending_signup_email') || '';
  } catch {}

  let resendCooldownUntil = 0;
  try {
    const savedCooldown = sessionStorage.getItem('df_resend_cooldown_until');
    if (savedCooldown) {
      resendCooldownUntil = parseInt(savedCooldown, 10) || 0;
    }
  } catch {}
  let resendTimerInterval = null;

  /**
   * Display inline error for signup password mismatch.
   */
  function showSignupMismatchError(message = 'Your passwords do not match.') {
    if (signupConfirmError) {
      signupConfirmError.textContent = message;
      signupConfirmError.style.display = 'block';
    }
    if (signupConfirmInput) {
      signupConfirmInput.classList.add('input-error');
    }
  }

  /**
   * Clear inline error for signup password mismatch.
   */
  function clearSignupMismatchError() {
    if (signupConfirmError) {
      signupConfirmError.textContent = '';
      signupConfirmError.style.display = 'none';
    }
    if (signupConfirmInput) {
      signupConfirmInput.classList.remove('input-error');
    }
  }

  /**
   * Display feedback for confirmation resend action.
   */
  function showResendFeedback(type, message) {
    if (!resendFeedback) return;
    resendFeedback.className = `auth-resend-feedback ${type}`;
    resendFeedback.textContent = message;
    resendFeedback.style.display = 'block';
  }

  /**
   * Hide feedback for confirmation resend action.
   */
  function hideResendFeedback() {
    if (!resendFeedback) return;
    resendFeedback.style.display = 'none';
    resendFeedback.textContent = '';
  }

  /**
   * Update resend confirmation button text and disabled state based on cooldown.
   */
  function updateResendButtonState() {
    if (!btnResendConfirmation) return;
    const now = Date.now();
    if (resendCooldownUntil > now) {
      const remainingSeconds = Math.ceil((resendCooldownUntil - now) / 1000);
      btnResendConfirmation.disabled = true;
      btnResendConfirmation.innerHTML = `<i class="fa-solid fa-clock"></i> <span>Resend available in ${remainingSeconds}s</span>`;
      if (!resendTimerInterval) {
        resendTimerInterval = setInterval(() => {
          updateResendButtonState();
        }, 1000);
      }
    } else {
      if (resendTimerInterval) {
        clearInterval(resendTimerInterval);
        resendTimerInterval = null;
      }
      btnResendConfirmation.disabled = false;
      btnResendConfirmation.innerHTML = `<i class="fa-solid fa-arrow-rotate-right"></i> <span>Resend confirmation email</span>`;
    }
  }

  /**
   * Start 60-second cooldown on resend button.
   */
  function startResendCooldown(seconds = 60) {
    resendCooldownUntil = Date.now() + (seconds * 1000);
    try {
      sessionStorage.setItem('df_resend_cooldown_until', resendCooldownUntil.toString());
    } catch {}
    updateResendButtonState();
  }

  /**
   * Switch active authentication card view cleanly.
   *
   * @param {string} targetViewId - Target DOM element ID
   * @param {boolean} [clearBanner=true] - Whether to reset alerts
   */
  function switchView(targetViewId, clearBanner = true) {
    if (clearBanner) clearAlert();
    clearSignupMismatchError();

    // Toggle view elements
    allViews.forEach(v => {
      v.style.display = v.id === targetViewId ? 'block' : 'none';
    });

    if (targetViewId !== 'viewConfirmationSent') {
      hideResendFeedback();
      if (resendSignupSection) {
        resendSignupSection.style.display = 'none';
      }
    } else {
      updateResendButtonState();
    }

    // Toggle tab bar active states
    if (tabsNav) {
      if (['viewSignIn', 'viewSignUp'].includes(targetViewId)) {
        tabsNav.style.display = 'grid';
        allTabs.forEach(t => {
          t.classList.toggle('active', t.dataset.target === targetViewId);
        });

        // Ensure registration email is preserved when returning to Create Account
        if (targetViewId === 'viewSignUp' && pendingSignupEmail) {
          const emailInput = document.getElementById('signupEmail');
          if (emailInput && !emailInput.value) {
            emailInput.value = pendingSignupEmail;
          }
        }
      } else {
        // Hide tabs during magic, forgot, reset, confirmation, or authenticated states
        tabsNav.style.display = 'none';
      }
    }
  }

  /**
   * Map Supabase error responses to gentle, clear user feedback.
   */
  function formatAuthError(err) {
    if (!err) return 'An unexpected error occurred. Please try again.';

    const msg = (err.message || '').toLowerCase();

    if (msg.includes('invalid login credentials') || msg.includes('invalid credentials')) {
      return 'The email or password entered does not match our records. Please check and try again.';
    }
    if (msg.includes('email not confirmed')) {
      return 'Your email address has not yet been verified. Please open the confirmation link in your inbox.';
    }
    if (msg.includes('user already registered') || msg.includes('already exists')) {
      return "We couldn't create an account with this address. If you already have an account, try signing in or resetting your password.";
    }
    if (msg.includes('signups not allowed for otp') || msg.includes('signups not allowed') || msg.includes('user not found')) {
      return 'No reader account was found for this email address. Please create an account via Create Account first.';
    }
    if (msg.includes('password should be at least') || msg.includes('password should contain')) {
      return 'For your security, passwords must be at least 8 characters and include uppercase, lowercase, a number, and a symbol.';
    }
    if (msg.includes('rate limit') || msg.includes('too many requests')) {
      return 'Too many requests have been made in a short period. Please wait a moment before trying again.';
    }
    if (msg.includes('token has expired') || msg.includes('link is invalid') || msg.includes('otp expired')) {
      return 'This link is invalid or has expired. Please request a new one.';
    }

    return err.message || 'Authentication failed. Please verify your details.';
  }

  /**
   * Retrieve safe return URL from query or hash parameter if present.
   * Validated against isAllowedRedirect to prevent open redirects.
   *
   * @returns {string|null}
   */
  function getSafeReturnUrl() {
    try {
      const searchParams = new URLSearchParams(window.location.search);
      let returnUrl = searchParams.get('returnUrl');

      if (!returnUrl && window.location.hash) {
        const rawHash = window.location.hash.replace(/^#/, '');
        if (rawHash.includes('=')) {
          const hashParams = new URLSearchParams(rawHash);
          returnUrl = hashParams.get('returnUrl');
        }
      }

      if (returnUrl && window.dfAuth && window.dfAuth.isAllowedRedirect(returnUrl)) {
        return returnUrl.trim();
      }
    } catch {}
    return null;
  }

  // Navigation lock and active callback state trackers
  let authNavigationCompleted = false;
  let isAuthCallback = false;
  let isRecoveryCallback = false;

  /**
   * Unified post-authentication destination resolver and navigator.
   * Ensures URL cleanup, session persistence, and return navigation happen strictly once.
   *
   * @param {object} session - Authenticated Supabase session
   * @param {'callback'|'password_login'|'existing_session'} source - Origin of the authentication resolution
   */
  function handleAuthSuccess(session, source) {
    if (authNavigationCompleted) return;
    authNavigationCompleted = true;

    // Once a callback has been processed, deactivate callback flag to prevent misclassifying subsequent sign-ins
    if (source === 'callback') {
      isAuthCallback = false;
    }

    // Requirement 3: Capture validated returnUrl BEFORE cleaning authentication parameters!
    const returnUrl = getSafeReturnUrl();

    // Clean tokens and auth parameters from browser address bar
    cleanAuthUrl(true, true);

    // Populate Reader Identity details
    const metadata = session?.user?.user_metadata || {};
    const firstName = metadata.first_name || '';
    const lastName = metadata.last_name || '';
    const fullName = (metadata.full_name || `${firstName} ${lastName}`).trim();

    if (authenticatedUserName) {
      authenticatedUserName.textContent = fullName || 'Reader';
    }
    if (authenticatedUserEmail && session?.user) {
      authenticatedUserEmail.textContent = session.user.email || '—';
    }

    if (source === 'callback') {
      // Magic-link or Signup confirmation callback
      if (returnUrl) {
        showAlert('success', 'Authentication successful. Returning to your reading...');
        setTimeout(() => {
          window.location.href = returnUrl;
        }, 800);
      } else {
        showAlert('success', 'Welcome to Dendra Folio.');
        switchView('viewAuthenticated', false);
      }
    } else if (source === 'password_login') {
      // Interactive password login from signinForm
      showAlert('success', 'Welcome back. Redirecting to your reading sanctuary...');
      setTimeout(() => {
        window.location.href = returnUrl || '/';
      }, 800);
    } else if (source === 'existing_session') {
      // Existing persisted session (e.g. reader visited /auth/ while already logged in)
      if (returnUrl) {
        showAlert('info', 'You are already signed in. Returning to your reading...');
        setTimeout(() => {
          window.location.href = returnUrl;
        }, 800);
      } else {
        const hash = window.location.hash || '';
        if (hash.includes('settings/password')) {
          switchView('viewSettingsPassword');
        } else if (hash.includes('settings/email')) {
          switchView('viewSettingsEmail');
        } else if (hash.includes('settings/delete')) {
          switchView('viewSettingsDelete');
        } else if (hash.includes('settings')) {
          switchView('viewSettings');
        } else {
          switchView('viewAuthenticated');
        }
      }
    }
  }

  // --- Dynamic Hash Navigation for In-Page Profile Actions ---
  window.addEventListener('hashchange', async () => {
    const hash = window.location.hash || '';
    const client = window.dfAuth ? window.dfAuth.getClient() : null;
    if (!client) return;
    const { data: sessionData } = await client.auth.getSession();
    const isAuthenticated = !!sessionData?.session?.user;

    if (isAuthenticated) {
      if (hash.includes('settings/password')) {
        switchView('viewSettingsPassword');
      } else if (hash.includes('settings/email')) {
        switchView('viewSettingsEmail');
      } else if (hash.includes('settings/delete')) {
        switchView('viewSettingsDelete');
      } else if (hash.includes('settings')) {
        switchView('viewSettings');
      } else if (hash === '' || hash === '#dashboard' || hash === '#profile') {
        switchView('viewAuthenticated');
      }
    } else {
      if (hash.includes('settings') || hash === '#dashboard' || hash === '#profile') {
        switchView('viewSignIn');
      }
    }
  });

  // --- Password Toggle Handlers ---
  passwordToggleBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const inputId = btn.dataset.input;
      const input = document.getElementById(inputId);
      if (!input) return;

      const isPassword = input.type === 'password';
      input.type = isPassword ? 'text' : 'password';

      const icon = btn.querySelector('i');
      if (icon) {
        icon.className = isPassword ? 'fa-regular fa-eye-slash' : 'fa-regular fa-eye';
      }
    });
  });

  // --- Tab Navigation Handlers ---
  allTabs.forEach(tab => {
    tab.addEventListener('click', () => {
      const targetId = tab.dataset.target;
      switchView(targetId);
    });
  });

  // --- View Transition Links ---
  if (linkToForgot) {
    linkToForgot.addEventListener('click', () => switchView('viewForgot'));
  }
  if (linkToMagic) {
    linkToMagic.addEventListener('click', () => switchView('viewMagic'));
  }
  if (linkToSigninFromSignup) {
    linkToSigninFromSignup.addEventListener('click', () => switchView('viewSignIn'));
  }
  if (linkToSigninFromMagic) {
    linkToSigninFromMagic.addEventListener('click', () => switchView('viewSignIn'));
  }
  if (linkToSigninFromForgot) {
    linkToSigninFromForgot.addEventListener('click', () => switchView('viewSignIn'));
  }
  if (confirmSentToSignin) {
    confirmSentToSignin.addEventListener('click', () => switchView('viewSignIn'));
  }
  if (btnToSettings) {
    btnToSettings.addEventListener('click', () => switchView('viewSettings'));
  }
  if (linkBackToDashboard) {
    linkBackToDashboard.addEventListener('click', () => switchView('viewAuthenticated'));
  }

  // --- Settings Menu Sub-Navigation ---
  if (btnSettingsEmail) {
    btnSettingsEmail.addEventListener('click', () => switchView('viewSettingsEmail'));
  }
  if (btnSettingsPassword) {
    btnSettingsPassword.addEventListener('click', () => switchView('viewSettingsPassword'));
  }
  if (btnSettingsDelete) {
    btnSettingsDelete.addEventListener('click', () => switchView('viewSettingsDelete'));
  }
  if (btnSettingsSignOut) {
    btnSettingsSignOut.addEventListener('click', () => {
      if (btnSignOut) btnSignOut.click();
    });
  }
  backToSettingsBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      if (deleteAccountPasswordInput) {
        deleteAccountPasswordInput.value = '';
      }
      if (deletePasswordError) {
        deletePasswordError.style.display = 'none';
      }
      clearAlert();
      switchView('viewSettings');
    });
  });
  // --- Flow Settings: Change Password ---
  if (changePasswordForm) {
    const handlePasswordChangeMatch = () => {
      if (changePasswordMismatchError && changePasswordMismatchError.style.display !== 'none') {
        const p1 = changeNewPasswordInput ? changeNewPasswordInput.value || '' : '';
        const p2 = changeConfirmPasswordInput ? changeConfirmPasswordInput.value || '' : '';
        if (p1 === p2) {
          changePasswordMismatchError.style.display = 'none';
        }
      }
    };

    if (changeNewPasswordInput && changeConfirmPasswordInput) {
      changeNewPasswordInput.addEventListener('input', handlePasswordChangeMatch);
      changeConfirmPasswordInput.addEventListener('input', handlePasswordChangeMatch);
    }

    changePasswordForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearAlert();

      const currentPass = currentPasswordInput ? currentPasswordInput.value.trim() : '';
      const newPass = changeNewPasswordInput ? changeNewPasswordInput.value.trim() : '';
      const confirmPass = changeConfirmPasswordInput ? changeConfirmPasswordInput.value.trim() : '';

      if (!currentPass) {
        showAlert('error', 'Please confirm your current password.');
        if (currentPasswordInput) currentPasswordInput.focus();
        return;
      }

      if (!newPass) {
        showAlert('error', 'Please choose a new password.');
        if (changeNewPasswordInput) changeNewPasswordInput.focus();
        return;
      }

      const passwordPolicyErr = validatePasswordPolicy(newPass);
      if (passwordPolicyErr) {
        showAlert('error', passwordPolicyErr);
        if (changeNewPasswordInput) changeNewPasswordInput.focus();
        return;
      }

      if (newPass !== confirmPass) {
        if (changePasswordMismatchError) changePasswordMismatchError.style.display = 'block';
        showAlert('error', 'Your passwords do not match.');
        if (changeConfirmPasswordInput) changeConfirmPasswordInput.focus();
        return;
      }

      if (currentPass === newPass) {
        showAlert('error', 'Your new password must be different from your current password.');
        if (changeNewPasswordInput) changeNewPasswordInput.focus();
        return;
      }

      const client = window.dfAuth ? window.dfAuth.getClient() : null;
      if (!client) {
        showAlert('error', 'Authentication service is unavailable. Please refresh the page.');
        return;
      }

      const { data: userData, error: userError } = await client.auth.getUser();
      const currentUser = userData?.user;
      if (userError || !currentUser || !currentUser.email) {
        showAlert('error', 'Your session has expired. Please sign in again.');
        return;
      }

      setButtonLoading(btnChangePasswordSubmit, true, 'Updating key...');

      try {
        // Step 1: Verify current password
        const { error: verifyError } = await client.auth.signInWithPassword({
          email: currentUser.email,
          password: currentPass
        });

        if (verifyError) {
          showAlert('error', 'The current password entered does not match our records. Please pause and verify your details.');
          if (currentPasswordInput) {
            currentPasswordInput.value = '';
            currentPasswordInput.focus();
          }
          return;
        }

        // Step 2: Update password
        const { error: updateError } = await client.auth.updateUser({
          password: newPass
        });

        if (updateError) {
          console.error('Password update error:', updateError);
          showAlert('error', updateError.message || 'Could not update password. Please try again.');
          return;
        }

        showAlert('success', 'Your password has been successfully updated. Your new key is active.');
        changePasswordForm.reset();
        if (changePasswordMismatchError) changePasswordMismatchError.style.display = 'none';
      } catch (err) {
        console.error('Password update exception:', err);
        showAlert('error', 'An unexpected error occurred while updating your password.');
      } finally {
        setButtonLoading(btnChangePasswordSubmit, false);
      }
    });
  }

  // --- Flow Settings: Delete Account ---
  let isDeletingAccount = false;

  if (btnDeleteAccountPrompt) {
    if (deleteAccountPasswordInput && deletePasswordError) {
      deleteAccountPasswordInput.addEventListener('input', () => {
        if (deletePasswordError.style.display !== 'none' && deleteAccountPasswordInput.value) {
          deletePasswordError.style.display = 'none';
        }
      });
    }

    btnDeleteAccountPrompt.addEventListener('click', async () => {
      if (isDeletingAccount) return;
      clearAlert();

      const enteredPassword = deleteAccountPasswordInput ? deleteAccountPasswordInput.value : '';
      if (!enteredPassword) {
        if (deletePasswordError) deletePasswordError.style.display = 'block';
        showAlert('error', 'Please enter your current password to confirm account deletion.');
        if (deleteAccountPasswordInput) deleteAccountPasswordInput.focus();
        return;
      }

      if (deletePasswordError) deletePasswordError.style.display = 'none';

      const confirmed = window.confirm(
        'Are you sure you wish to permanently delete your reader account? This will permanently erase your authentication account and cannot be undone. Note: deleting your reader account does not unsubscribe you from separately managed EmailOctopus newsletter dispatches.'
      );
      if (!confirmed) return;

      const client = window.dfAuth ? window.dfAuth.getClient() : null;
      if (!client) {
        showAlert('error', 'Authentication service is unavailable. Please refresh the page.');
        return;
      }

      let serverDeletionConfirmed = false;
      isDeletingAccount = true;
      setButtonLoading(btnDeleteAccountPrompt, true, 'Erasing account...');
      if (deleteAccountPasswordInput) deleteAccountPasswordInput.disabled = true;

      try {
        // Step 1: Validate active session and retrieve reader identity
        const { data: userData, error: userError } = await client.auth.getUser();
        const currentUser = userData?.user;

        if (userError || !currentUser || !currentUser.email) {
          showAlert('error', 'Your session has expired or is invalid. Please sign in again.');
          switchView('viewSignIn', false);
          return;
        }

        // Step 2: Invoke deployed Supabase Edge Function 'delete-account'
        // The Edge Function derives user identity strictly from the authenticated JWT session on the server
        // and securely verifies the current password server-side before deletion.
        const { data: deletionData, error: deletionError } = await window.dfAuth.deleteAccount(enteredPassword);

        // Strict success check: require explicit boolean true
        const isSuccessful = !deletionError && deletionData && deletionData.success === true;

        if (!isSuccessful) {
          console.error('[Dendra Folio Auth] Account deletion request failed.');

          let userFacingError = 'Could not complete account deletion. Please pause and try again, or contact the Folio.';
          if (deletionError) {
            // Preserve deliberately authored error message from Edge Function JSON if present
            if (deletionError.context && typeof deletionError.context.json === 'function') {
              try {
                const errBody = await deletionError.context.json();
                if (errBody && typeof errBody.error === 'string') {
                  userFacingError = errBody.error;
                } else if (errBody && typeof errBody.message === 'string') {
                  userFacingError = errBody.message;
                }
              } catch {}
            }
            // Deliberately avoid displaying arbitrary infrastructure/transport deletionError.message to readers
          } else if (deletionData) {
            if (typeof deletionData.error === 'string') {
              userFacingError = deletionData.error;
            } else if (typeof deletionData.message === 'string') {
              userFacingError = deletionData.message;
            }
          }

          showAlert('error', userFacingError);
          if (deleteAccountPasswordInput) {
            deleteAccountPasswordInput.disabled = false;
            deleteAccountPasswordInput.value = '';
            deleteAccountPasswordInput.focus();
          }
          return;
        }

        // Server-side account deletion confirmed and irreversible
        serverDeletionConfirmed = true;

        // Step 3: Isolated post-deletion cleanup & session verification
        // Attempt standard signOut, fall back to local scope + storage cleanup if remote /logout fails
        let localSignOutSuccessful = false;
        if (window.dfAuth && typeof window.dfAuth.clearPostDeletionSession === 'function') {
          try {
            const cleanup = await window.dfAuth.clearPostDeletionSession();
            localSignOutSuccessful = !!(cleanup && cleanup.cleared);
            if (!localSignOutSuccessful) {
              console.warn('[Dendra Folio Auth] Local session could not be verified as cleared after confirmed deletion.');
            }
          } catch {
            console.warn('[Dendra Folio Auth] Local sign-out threw an error after confirmed deletion.');
          }
        } else if (window.dfAuth && typeof window.dfAuth.signOut === 'function') {
          try {
            const signOutResult = await window.dfAuth.signOut({ scope: 'local' });
            if (!signOutResult || !signOutResult.error) {
              localSignOutSuccessful = true;
            }
          } catch {
            console.warn('[Dendra Folio Auth] Local sign-out threw an error after confirmed deletion.');
          }
        }

        // Defensive password input cleanup
        try {
          if (deleteAccountPasswordInput) {
            deleteAccountPasswordInput.value = '';
          }
        } catch {}

        // Defensive URL hash cleanup
        try {
          if (window.history && typeof window.history.replaceState === 'function') {
            window.history.replaceState(null, '', window.location.pathname);
          } else {
            window.location.hash = '';
          }
        } catch {}

        // Defensive navigation auth UI cleanup
        try {
          if (window.dfAuth && typeof window.dfAuth.updateNavAuthUI === 'function') {
            window.dfAuth.updateNavAuthUI(null);
          }
        } catch {}

        // Display outcome: calm message if local sign-out unconfirmed, standard if confirmed
        try {
          if (localSignOutSuccessful) {
            showAlert('info', 'Your reader account has been permanently erased. Newsletter dispatches via EmailOctopus are managed separately and must be unsubscribed via any dispatch email.');
          } else {
            showAlert('info', 'Your reader account has been deleted, but your browser session could not be confirmed as cleared. Please refresh the page or sign in again.');
          }
        } catch {}

        // Defensive view transition
        try {
          authNavigationCompleted = false;
          switchView('viewSignIn', false);
        } catch {}

      } catch (err) {
        if (serverDeletionConfirmed) {
          console.warn('[Dendra Folio Auth] Post-deletion cleanup encountered an unhandled issue.');
        } else {
          console.error('[Dendra Folio Auth] Unexpected account deletion error.');
          showAlert('error', 'An unexpected error occurred while deleting your account. Please refresh and try again.');
          if (deleteAccountPasswordInput) {
            deleteAccountPasswordInput.disabled = false;
          }
        }
      } finally {
        isDeletingAccount = false;
        setButtonLoading(btnDeleteAccountPrompt, false);
      }
    });
  }

  // --- Flow A: Registration (Create Account) ---
  if (signupPasswordInput && signupConfirmInput) {
    const handlePasswordInput = () => {
      if (signupConfirmError && signupConfirmError.style.display !== 'none') {
        const p1 = signupPasswordInput.value || '';
        const p2 = signupConfirmInput.value || '';
        if (p1 === p2) {
          clearSignupMismatchError();
        } else {
          showSignupMismatchError('Your passwords do not match.');
        }
      }
    };
    signupPasswordInput.addEventListener('input', handlePasswordInput);
    signupConfirmInput.addEventListener('input', handlePasswordInput);
  }

  if (signupForm) {
    signupForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearAlert();
      clearSignupMismatchError();

      const firstName = (signupFirstNameInput?.value || '').trim();
      const lastName = (signupLastNameInput?.value || '').trim();
      const email = (document.getElementById('signupEmail')?.value || '').trim();
      const password = signupPasswordInput ? signupPasswordInput.value : '';
      const confirmPassword = signupConfirmInput ? signupConfirmInput.value : '';

      // Client-side validations
      if (!firstName) {
        showAlert('error', 'Please enter your first name.');
        if (signupFirstNameInput) signupFirstNameInput.focus();
        return;
      }
      if (!lastName) {
        showAlert('error', 'Please enter your last name.');
        if (signupLastNameInput) signupLastNameInput.focus();
        return;
      }
      if (!isValidEmail(email)) {
        showAlert('error', 'Please provide a valid email address.');
        return;
      }
      const signupPolicyErr = validatePasswordPolicy(password);
      if (signupPolicyErr) {
        showAlert('error', signupPolicyErr);
        return;
      }
      if (password !== confirmPassword) {
        showSignupMismatchError('Your passwords do not match.');
        if (signupConfirmInput) signupConfirmInput.focus();
        return;
      }
      if (signupTermsInput && !signupTermsInput.checked) {
        showAlert('error', 'Please agree to the Terms of Use and Privacy Policy to create your account.');
        signupTermsInput.focus();
        return;
      }

      const client = window.dfAuth ? window.dfAuth.getClient() : null;
      if (!client) {
        showAlert('error', 'Authentication service is unavailable. Please refresh the page.');
        return;
      }

      setButtonLoading(signupSubmitBtn, true, 'Reserving your seat...');

      try {
        const returnUrl = getSafeReturnUrl();
        const redirectUrl = window.dfAuth.getAuthRedirectUrl(returnUrl);
        const { data, error } = await client.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: redirectUrl,
            data: {
              first_name: firstName,
              last_name: lastName,
              full_name: `${firstName} ${lastName}`.trim(),
              terms_agreed: true,
              terms_agreed_at: new Date().toISOString()
            }
          }
        });

        if (error) {
          showAlert('error', formatAuthError(error));
          return;
        }

        // Supabase returns an obfuscated response when email enumeration protection is active:
        // data.user exists, but data.user.identities is an empty array [].
        if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          showAlert('error', "We couldn't create an account with this address. If you already have an account, try signing in or resetting your password.");
          return;
        }

        // Check if confirmation is required for a new account
        if (data?.user && !data?.session) {
          pendingSignupEmail = email;
          try {
            sessionStorage.setItem('df_pending_signup_email', email);
          } catch {}

          if (confirmSentDescription) {
            confirmSentDescription.textContent = `A verification link has been sent to ${email}.`;
          }
          if (resendSignupSection) {
            resendSignupSection.style.display = 'block';
            updateResendButtonState();
          }
          switchView('viewConfirmationSent');
          signupForm.reset();
          clearSignupMismatchError();
        } else if (data?.session) {
          // Automatic session
          showAlert('success', 'Your account has been created. Welcome to Dendra Folio.');
          setTimeout(() => {
            const returnUrl = getSafeReturnUrl();
            window.location.href = returnUrl || '/';
          }, 1500);
        } else {
          showAlert('error', "We couldn't create an account with this address. If you already have an account, try signing in.");
        }
      } catch (err) {
        showAlert('error', 'An unexpected error occurred during account creation. Please try again.');
      } finally {
        setButtonLoading(signupSubmitBtn, false);
      }
    });
  }

  // --- Flow C: Password Login ---
  if (signinForm) {
    signinForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearAlert();

      const email = (document.getElementById('signinEmail')?.value || '').trim();
      const password = document.getElementById('signinPassword')?.value || '';

      if (!isValidEmail(email)) {
        showAlert('error', 'Please enter a valid email address.');
        return;
      }
      if (!password) {
        showAlert('error', 'Please enter your password.');
        return;
      }

      const client = window.dfAuth ? window.dfAuth.getClient() : null;
      if (!client) {
        showAlert('error', 'Authentication service is currently unavailable. Please refresh.');
        return;
      }

      // Action loading text: Signing in...
      setButtonLoading(signinSubmitBtn, true, 'Signing in...');

      try {
        const { data, error } = await client.auth.signInWithPassword({
          email,
          password
        });

        if (error) {
          showAlert('error', formatAuthError(error));
          return;
        }

        signinForm.reset();
        // Unified navigation eliminates competing redirect timers
        handleAuthSuccess(data?.session, 'password_login');
      } catch (err) {
        showAlert('error', 'Failed to complete sign in. Please try again.');
      } finally {
        setButtonLoading(signinSubmitBtn, false);
      }
    });
  }

  // --- Flow D: Magic-Link Login ---
  if (magicForm) {
    magicForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearAlert();

      const email = (document.getElementById('magicEmail')?.value || '').trim();

      if (!isValidEmail(email)) {
        showAlert('error', 'Please enter a valid email address.');
        return;
      }

      const client = window.dfAuth ? window.dfAuth.getClient() : null;
      if (!client) {
        showAlert('error', 'Authentication service is unavailable. Please refresh.');
        return;
      }

      setButtonLoading(magicSubmitBtn, true, 'Sending link...');

      try {
        const returnUrl = getSafeReturnUrl();
        const redirectUrl = window.dfAuth.getAuthRedirectUrl(returnUrl);
        const { error } = await client.auth.signInWithOtp({
          email,
          options: {
            emailRedirectTo: redirectUrl,
            shouldCreateUser: false
          }
        });

        if (error) {
          showAlert('error', formatAuthError(error));
          return;
        }

        if (confirmSentDescription) {
          confirmSentDescription.textContent = `A sign-in link has been sent to ${email}.`;
        }
        if (resendSignupSection) {
          resendSignupSection.style.display = 'none';
        }
        switchView('viewConfirmationSent');
        magicForm.reset();
      } catch (err) {
        showAlert('error', 'Could not dispatch sign-in link. Please try again.');
      } finally {
        setButtonLoading(magicSubmitBtn, false);
      }
    });
  }

  // --- Flow E: Password Reset (Request Recovery) ---
  if (forgotForm) {
    forgotForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearAlert();

      const email = (document.getElementById('forgotEmail')?.value || '').trim();

      if (!isValidEmail(email)) {
        showAlert('error', 'Please enter a valid email address.');
        return;
      }

      const client = window.dfAuth ? window.dfAuth.getClient() : null;
      if (!client) {
        showAlert('error', 'Authentication service is unavailable. Please refresh.');
        return;
      }

      setButtonLoading(forgotSubmitBtn, true, 'Sending reset link...');

      try {
        const returnUrl = getSafeReturnUrl();
        const redirectUrl = window.dfAuth.getAuthRedirectUrl(returnUrl);
        const { error } = await client.auth.resetPasswordForEmail(email, {
          redirectTo: redirectUrl
        });

        if (error) {
          showAlert('error', formatAuthError(error));
          return;
        }

        if (confirmSentDescription) {
          confirmSentDescription.textContent = `A password reset link has been sent to ${email}.`;
        }
        if (resendSignupSection) {
          resendSignupSection.style.display = 'none';
        }
        switchView('viewConfirmationSent');
        forgotForm.reset();
      } catch (err) {
        showAlert('error', 'Failed to request password reset. Please try again.');
      } finally {
        setButtonLoading(forgotSubmitBtn, false);
      }
    });
  }

  // --- Flow E2: Password Update (Recovery Callback) ---
  if (resetForm) {
    resetForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearAlert();

      const password = document.getElementById('resetPassword')?.value || '';
      const confirmPassword = document.getElementById('resetConfirmPassword')?.value || '';

      const resetPolicyErr = validatePasswordPolicy(password);
      if (resetPolicyErr) {
        showAlert('error', resetPolicyErr);
        return;
      }
      if (password !== confirmPassword) {
        showAlert('error', 'The entered passwords do not match. Please verify.');
        return;
      }

      const client = window.dfAuth ? window.dfAuth.getClient() : null;
      if (!client) {
        showAlert('error', 'Authentication service unavailable. Please refresh.');
        return;
      }

      setButtonLoading(resetSubmitBtn, true, 'Updating password...');

      try {
        const { error } = await client.auth.updateUser({
          password
        });

        if (error) {
          showAlert('error', formatAuthError(error));
          return;
        }

        // 1. Capture return destination before URL is modified
        const returnUrl = getSafeReturnUrl();

        // 2. Clean recovery parameters from URL only after updateUser completes successfully
        cleanAuthUrl(true, true);
        isRecoveryCallback = false;

        showAlert('success', 'Your password has been updated. Welcome to Dendra Folio.');
        resetForm.reset();

        setTimeout(() => {
          window.location.href = returnUrl || '/';
        }, 1500);
      } catch (err) {
        showAlert('error', 'Failed to update password. Please try again.');
      } finally {
        setButtonLoading(resetSubmitBtn, false);
      }
    });
  }

  // --- Flow F: Sign Out ---
  if (btnSignOut) {
    btnSignOut.addEventListener('click', async () => {
      setButtonLoading(btnSignOut, true, 'Signing out...');
      try {
        if (window.dfAuth) {
          await window.dfAuth.signOut();
        }
        authNavigationCompleted = false;
        isAuthCallback = false;
        isRecoveryCallback = false;
        showAlert('info', 'You have been signed out.');
        switchView('viewSignIn', false);
      } catch (err) {
        showAlert('error', 'Error signing out. Please refresh the page.');
      } finally {
        setButtonLoading(btnSignOut, false);
      }
    });
  }

  // --- Flow G: Resend Signup Confirmation Email ---
  if (btnResendConfirmation) {
    btnResendConfirmation.addEventListener('click', async () => {
      if (Date.now() < resendCooldownUntil) return;

      const email = pendingSignupEmail || (document.getElementById('signupEmail')?.value || '').trim();
      if (!email || !isValidEmail(email)) {
        showResendFeedback('error', 'Registration email not found. Please return to Create Account.');
        return;
      }

      const client = window.dfAuth ? window.dfAuth.getClient() : null;
      if (!client) {
        showResendFeedback('error', 'Authentication service unavailable. Please refresh.');
        return;
      }

      btnResendConfirmation.disabled = true;
      btnResendConfirmation.innerHTML = `<i class="fa-solid fa-circle-notch fa-spin"></i> <span>Checking...</span>`;
      hideResendFeedback();

      try {
        // Check if session is already established / confirmed (e.g. user confirmed in another tab or device)
        const { data: sessionData } = await client.auth.getSession();
        if (sessionData?.session?.user) {
          showResendFeedback('success', 'Your account is already confirmed. Welcome to Dendra Folio.');
          setTimeout(() => {
            handleAuthSuccess(sessionData.session, 'existing_session');
          }, 800);
          return;
        }

        btnResendConfirmation.innerHTML = `<i class="fa-solid fa-circle-notch fa-spin"></i> <span>Sending...</span>`;

        const returnUrl = getSafeReturnUrl();
        const redirectUrl = window.dfAuth.getAuthRedirectUrl(returnUrl);
        const { error } = await client.auth.resend({
          type: 'signup',
          email,
          options: {
            emailRedirectTo: redirectUrl
          }
        });

        if (error) {
          const msg = (error.message || '').toLowerCase();
          if (msg.includes('rate limit') || msg.includes('too many requests') || msg.includes('over_email_send_rate_limit')) {
            showResendFeedback('error', 'Too many requests. Please wait a moment before requesting another link.');
            startResendCooldown(60);
          } else {
            showResendFeedback('error', 'Could not dispatch confirmation email. If you already have an account, please try signing in.');
            startResendCooldown(30);
          }
          return;
        }

        // Supabase returns { error: null } even when an account is already confirmed to prevent account enumeration.
        // We present an honest, security-conscious message that does not mislead the reader.
        showResendFeedback('success', 'If your account is awaiting verification, a confirmation link has been sent. If you have already confirmed, please sign in.');
        startResendCooldown(60);
      } catch (err) {
        showResendFeedback('error', 'Failed to resend confirmation email. Please try again.');
        startResendCooldown(30);
      }
    });
  }

  /**
   * Safely remove authentication parameters from URL while preserving unrelated query params.
   *
   * @param {boolean} [cleanHash=true] - Whether to strip auth hash parameters
   * @param {boolean} [cleanSearch=true] - Whether to strip auth search parameters
   */
  function cleanAuthUrl(cleanHash = true, cleanSearch = true) {
    try {
      const url = new URL(window.location.href);

      if (cleanSearch && url.search) {
        const searchParams = new URLSearchParams(url.search);
        const authSearchParams = ['error', 'error_code', 'error_description', 'code', 'type'];
        authSearchParams.forEach(param => searchParams.delete(param));
        const remainingSearch = searchParams.toString();
        url.search = remainingSearch ? `?${remainingSearch}` : '';
      }

      if (cleanHash && url.hash) {
        const rawHash = url.hash.replace(/^#/, '');
        if (rawHash.includes('=')) {
          const hashParams = new URLSearchParams(rawHash);
          const authHashParams = [
            'access_token', 'refresh_token', 'expires_in', 'expires_at',
            'token_type', 'type', 'error', 'error_code', 'error_description'
          ];
          authHashParams.forEach(param => hashParams.delete(param));
          const remainingHash = hashParams.toString();
          url.hash = remainingHash ? `#${remainingHash}` : '';
        }
      }

      const newUrl = url.pathname + url.search + url.hash;
      window.history.replaceState(null, document.title, newUrl);
    } catch {}
  }

  // --- Initial Session & Auth State Lifecycle ---
  async function initAuthState() {
    updateResendButtonState();

    // 1. Inspect URL parameters on initial page load
    const rawHash = (window.location.hash || '').replace(/^#/, '');
    const rawSearch = (window.location.search || '').replace(/^\?/, '');

    let hashParams;
    let searchParams;
    try { hashParams = new URLSearchParams(rawHash); } catch { hashParams = new URLSearchParams(); }
    try { searchParams = new URLSearchParams(rawSearch); } catch { searchParams = new URLSearchParams(); }

    const targetViewParam = searchParams.get('view');
    const emailParam = searchParams.get('email');

    if (emailParam) {
      try {
        const emailDecoded = decodeURIComponent(emailParam);
        const signupEmailEl = document.getElementById('signupEmail');
        const signinEmailEl = document.getElementById('signinEmail');
        if (signupEmailEl) signupEmailEl.value = emailDecoded;
        if (signinEmailEl) signinEmailEl.value = emailDecoded;
      } catch {}
    }

    const errorCode = hashParams.get('error_code') || hashParams.get('error') ||
                      searchParams.get('error_code') || searchParams.get('error');
    const rawErrorDesc = hashParams.get('error_description') || searchParams.get('error_description');

    const type = hashParams.get('type') || searchParams.get('type');
    const hasAuthTokens = rawHash.includes('access_token=') || rawSearch.includes('code=');

    isRecoveryCallback = (type === 'recovery');
    isAuthCallback = !errorCode && !rawErrorDesc && !isRecoveryCallback && (
      type === 'signup' || type === 'magiclink' || type === 'email_change' || type === 'invite' || hasAuthTokens
    );

    // 2. Handle Errors (Expired or Invalid Authentication Links)
    if (errorCode || rawErrorDesc) {
      let msg = 'This authentication link is invalid or has expired. Please request a new link.';
      if (rawErrorDesc && typeof rawErrorDesc === 'string') {
        const trimmed = rawErrorDesc.trim();
        if (trimmed.length > 0) msg = trimmed;
      }
      showAlert('error', msg);
      // Clean error parameters while preserving returnUrl and navigation state
      cleanAuthUrl(true, true);
      isAuthCallback = false;
      isRecoveryCallback = false;
      switchView('viewSignIn', false);
      return;
    }

    // 3. Handle Password Recovery Callback
    if (isRecoveryCallback) {
      // Preserve recovery context in URL until updateUser({ password }) completes!
      switchView('viewReset');
      showAlert('info', 'Please set your new password below.');
    } else if (isAuthCallback) {
      // Transitional notice for incoming signup confirmation or magic-link callback
      if (type === 'magiclink') {
        showAlert('info', 'Verifying your sign-in link...');
      } else {
        showAlert('info', 'Confirming your account verification...');
      }
    }

    const client = window.dfAuth ? window.dfAuth.getClient() : null;
    if (!client) return;

    // 4. Attach Supabase Auth State Change Listener
    client.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        switchView('viewReset');
        showAlert('info', 'Please enter your new password.');
        return;
      }

      // Guard: Do not interrupt recovery form
      if (isRecoveryCallback || (viewReset && viewReset.style.display === 'block')) {
        switchView('viewReset');
        return;
      }

      // Cross-tab confirmation detection: check if currently waiting on the confirmation screen
      const isAwaitingConfirmation = viewConfirmationSent && viewConfirmationSent.style.display === 'block';

      if (event === 'SIGNED_IN' && session?.user) {
        // Only treat SIGNED_IN as a callback when the initial URL indicates an incoming callback.
        // Interactive password logins are handled by signinForm without listener pre-emption.
        if (isAuthCallback) {
          handleAuthSuccess(session, 'callback');
        } else if (isAwaitingConfirmation) {
          showAlert('success', 'Your account has been confirmed. Welcome to Dendra Folio.');
          handleAuthSuccess(session, 'existing_session');
        }
        return;
      }

      if (event === 'INITIAL_SESSION' && session?.user) {
        // Distinguish newly processed callback from existing persisted session!
        if (isAuthCallback) {
          handleAuthSuccess(session, 'callback');
        } else if (isAwaitingConfirmation) {
          showAlert('success', 'Your account has been confirmed. Welcome to Dendra Folio.');
          handleAuthSuccess(session, 'existing_session');
        } else {
          handleAuthSuccess(session, 'existing_session');
        }
        return;
      }

      if (event === 'SIGNED_OUT') {
        authNavigationCompleted = false;
        isAuthCallback = false;
        isRecoveryCallback = false;
        switchView('viewSignIn', false);
      }
    });

    // Detect cross-tab confirmation when the reader switches back to this tab
    window.addEventListener('focus', async () => {
      if (viewConfirmationSent && viewConfirmationSent.style.display === 'block' && !authNavigationCompleted) {
        try {
          const { data } = await client.auth.getSession();
          if (data?.session?.user) {
            showAlert('success', 'Your account has been confirmed. Welcome to Dendra Folio.');
            handleAuthSuccess(data.session, 'existing_session');
          }
        } catch {}
      }
    });

    // 5. Handle case where Supabase established session BEFORE listener was registered
    try {
      const { data } = await client.auth.getSession();
      if (data?.session?.user && !authNavigationCompleted) {
        if (isRecoveryCallback) {
          switchView('viewReset');
        } else if (isAuthCallback) {
          handleAuthSuccess(data.session, 'callback');
        } else {
          handleAuthSuccess(data.session, 'existing_session');
        }
      } else if (!data?.session?.user && !isRecoveryCallback && !errorCode && !rawErrorDesc) {
        if (targetViewParam === 'signup') {
          switchView('viewSignUp', false);
        } else {
          switchView('viewSignIn');
        }
      }
    } catch {
      if (!isRecoveryCallback) {
        if (targetViewParam === 'signup') {
          switchView('viewSignUp', false);
        } else {
          switchView('viewSignIn');
        }
      }
    }
  }

  // Run when DOM is ready
  document.addEventListener('DOMContentLoaded', initAuthState);

})();

