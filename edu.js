/* ═══════════════════════════════════════════════
   EDUGRAM · edu_4.js — Full Application Logic
   Simulated data interactions via JS objects & DOM
═══════════════════════════════════════════════ */

'use strict';

/* ══════════════════════════════════════════════
   FEATURE 4 — MOCK JWT & PSEUDO-HASH UTILITIES
══════════════════════════════════════════════ */

/**
 * Pseudo-hash: XOR-based deterministic hash → base64-like string.
 * Not cryptographic — for frontend simulation only.
 */
function pseudoHash(password, salt) {
  const str = salt + ':' + password;
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const chr = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + chr;
    hash |= 0;
  }
  // Convert to a base64-like hex string
  const hex = Math.abs(hash).toString(16).padStart(8, '0');
  return btoa(salt + '$' + hex).replace(/=/g, '');
}

/**
 * Verify a plain-text password against a stored pseudo-hash.
 */
function verifyHash(password, storedHash) {
  try {
    const decoded = atob(storedHash);
    const [salt] = decoded.split('$');
    return pseudoHash(password, salt) === storedHash;
  } catch { return false; }
}

/**
 * Generate a mock JWT (header.payload.signature, all base64).
 * Structure mirrors real JWT but is NOT cryptographically secure.
 */
function generateMockJWT(user) {
  const header  = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = btoa(JSON.stringify({
    sub:   user.id,
    email: user.email,
    role:  user.role,
    iat:   Math.floor(Date.now() / 1000),
    exp:   Math.floor(Date.now() / 1000) + 3600, // 1-hour expiry
    jti:   'edugram-' + Math.random().toString(36).slice(2),
  }));
  // Simulated HMAC-SHA256 signature (not real)
  const sig = btoa('edugram-mock-sig-' + user.id).replace(/=/g, '');
  return `${header}.${payload}.${sig}`;
}

/**
 * Decode and validate a mock JWT from sessionStorage.
 * Returns the payload object, or null if invalid / expired.
 */
function decodeMockJWT(token) {
  try {
    const [, payloadB64] = token.split('.');
    const payload = JSON.parse(atob(payloadB64));
    if (payload.exp < Math.floor(Date.now() / 1000)) return null; // expired
    return payload;
  } catch { return null; }
}

/* ──────────────────────────────────────────────
   FEATURE 1 — localStorage PERSISTENCE HELPERS
────────────────────────────────────────────── */
const LS_KEYS = {
  users:       'edugram_users',
  assignments: 'edugram_assignments',
  submissions: 'edugram_submissions',
  drafts:      'edugram_drafts',
  session:     'edugram_session',   // stores the mock JWT
};

function lsSave(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { console.warn('LS write failed', e); }
}
function lsLoad(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw !== null ? JSON.parse(raw) : fallback;
  } catch { return fallback; }
}

/* ─── Seed default hashed passwords ─── */
function createSeedUsers() {
  const salt1 = 'edugram2026';
  const salt2 = 'edugram2026';
  return [
    {
      id: 'u_student_demo',
      email: 'frank@edugram.edu',
      passwordHash: pseudoHash('student123', salt1),
      salt: salt1,
      role: 'student',
      firstName: 'Frank Lawrence',
      lastName: 'Episcope',
      studentId: '2026-00001',
      section: 'BSIT-WMT 2-1',
    },
    {
      id: 'u_teacher_demo',
      email: 'peoro@edugram.edu',
      passwordHash: pseudoHash('teacher123', salt2),
      salt: salt2,
      role: 'teacher',
      firstName: 'Sir. Michael',
      lastName: 'Peoro',
      employeeId: 'FAC-2026-001',
    },
  ];
}

/* ─── Simulated User Database ─── */
let USERS = lsLoad(LS_KEYS.users, null) || createSeedUsers();

/* ─── Simulated Assignments Database ─── */
let ASSIGNMENTS = lsLoad(LS_KEYS.assignments, []);

/* ─── Simulated Submissions ─── */
let SUBMISSIONS = lsLoad(LS_KEYS.submissions, []);

/* ─── Simulated Drafts ─── */
let DRAFTS = lsLoad(LS_KEYS.drafts, {});

/* ─── Notifications ─── */
let NOTIFICATIONS = [];

/* ─── App State ─── */
let state = {
  currentUser: null,
  studentPanel: 's-overview',
  teacherPanel: 't-overview',
  checkCount: 0,
  feedbackModal: { submissionId: null },
  editAssignmentId: null,
};

/* ─── Persist helpers (call after any mutation) ─── */
function persistUsers()       { lsSave(LS_KEYS.users,       USERS); }
function persistAssignments() { lsSave(LS_KEYS.assignments, ASSIGNMENTS); }
function persistSubmissions() { lsSave(LS_KEYS.submissions, SUBMISSIONS); }
function persistDrafts()      { lsSave(LS_KEYS.drafts,      DRAFTS); }
function persistCurrentUser() {
  if (state.currentUser) {
    const token = generateMockJWT(state.currentUser);
    sessionStorage.setItem(LS_KEYS.session, token);
    // Store full user data alongside JWT for re-hydration
    sessionStorage.setItem('edugram_user_cache', JSON.stringify(state.currentUser));
  }
}

/* ══════════════════════════════════════════════
   INITIALIZATION
══════════════════════════════════════════════ */
document.addEventListener('DOMContentLoaded', () => {
  initAuth();
  initStudentDashboard();
  initTeacherDashboard();
  initEditor();
  initNotifications();
  initProfile();
  initPeopleManagement();
  initAdminDashboard();

  /* ── FEATURE 1: Auto-login from persisted session ── */
  const storedToken = sessionStorage.getItem(LS_KEYS.session);
  const cachedUser  = sessionStorage.getItem('edugram_user_cache');
  if (storedToken && cachedUser) {
    const payload = decodeMockJWT(storedToken);
    if (payload) {
      try {
        const user = JSON.parse(cachedUser);
        state.currentUser = user;
        enterDashboard(user);
        /* FEATURE 1: Focus dashboard topbar title after auto-login */
        requestAnimationFrame(() => {
          const titleEl = document.getElementById('student-panel-title')
                       || document.getElementById('teacher-panel-title')
                       || document.getElementById('admin-panel-title');
          if (titleEl) {
            titleEl.setAttribute('tabindex', '-1');
            titleEl.focus({ preventScroll: true });
          }
        });
      } catch { /* corrupt cache – stay on auth screen */ }
    } else {
      // JWT expired — clean up
      sessionStorage.removeItem(LS_KEYS.session);
      sessionStorage.removeItem('edugram_user_cache');
    }
  }
});

/* ══════════════════════════════════════════════
   AUTH
══════════════════════════════════════════════ */
function initAuth() {
  // ── Role pill switching ──
  const roleLabels = { student: 'Student', teacher: 'Teacher', admin: 'Admin', super_admin: 'Super Admin' };
  document.querySelectorAll('.role-pill').forEach(pill => {
    pill.addEventListener('click', () => {
      document.querySelectorAll('.role-pill').forEach(p => p.classList.remove('active'));
      pill.classList.add('active');
      const role = pill.dataset.role;
      document.getElementById('role-select').value = role;
      const label = roleLabels[role] || role;
      document.getElementById('login-btn').textContent = `Sign In as ${label}`;
      document.getElementById('login-title').textContent = `${label} Sign In`;
    });
  });
  // Set initial role-select value to student
  document.getElementById('role-select').value = 'student';

  // ── View switching: login ↔ register ──
  document.getElementById('go-register-link').addEventListener('click', e => {
    e.preventDefault();
    document.getElementById('login-view').classList.remove('active');
    document.getElementById('register-view').classList.add('active');
  });
  document.getElementById('go-login-link').addEventListener('click', e => {
    e.preventDefault();
    document.getElementById('register-view').classList.remove('active');
    document.getElementById('login-view').classList.add('active');
  });

  // Demo buttons — auto-fill email, password, and set role pill
  document.querySelectorAll('.demo-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.getElementById('login-email').value = btn.dataset.email;
      document.getElementById('login-password').value = btn.dataset.pass;
      // activate matching role pill
      document.querySelectorAll('.role-pill').forEach(p => {
        p.classList.toggle('active', p.dataset.role === btn.dataset.role);
      });
      document.getElementById('role-select').value = btn.dataset.role;
      const label = roleLabels[btn.dataset.role] || btn.dataset.role;
      document.getElementById('login-btn').textContent = `Sign In as ${label}`;
      document.getElementById('login-title').textContent = `${label} Sign In`;
    });
  });

  // Login
  document.getElementById('login-btn').addEventListener('click', handleLogin);
  document.getElementById('login-password').addEventListener('keydown', e => { if (e.key === 'Enter') handleLogin(); });

  // Register
  document.getElementById('register-btn').addEventListener('click', handleRegister);

  // Logout
  document.getElementById('student-logout').addEventListener('click', () => logout('student'));
  document.getElementById('teacher-logout').addEventListener('click', () => logout('teacher'));

  // ── PROMPT 1: Password show/hide toggles ──
  document.querySelectorAll('.pw-toggle').forEach(btn => {
    btn.addEventListener('click', () => {
      const input = document.getElementById(btn.dataset.target);
      const isPassword = input.type === 'password';
      input.type = isPassword ? 'text' : 'password';
      btn.querySelector('.eye-show').style.display = isPassword ? 'none' : '';
      btn.querySelector('.eye-hide').style.display = isPassword ? '' : 'none';
      btn.setAttribute('aria-label', isPassword ? 'Hide password' : 'Show password');
    });
  });

  // ── PROMPT 1: Real-time validation ──
  const loginEmail = document.getElementById('login-email');
  loginEmail.addEventListener('blur', () => validateEmail(loginEmail));
  loginEmail.addEventListener('input', () => { if (loginEmail.classList.contains('input-invalid')) validateEmail(loginEmail); });

  const regEmail = document.getElementById('reg-email');
  regEmail.addEventListener('blur', () => validateEmail(regEmail));
  regEmail.addEventListener('input', () => { if (regEmail.classList.contains('input-invalid')) validateEmail(regEmail); });

  const regPassword = document.getElementById('reg-password');
  regPassword.addEventListener('input', () => validatePassword(regPassword));

  // ── PROMPT 2: Escape key closes active modals ──
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      const openModal = document.querySelector('.modal:not(.hidden)');
      if (openModal) closeTopModal(openModal);
    }
  });
}

function getActiveRole(formId) {
  const selectId = formId === 'login-form' ? 'role-select' : 'reg-role-select';
  return document.getElementById(selectId)?.value || '';
}

function handleLogin() {
  const email = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;
  const role = getActiveRole('login-form');
  const errEl = document.getElementById('login-error');
  const btn = document.getElementById('login-btn');
  errEl.classList.add('hidden');

  if (!email || !password) { showError(errEl, 'Please enter email and password.'); return; }
  if (!role) { showError(errEl, 'Please select a role (Student or Teacher).'); return; }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    showError(errEl, 'Please enter a valid email address.');
    document.getElementById('login-email').classList.add('input-invalid');
    return;
  }

  setButtonLoading(btn, true, 'Signing in…');

  setTimeout(() => {
    try {
      // ── FEATURE 4: Look up user and verify pseudo-hashed password ──
      let user = USERS.find(u => u.email === email && u.role === role);

      if (user) {
        // Registered user — verify hash
        const valid = user.passwordHash
          ? verifyHash(password, user.passwordHash)
          : (user.password === password); // legacy plain-text fallback

        if (!valid) {
          setButtonLoading(btn, false);
          showError(errEl, 'Incorrect password. Please try again.');
          return;
        }
      } else {
        // No matching user — create ephemeral session (demo / guest flow)
        const salt = 'sess' + Date.now();
        user = {
          id: 'u' + Date.now(),
          email, role,
          firstName: role.charAt(0).toUpperCase() + role.slice(1),
          lastName: 'User',
          passwordHash: pseudoHash(password, salt),
          salt,
        };
      }

      // ── FEATURE 4: Generate mock JWT and store in sessionStorage ──
      const token = generateMockJWT(user);
      sessionStorage.setItem(LS_KEYS.session, token);
      sessionStorage.setItem('edugram_user_cache', JSON.stringify(user));

      state.currentUser = user;
      persistCurrentUser();

      setButtonLoading(btn, false);
      enterDashboard(user);

      /* FEATURE 1: Focus dashboard topbar title after login */
      requestAnimationFrame(() => {
        const titleEl = document.getElementById('student-panel-title')
                     || document.getElementById('teacher-panel-title')
                     || document.getElementById('admin-panel-title');
        if (titleEl) {
          titleEl.setAttribute('tabindex', '-1');
          titleEl.focus({ preventScroll: true });
        }
      });

    } catch(e) {
      setButtonLoading(btn, false);
      showError(errEl, 'Authentication failed. Please try again.');
    }
  }, 900);
}

function handleRegister() {
  const first = document.getElementById('reg-first').value.trim();
  const last = document.getElementById('reg-last').value.trim();
  const email = document.getElementById('reg-email').value.trim();
  const id = document.getElementById('reg-id').value.trim();
  const pass = document.getElementById('reg-password').value;
  const role = getActiveRole('register-form');
  const errEl = document.getElementById('register-error');
  const succEl = document.getElementById('register-success');
  const btn = document.getElementById('register-btn');
  errEl.classList.add('hidden'); succEl.classList.add('hidden');

  if (!first || !last || !email || !id || !pass) { showError(errEl, 'Please fill in all fields.'); return; }
  if (!role) { showError(errEl, 'Please select a role (Student or Teacher).'); return; }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    showError(errEl, 'Please enter a valid email address.');
    document.getElementById('reg-email').classList.add('input-invalid');
    return;
  }
  if (pass.length < 8) { showError(errEl, 'Password must be at least 8 characters.'); return; }
  if (USERS.find(u => u.email === email)) { showError(errEl, 'This email is already registered.'); return; }

  setButtonLoading(btn, true, 'Creating account…');

  setTimeout(() => {
    // ── FEATURE 4: Pseudo-hash the password before storing ──
    const salt = 'edugram' + Date.now();
    const newUser = {
      id: 'u' + Date.now(),
      email,
      passwordHash: pseudoHash(pass, salt),
      salt,
      role,
      firstName: first, lastName: last,
      studentId: id
    };
    USERS.push(newUser);
    persistUsers();

    // ── FEATURE 4: Issue mock JWT on registration and store in sessionStorage ──
    const token = generateMockJWT(newUser);
    sessionStorage.setItem(LS_KEYS.session, token);
    sessionStorage.setItem('edugram_user_cache', JSON.stringify(newUser));

    setButtonLoading(btn, false);
    succEl.textContent = `Account created for ${first}! You can now sign in.`;
    succEl.classList.remove('hidden');
    setTimeout(() => {
      document.getElementById('register-view').classList.remove('active');
      document.getElementById('login-view').classList.add('active');
      document.getElementById('login-email').value = email;
    }, 2000);
  }, 800);
}

function enterDashboard(user) {
  showScreen('auth-screen', false);
  if (user.role === 'student') {
    showScreen('student-screen', true);
    loadStudentDashboard(user);
  } else if (user.role === 'teacher') {
    showScreen('teacher-screen', true);
    loadTeacherDashboard(user);
  } else if (user.role === 'admin' || user.role === 'super_admin') {
    showScreen('admin-screen', true);
    loadAdminDashboard(user);
  }
}

function logout(role) {
  state.currentUser = null;
  // ── FEATURE 1 & 4: Clear JWT session on logout ──
  sessionStorage.removeItem(LS_KEYS.session);
  sessionStorage.removeItem('edugram_user_cache');
  showScreen(role + '-screen', false);
  showScreen('auth-screen', true);
  document.getElementById('login-email').value = '';
  document.getElementById('login-password').value = '';
  document.getElementById('login-error').classList.add('hidden');
}

function showScreen(id, show) {
  const el = document.getElementById(id);
  if (show) { el.classList.add('active'); }
  else { el.classList.remove('active'); }
}

function showError(el, msg) {
  el.textContent = msg;
  el.classList.remove('hidden');
}

/* ── PROMPT 1: Input Validation Helpers ── */
function validateEmail(input) {
  const val = input.value.trim();
  const ok = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val);
  input.classList.toggle('input-invalid', val.length > 0 && !ok);
  input.classList.toggle('input-valid', ok);
  let hint = input.parentElement.querySelector('.field-hint');
  if (!hint) {
    hint = document.createElement('span');
    hint.className = 'field-hint';
    input.parentElement.appendChild(hint);
  }
  if (val.length === 0) { hint.textContent = ''; hint.className = 'field-hint'; }
  else if (ok)  { hint.textContent = '✓ Looks good'; hint.className = 'field-hint valid'; }
  else          { hint.textContent = 'Enter a valid email address'; hint.className = 'field-hint invalid'; }
}

function validatePassword(input) {
  const val = input.value;
  const ok = val.length >= 8;
  input.classList.toggle('input-invalid', val.length > 0 && !ok);
  input.classList.toggle('input-valid', ok);
  let hint = input.closest('.password-wrap')?.parentElement?.querySelector('.field-hint') ||
             input.parentElement.querySelector('.field-hint');
  if (!hint) {
    hint = document.createElement('span');
    hint.className = 'field-hint';
    (input.closest('.password-wrap') || input).insertAdjacentElement('afterend', hint);
  }
  if (val.length === 0) { hint.textContent = ''; hint.className = 'field-hint'; }
  else if (ok)  { hint.textContent = '✓ Strong enough'; hint.className = 'field-hint valid'; }
  else          { hint.textContent = `${8 - val.length} more character${8 - val.length !== 1 ? 's' : ''} needed`; hint.className = 'field-hint invalid'; }
}

function setButtonLoading(btn, loading, originalText) {
  if (loading) {
    btn._originalHTML = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `<span class="btn-loading-inner"><span class="btn-spinner"></span>${originalText || 'Please wait…'}</span>`;
  } else {
    btn.disabled = false;
    btn.innerHTML = btn._originalHTML || originalText || btn.textContent;
  }
}

/* ── PROMPT 2: Modal Escape + Focus Trap ── */
function closeTopModal(modal) {
  modal.classList.add('hidden');
  modal.removeAttribute('aria-modal');
  // restore body scroll
  document.body.style.overflow = '';
}

function openModalAccessible(modal) {
  modal.classList.remove('hidden');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('role', 'dialog');
  document.body.style.overflow = 'hidden';
  // Focus first focusable element
  const focusable = modal.querySelectorAll('input, select, textarea, button, [tabindex]:not([tabindex="-1"])');
  if (focusable.length) focusable[0].focus();
  // Focus trap
  modal._trapHandler = e => trapFocus(e, modal);
  modal.addEventListener('keydown', modal._trapHandler);
}

function closeModalAccessible(modal) {
  modal.classList.add('hidden');
  modal.removeAttribute('aria-modal');
  document.body.style.overflow = '';
  if (modal._trapHandler) {
    modal.removeEventListener('keydown', modal._trapHandler);
    modal._trapHandler = null;
  }
}

function trapFocus(e, modal) {
  if (e.key !== 'Tab') return;
  const focusable = Array.from(modal.querySelectorAll('input, select, textarea, button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'));
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (e.shiftKey) {
    if (document.activeElement === first) { e.preventDefault(); last.focus(); }
  } else {
    if (document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
}

/* ══════════════════════════════════════════════
   STUDENT DASHBOARD
══════════════════════════════════════════════ */
function initStudentDashboard() {
  // Sidebar navigation
  document.querySelectorAll('#student-sidebar .nav-item').forEach(item => {
    item.addEventListener('click', e => {
      e.preventDefault();
      switchStudentPanel(item.dataset.panel);
    });
  });

  // Card quick links
  document.addEventListener('click', e => {
    const link = e.target.closest('.s-nav-link');
    if (link) { e.preventDefault(); switchStudentPanel(link.dataset.panel); }
  });

  // Mobile menu
  document.getElementById('student-menu-toggle').addEventListener('click', () => {
    document.getElementById('student-sidebar').classList.toggle('open');
  });

  // Assignment filter
  document.querySelectorAll('#s-assignments .filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#s-assignments .filter-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      renderStudentAssignments(btn.dataset.filter);
    });
  });
}

function renderStudentDeadlines() {
  const list = document.querySelector('.deadline-list');
  if (!list || !state.currentUser) return;
  const pending = ASSIGNMENTS.filter(a => getAssignmentStatus(a) === 'pending' || getAssignmentStatus(a) === 'overdue');
  pending.sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate));
  const top = pending.slice(0, 3);
  if (top.length === 0) {
    list.innerHTML = '<div style="padding:1rem;color:var(--gray-400);font-size:.85rem;font-style:italic;">No upcoming deadlines! 🎉</div>';
    return;
  }
  list.innerHTML = top.map(a => {
    const due = new Date(a.dueDate);
    const isOverdue = due < new Date();
    const dueStr = due.toLocaleDateString('en-PH', { month: 'short', day: 'numeric' });
    const badgeClass = isOverdue ? 'urgent' : '';
    const badgeLabel = isOverdue ? 'Overdue' : 'Pending';
    return `
      <div class="deadline-item ${badgeClass}">
        <div class="deadline-dot"></div>
        <div class="deadline-info">
          <span class="deadline-title">${a.title}</span>
          <span class="deadline-sub">Due: ${dueStr}</span>
        </div>
        <span class="deadline-badge ${badgeClass}">${badgeLabel}</span>
      </div>`;
  }).join('');
}

function renderStudentActivity() {
  const list = document.querySelector('.activity-list');
  if (!list || !state.currentUser) return;
  let mySubs = SUBMISSIONS.filter(s => s.studentId === state.currentUser.id);
  mySubs.sort((a, b) => new Date(b.submittedAt) - new Date(a.submittedAt));
  const top = mySubs.slice(0, 3);
  if (top.length === 0) {
    list.innerHTML = '<div style="padding:1rem;color:var(--gray-400);font-size:.85rem;font-style:italic;">No recent activity.</div>';
    return;
  }
  list.innerHTML = top.map(s => {
    const a = ASSIGNMENTS.find(x => x.id === s.assignmentId);
    const title = a ? a.title : 'Assignment';
    const dateStr = new Date(s.submittedAt).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    return `
      <div class="activity-item">
        <div class="activity-icon submit">
          <svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M3 17a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zM6.293 6.707a1 1 0 010-1.414l3-3a1 1 0 011.414 0l3 3a1 1 0 01-1.414 1.414L11 5.414V13a1 1 0 11-2 0V5.414L7.707 6.707a1 1 0 01-1.414 0z" clip-rule="evenodd"/></svg>
        </div>
        <div class="activity-text">
          <span>Submitted <em>${title}</em></span>
          <time>${dateStr}</time>
        </div>
      </div>`;
  }).join('');
}

function updateStudentStats() {
  if (!state.currentUser) return;
  const total = ASSIGNMENTS.length;
  const mySubmissions = SUBMISSIONS.filter(s => s.studentId === state.currentUser.id);
  const submitted = mySubmissions.length;
  const pending = total - submitted;
  const feedback = mySubmissions.filter(s => s.status === 'graded').length;
  // Update welcome banner counts
  document.getElementById('pending-count').textContent = Math.max(0, pending);
  document.getElementById('feedback-count').textContent = feedback;
  // Update the 4 stat cards
  const elTotal = document.getElementById('s-total-assignments');
  const elSub   = document.getElementById('s-submitted');
  const elPend  = document.getElementById('s-pending');
  const elFeed  = document.getElementById('s-feedback');
  if (elTotal) elTotal.textContent = total;
  if (elSub)   elSub.textContent   = submitted;
  if (elPend)  elPend.textContent  = Math.max(0, pending);
  if (elFeed)  elFeed.textContent  = feedback;
}

function loadStudentDashboard(user) {
  const displayName = user.firstName;
  document.getElementById('student-welcome-name').textContent = displayName;
  document.getElementById('student-name').textContent = user.firstName + ' ' + user.lastName;
  document.getElementById('student-avatar').textContent = user.firstName[0];
  updateStudentStats();
  renderStudentAssignments('all');
  renderSubmissionHistory();
  renderStudentFeedback();
  populateAssignmentSelect();
  renderStudentDeadlines();
  renderStudentActivity();
}

function switchStudentPanel(panelId) {
  document.querySelectorAll('#student-sidebar .nav-item').forEach(item => {
    item.classList.toggle('active', item.dataset.panel === panelId);
  });
  document.querySelectorAll('#student-main .panel').forEach(panel => {
    panel.classList.toggle('active', panel.id === panelId);
  });
  const titles = {
    's-overview': 'Overview',
    's-assignments': 'Assignments',
    's-editor': 'Writing Editor',
    's-history': 'Submission History',
    's-feedback': 'Teacher Feedback',
    's-profile': 'My Profile',
  };
  document.getElementById('student-panel-title').textContent = titles[panelId] || '';
  state.studentPanel = panelId;
  document.getElementById('student-sidebar').classList.remove('open');
  // Auto-refresh each panel when navigated to
  if (panelId === 's-profile')     populateStudentProfile();
  if (panelId === 's-feedback')    renderStudentFeedback();
  if (panelId === 's-history')     renderSubmissionHistory();
  if (panelId === 's-assignments') renderStudentAssignments('all');
}

function getStudentSubmission(assignmentId) {
  if (!state.currentUser) return null;
  return SUBMISSIONS.find(s => s.assignmentId === assignmentId && s.studentId === state.currentUser.id) || null;
}

function getAssignmentStatus(assignment) {
  const sub = getStudentSubmission(assignment.id);
  if (!sub) {
    const due = new Date(assignment.dueDate);
    if (due < new Date()) return 'overdue';
    return 'pending';
  }
  if (sub.status === 'graded') return 'graded';
  return 'submitted';
}

function renderStudentAssignments(filter = 'all') {
  const grid = document.getElementById('student-assignment-grid');
  let assignments = ASSIGNMENTS;
  if (filter !== 'all') {
    assignments = ASSIGNMENTS.filter(a => getAssignmentStatus(a) === filter);
  }
  if (assignments.length === 0) {
    grid.innerHTML = EMPTY_STATES.noAssignments(); // FEATURE 2
    return;
  }
  grid.innerHTML = assignments.map(a => {
    const status = getAssignmentStatus(a);
    const badgeMap = { pending: ['badge-pending', 'Pending'], submitted: ['badge-submitted', 'Submitted'], graded: ['badge-graded', 'Graded'], overdue: ['badge-overdue', 'Overdue'] };
    const [badgeClass, badgeLabel] = badgeMap[status] || ['badge-pending', 'Pending'];
    const dueFormatted = new Date(a.dueDate).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' });
    const actionLabel = status === 'pending' ? 'Start Writing' : status === 'overdue' ? 'Late Submit' : 'View Draft';
    return `
      <div class="assignment-card" data-id="${a.id}">
        <div class="ac-header">
          <span class="ac-title">${a.title}</span>
          <span class="ac-badge ${badgeClass}">${badgeLabel}</span>
        </div>
        <div class="ac-subject">${a.subject} · ${a.type.charAt(0).toUpperCase() + a.type.slice(1)}</div>
        <div class="ac-desc">${a.description}</div>
        <div class="ac-footer">
          <span class="ac-due">Due: <strong>${dueFormatted}</strong></span>
          <span class="ac-action open-editor" data-id="${a.id}">${actionLabel} →</span>
        </div>
      </div>`;
  }).join('');

  grid.querySelectorAll('.open-editor').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      openEditorForAssignment(btn.dataset.id);
    });
  });
}

function openEditorForAssignment(id) {
  switchStudentPanel('s-editor');
  const select = document.getElementById('assignment-select');
  select.value = id;
  select.dispatchEvent(new Event('change'));
}

function renderSubmissionHistory() {
  const tbody = document.getElementById('history-tbody');
  if (!state.currentUser) return;
  const mySubs = SUBMISSIONS.filter(s => s.studentId === state.currentUser.id);
  if (mySubs.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:var(--gray-300);font-style:italic;padding:2rem">No submissions yet</td></tr>';
    return;
  }
  tbody.innerHTML = mySubs.map(s => {
    const a = ASSIGNMENTS.find(x => x.id === s.assignmentId);
    const dt = new Date(s.submittedAt).toLocaleString('en-PH', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    const statusHtml = s.status === 'graded'
      ? `<span class="ac-badge badge-graded">Graded · ${s.grade}</span>`
      : `<span class="ac-badge badge-submitted">Awaiting Review</span>`;
    return `
      <tr>
        <td><strong>${a ? a.title : 'Unknown'}</strong></td>
        <td>v${s.version}</td>
        <td>${dt}</td>
        <td>${statusHtml}</td>
        <td><button class="ac-action" style="background:var(--blue-light);color:var(--navy);padding:.3rem .6rem;border-radius:6px;font-size:.75rem;font-weight:600;" onclick="previewSubmission('${s.id}')">View</button></td>
      </tr>`;
  }).join('');
}

function renderStudentFeedback() {
  const list = document.getElementById('student-feedback-list');
  if (!state.currentUser) return;
  const graded = SUBMISSIONS.filter(s => s.studentId === state.currentUser.id && s.status === 'graded');
  if (graded.length === 0) {
    list.innerHTML = EMPTY_STATES.noFeedback(); // FEATURE 2
    return;
  }
  list.innerHTML = graded.map(s => {
    const a = ASSIGNMENTS.find(x => x.id === s.assignmentId);
    const teacherId = a ? a.teacherId : null;
    const teacher = USERS.find(u => u.id === teacherId);
    const teacherName = teacher ? `Prof. ${teacher.lastName}` : 'Instructor';
    // FEATURE 3: relative timestamp for feedback
    const dt = s.feedbackAt ? relativeTime(s.feedbackAt) : '';
    const dtFull = s.feedbackAt ? new Date(s.feedbackAt).toLocaleDateString('en-PH', { month: 'long', day: 'numeric', year: 'numeric' }) : '';

    const replies = s.replies || [];
    // FEATURE 3: render replies with social cues
    const repliesHTML = replies.length
      ? replies.map((r, idx) => renderReplyBubble(s.id, idx, r, idx === replies.length - 1)).join('')
      : '<p style="font-size:.8rem;color:var(--gray-400);font-style:italic;margin:0">No replies yet. Be the first to respond.</p>';

    return `
      <div class="feedback-card" data-sub-id="${s.id}">
        <div class="feedback-card-header">
          <h4>${a ? a.title : 'Assignment'}</h4>
          <span class="feedback-grade">${s.grade}</span>
        </div>
        <div class="feedback-body">
          <div class="feedback-meta">
            From: ${teacherName}
            ${dt ? `· <span title="${dtFull}" style="cursor:help">${dt}</span>` : ''}
          </div>
          <!-- FEATURE 3: Read receipt on feedback itself -->
          <div class="feedback-read-receipt">✓✓ Seen</div>
          <div class="feedback-text">${s.feedback || 'No written feedback provided.'}</div>
        </div>
        <div class="feedback-thread">
          <div class="thread-label">Replies</div>
          <div class="thread-replies" id="thread-replies-${s.id}">
            ${repliesHTML}
          </div>
          <div class="thread-compose">
            <textarea id="reply-input-${s.id}" placeholder="Write your reply to the feedback…" rows="2" aria-label="Reply to teacher feedback"></textarea>
            <button class="btn-send-reply" onclick="sendFeedbackReply('${s.id}')">
              <svg viewBox="0 0 20 20" fill="currentColor" style="display:inline;width:13px;height:13px;margin-right:.3rem"><path d="M10.894 2.553a1 1 0 00-1.788 0l-7 14a1 1 0 001.169 1.409l5-1.429A1 1 0 009 15.571V11a1 1 0 112 0v4.571a1 1 0 00.725.962l5 1.428a1 1 0 001.17-1.408l-7-14z"/></svg>
              Send Reply
            </button>
          </div>
        </div>
      </div>`;
  }).join('');
}

/* ── Reply to teacher feedback with social cues (Feature 3) ── */
function sendFeedbackReply(submissionId) {
  const textarea = document.getElementById(`reply-input-${submissionId}`);
  const replyText = textarea ? textarea.value.trim() : '';
  if (!replyText) { textarea.focus(); return; }
  const sub = SUBMISSIONS.find(x => x.id === submissionId);
  if (!sub) return;
  sub.replies = sub.replies || [];
  const userName = state.currentUser ? `${state.currentUser.firstName} ${state.currentUser.lastName}` : 'Student';
  sub.replies.push({
    author: userName,
    text: replyText,
    timestamp: new Date().toISOString(), // FEATURE 3: store ISO for relative time
    time: new Date().toLocaleDateString('en-PH', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }),
    reactions: {},
  });
  persistSubmissions(); // FEATURE 1

  // Re-render replies with social cues
  const repliesEl = document.getElementById(`thread-replies-${submissionId}`);
  if (repliesEl) {
    repliesEl.innerHTML = sub.replies.map((r, idx) =>
      renderReplyBubble(submissionId, idx, r, idx === sub.replies.length - 1)).join('');
  }
  if (textarea) textarea.value = '';
}

/* ──────────────────────────────────────────────
   FEATURE 3 — SOCIAL CUES: RELATIVE TIMESTAMPS, READ RECEIPTS, EMOJI REACTIONS
────────────────────────────────────────────── */

/**
 * Convert an ISO timestamp to a relative string like "Just now", "2 hrs ago".
 */
function relativeTime(isoString) {
  if (!isoString) return '';
  const diff = Math.floor((Date.now() - new Date(isoString).getTime()) / 1000);
  if (diff <  60)  return 'Just now';
  if (diff <  3600) return `${Math.floor(diff / 60)} min ago`;
  if (diff <  86400) return `${Math.floor(diff / 3600)} hr${Math.floor(diff / 3600) > 1 ? 's' : ''} ago`;
  if (diff < 604800) return `${Math.floor(diff / 86400)} day${Math.floor(diff / 86400) > 1 ? 's' : ''} ago`;
  return new Date(isoString).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' });
}

const REACTION_EMOJIS = ['👍', '💡', '📝'];

/**
 * Render a reaction picker row for a given reply.
 * @param {string} submissionId
 * @param {number} replyIdx
 * @param {object} reply - reply object with optional .reactions map
 */
function renderReactionPicker(submissionId, replyIdx) {
  return `
    <div class="reaction-row" data-sub="${submissionId}" data-idx="${replyIdx}">
      ${REACTION_EMOJIS.map(emoji => `
        <button class="reaction-btn" data-emoji="${emoji}"
          onclick="addReaction('${submissionId}', ${replyIdx}, '${emoji}')"
          aria-label="React with ${emoji}">
          ${emoji}
        </button>`).join('')}
    </div>`;
}

/**
 * Render a single reply bubble with social cues.
 */
function renderReplyBubble(submissionId, replyIdx, r, isLast) {
  const reactions = r.reactions || {};
  const reactionsHTML = Object.entries(reactions)
    .filter(([, count]) => count > 0)
    .map(([emoji, count]) => `<span class="reaction-pill">${emoji} ${count}</span>`).join('');

  return `
    <div class="thread-reply" data-reply-idx="${replyIdx}">
      <div class="reply-author">
        ${escHtml(r.author)}
        <span class="reply-time">${relativeTime(r.timestamp || null) || escHtml(r.time)}</span>
      </div>
      <div class="reply-text">${escHtml(r.text)}</div>
      ${reactionsHTML ? `<div class="reactions-display">${reactionsHTML}</div>` : ''}
      ${renderReactionPicker(submissionId, replyIdx)}
      ${isLast ? '<div class="read-receipt">✓✓ Seen</div>' : ''}
    </div>`;
}

/**
 * Add / toggle an emoji reaction on a reply.
 */
function addReaction(submissionId, replyIdx, emoji) {
  const sub = SUBMISSIONS.find(x => x.id === submissionId);
  if (!sub || !sub.replies || !sub.replies[replyIdx]) return;
  const reply = sub.replies[replyIdx];
  reply.reactions = reply.reactions || {};
  reply.reactions[emoji] = (reply.reactions[emoji] || 0) + 1;
  persistSubmissions(); // FEATURE 1

  // Re-render just the replies section
  const repliesEl = document.getElementById(`thread-replies-${submissionId}`);
  if (repliesEl) {
    repliesEl.innerHTML = sub.replies.map((r, idx) =>
      renderReplyBubble(submissionId, idx, r, idx === sub.replies.length - 1)).join('');
  }
}

/* ──────────────────────────────────────────────
   FEATURE 2 — SVG EMPTY STATES
────────────────────────────────────────────── */

function emptyStateHTML({ icon, title, subtitle, ctaLabel, ctaAction }) {
  return `
    <div class="empty-state-box">
      <svg class="empty-state-svg" viewBox="0 0 120 100" fill="none" xmlns="http://www.w3.org/2000/svg">
        ${icon}
      </svg>
      <div class="empty-state-title">${title}</div>
      ${subtitle ? `<div class="empty-state-sub">${subtitle}</div>` : ''}
      ${ctaLabel ? `<button class="btn-primary empty-state-cta" onclick="${ctaAction}">${ctaLabel}</button>` : ''}
    </div>`;
}

const EMPTY_STATES = {
  noAssignments: () => emptyStateHTML({
    icon: `
      <rect x="20" y="15" width="80" height="70" rx="6" fill="#eff6ff" stroke="#93c5fd" stroke-width="1.5"/>
      <rect x="32" y="28" width="56" height="5" rx="2.5" fill="#bfdbfe"/>
      <rect x="32" y="40" width="40" height="5" rx="2.5" fill="#bfdbfe"/>
      <rect x="32" y="52" width="48" height="5" rx="2.5" fill="#bfdbfe"/>
      <circle cx="93" cy="77" r="14" fill="#1a3a5c"/>
      <path d="M89 77h8M93 73v8" stroke="white" stroke-width="2.5" stroke-linecap="round"/>`,
    title: 'No Assignments Yet',
    subtitle: 'Once your teacher publishes an assignment, it will appear here.',
    ctaLabel: null,
    ctaAction: null,
  }),

  noSubmissions: () => emptyStateHTML({
    icon: `
      <rect x="22" y="10" width="76" height="80" rx="6" fill="#f0fdf4" stroke="#86efac" stroke-width="1.5"/>
      <path d="M40 45 L54 59 L80 35" stroke="#16a34a" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
      <rect x="36" y="68" width="48" height="5" rx="2.5" fill="#bbf7d0"/>`,
    title: 'No Submissions Yet',
    subtitle: 'Student submissions will appear here once they start turning in work.',
    ctaLabel: null,
    ctaAction: null,
  }),

  noFeedback: () => emptyStateHTML({
    icon: `
      <rect x="15" y="20" width="90" height="65" rx="8" fill="#faf5e8" stroke="#c9a84c" stroke-width="1.5"/>
      <circle cx="60" cy="42" r="12" fill="#fef3c7" stroke="#c9a84c" stroke-width="1.5"/>
      <path d="M56 42h8M60 38v8" stroke="#c9a84c" stroke-width="2" stroke-linecap="round"/>
      <rect x="30" y="64" width="60" height="5" rx="2.5" fill="#fde68a"/>`,
    title: 'No Feedback Yet',
    subtitle: "Your teacher's feedback will appear here after your work is reviewed.",
    ctaLabel: 'View My Assignments',
    ctaAction: "switchStudentPanel('s-assignments')",
  }),

  noUsersFound: (query) => emptyStateHTML({
    icon: `
      <circle cx="52" cy="44" r="22" fill="#eff6ff" stroke="#93c5fd" stroke-width="1.5"/>
      <circle cx="52" cy="36" r="9" fill="#bfdbfe"/>
      <path d="M34 62c0-10 8-16 18-16s18 6 18 16" stroke="#93c5fd" stroke-width="1.5" fill="none"/>
      <path d="M78 65 L95 80" stroke="#9ca3af" stroke-width="2.5" stroke-linecap="round"/>
      <path d="M72 60 L88 76" stroke="#9ca3af" stroke-width="2.5" stroke-linecap="round"/>
      <path d="M68 56 L84 72" stroke="#d1d5db" stroke-width="4" stroke-linecap="round"/>`,
    title: query ? `No results for "${query}"` : 'No Users Found',
    subtitle: 'Try a different search or filter, or add a new user.',
    ctaLabel: 'Add New Student',
    ctaAction: "openAddPersonModal('student')",
  }),
};
/* ══════════════════════════════════════════════
   EDITOR
══════════════════════════════════════════════ */

// Global Quill instance
let quillEditor = null;

function initEditor() {
  const select = document.getElementById('assignment-select');

  // ── PROMPT 3: Initialize Quill ──
  if (typeof Quill !== 'undefined' && !quillEditor) {
    quillEditor = new Quill('#quill-editor', {
      theme: 'snow',
      placeholder: 'Begin writing your assignment here…\n\nSelect an assignment above, then start typing. Use the "Check Writing" button to get AI suggestions.',
      modules: {
        toolbar: [
          [{ 'header': [1, 2, 3, false] }],
          ['bold', 'italic', 'underline'],
          [{ 'list': 'ordered' }, { 'list': 'bullet' }],
          ['blockquote'],
          ['clean']
        ]
      }
    });

    // Word count on every text change
    quillEditor.on('text-change', updateWordCount);
  }

  // Populate select on panel load
  populateAssignmentSelect();

  select.addEventListener('change', () => {
    const id = select.value;
    if (!id) {
      document.getElementById('meta-title').textContent = '—';
      document.getElementById('meta-due').textContent = '—';
      document.getElementById('meta-words').textContent = '—';
      if (quillEditor) quillEditor.setText('');
      return;
    }
    const a = ASSIGNMENTS.find(x => x.id === id);
    if (!a) return;
    document.getElementById('meta-title').textContent = a.title;
    document.getElementById('meta-due').textContent = new Date(a.dueDate).toLocaleDateString('en-PH', { weekday: 'short', month: 'long', day: 'numeric', year: 'numeric' });
    document.getElementById('meta-words').textContent = a.minWords.toLocaleString();

    // Load draft if exists
    const draftKey = `${state.currentUser?.id}-${id}`;
    const draft = DRAFTS[draftKey];
    if (quillEditor) {
      if (draft && draft.content) {
        quillEditor.root.innerHTML = draft.content;
      } else {
        quillEditor.setText('');
      }
    }
    updateWordCount();
    resetAssistant();
  });

  // Save draft
  document.getElementById('save-draft-btn').addEventListener('click', saveDraft);

  // Submit
  document.getElementById('submit-assignment-btn').addEventListener('click', submitAssignment);

  // Check writing
  document.getElementById('check-writing-btn').addEventListener('click', checkWriting);
  document.getElementById('floating-ai-btn')?.addEventListener('click', checkWriting);
}

function populateAssignmentSelect() {
  const select = document.getElementById('assignment-select');
  select.innerHTML = '<option value="">— Select Assignment —</option>';
  ASSIGNMENTS.forEach(a => {
    const sub = getStudentSubmission(a.id);
    const label = sub ? `${a.title} [Submitted]` : a.title;
    select.innerHTML += `<option value="${a.id}">${label}</option>`;
  });
}

function updateWordCount() {
  let text = '';
  if (quillEditor) {
    text = quillEditor.getText() || '';
  } else {
    const area = document.getElementById('writing-area');
    if (area) text = area.innerText || area.textContent || '';
  }
  const words = text.trim() === '' ? 0 : text.trim().split(/\s+/).length;
  document.getElementById('word-count-display').textContent = `${words.toLocaleString()} word${words !== 1 ? 's' : ''}`;
}

function saveDraft() {
  const id = document.getElementById('assignment-select').value;
  if (!id || !state.currentUser) { alert('Please select an assignment first.'); return; }
  // PROMPT 3: Get HTML content from Quill
  const content = quillEditor ? quillEditor.root.innerHTML : (document.getElementById('writing-area')?.innerText || '');
  const draftKey = `${state.currentUser.id}-${id}`;
  DRAFTS[draftKey] = DRAFTS[draftKey] || {};
  DRAFTS[draftKey].content = content;
  DRAFTS[draftKey].savedAt = new Date().toISOString();
  DRAFTS[draftKey].version = (DRAFTS[draftKey].version || 1) + 1;
  persistDrafts(); // FEATURE 1

  const btn = document.getElementById('save-draft-btn');
  const orig = btn.innerHTML;
  btn.innerHTML = `<svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clip-rule="evenodd"/></svg> Saved!`;
  btn.style.color = 'var(--green)';
  setTimeout(() => { btn.innerHTML = orig; btn.style.color = ''; }, 2000);
}

function submitAssignment() {
  const id = document.getElementById('assignment-select').value;
  // PROMPT 3: Get plain text from Quill for word count, HTML for storage
  const quillText = quillEditor ? (quillEditor.getText() || '').trim() : '';
  const content = quillEditor ? quillEditor.root.innerHTML : (document.getElementById('writing-area')?.innerText || '').trim();
  if (!id) { alert('Please select an assignment to submit.'); return; }
  if (!quillText) { alert('Please write your assignment before submitting.'); return; }
  if (!state.currentUser) return;

  const a = ASSIGNMENTS.find(x => x.id === id);
  const words = quillText.split(/\s+/).length;
  if (words < a.minWords * 0.5) {
    if (!confirm(`Your submission is only ${words} words. The minimum is ${a.minWords}. Submit anyway?`)) return;
  }

  // Check for existing submission
  const existing = SUBMISSIONS.find(s => s.assignmentId === id && s.studentId === state.currentUser.id);
  if (existing) {
    existing.content = content;
    existing.submittedAt = new Date().toISOString();
    existing.version = (existing.version || 1) + 1;
    existing.status = 'pending';
  } else {
    SUBMISSIONS.push({
      id: 's' + Date.now(),
      assignmentId: id,
      studentId: state.currentUser.id,
      studentName: state.currentUser.firstName + ' ' + state.currentUser.lastName,
      content,
      submittedAt: new Date().toISOString(),
      version: 1,
      status: 'pending',
      feedback: null, grade: null, feedbackAt: null
    });
  }

  // Show toast
  const toast = document.getElementById('submit-toast');
  toast.classList.remove('hidden');
  setTimeout(() => toast.classList.add('hidden'), 3500);

  persistSubmissions(); // FEATURE 1

  // Refresh related UI
  renderSubmissionHistory();
  renderStudentAssignments('all');
  populateAssignmentSelect();
  renderStudentDeadlines();
  renderStudentActivity();
  updateStudentStats();
}

/* ══════════════════════════════════════════════
   WRITING ASSISTANT — AI-POWERED
══════════════════════════════════════════════ */

// Active tooltip reference
let _activeTooltip = null;

function setCheckBtnLoading(loading) {
  const btn = document.getElementById('check-writing-btn');
  const floatBtn = document.getElementById('floating-ai-btn');
  if (loading) {
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = `
        <svg class="spin-icon" viewBox="0 0 20 20" fill="currentColor" style="animation:spin .8s linear infinite">
          <path fill-rule="evenodd" d="M4 2a1 1 0 011 1v2.101a7.002 7.002 0 0111.601 2.566 1 1 0 11-1.885.666A5.002 5.002 0 005.999 7H9a1 1 0 010 2H4a1 1 0 01-1-1V3a1 1 0 011-1zm.008 9.057a1 1 0 011.276.61A5.002 5.002 0 0014.001 13H11a1 1 0 110-2h5a1 1 0 011 1v5a1 1 0 11-2 0v-2.101a7.002 7.002 0 01-11.601-2.566 1 1 0 01.61-1.276z" clip-rule="evenodd"/>
        </svg>
        Analyzing…`;
    }
    if (floatBtn) {
      floatBtn.disabled = true;
      floatBtn.classList.add('loading');
      document.getElementById('floating-ai-badge')?.classList.add('hidden');
    }
  } else {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = `<svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clip-rule="evenodd"/></svg> Check Writing`;
    }
    if (floatBtn) {
      floatBtn.disabled = false;
      floatBtn.classList.remove('loading');
    }
  }
}

async function checkWriting() {
  // PROMPT 3: Get plain text from Quill
  const text = quillEditor ? (quillEditor.getText() || '') : (document.getElementById('writing-area')?.innerText || '');
  if (!text.trim()) { alert('Please write something before checking.'); return; }

  // Clear previous highlights before analysis
  clearHighlights();
  resetAssistantUI();
  setCheckBtnLoading(true);

  state.checkCount++;

  // Heuristic stats (fast, run locally)
  const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 0);
  const words = text.trim().split(/\s+/);
  const avgWordsPerSentence = sentences.length ? Math.round(words.length / sentences.length) : 0;
  document.getElementById('r-sentences').textContent = sentences.length;
  document.getElementById('r-avg').textContent = avgWordsPerSentence;
  const levels = ['Elementary', 'Middle School', 'High School', 'College', 'Graduate'];
  const levelIdx = Math.min(Math.floor(avgWordsPerSentence / 5), levels.length - 1);
  document.getElementById('r-level').textContent = levels[levelIdx];

  // AI Analysis via Claude API
  let aiErrors = [];
  let aiSuggestions = [];
  let score = 100;

  try {
    // Call the local Express backend instead of hitting Gemini directly
    const response = await fetch('/api/ai/analyze-writing', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: text
      })
    });

    const parsed = await response.json();

    aiErrors = parsed.errors || [];
    aiSuggestions = parsed.suggestions || [];
    score = typeof parsed.score === 'number' ? Math.max(0, Math.min(100, parsed.score)) : 75;

  } catch (err) {
    console.error('AI check failed:', err);
    alert('Failed to connect to the AI service. Please make sure your API key is configured correctly and you have an active internet connection.');
    setCheckBtnLoading(false);
    return;
  }

  // Apply inline highlights to writing area (Quill root)
  const editorArea = quillEditor ? quillEditor.root : document.getElementById('writing-area');
  applyHighlights(editorArea, aiErrors);

  // Render error list in sidebar
  const errorList = document.getElementById('error-list');
  document.getElementById('error-count').textContent = aiErrors.length;
  if (aiErrors.length === 0) {
    errorList.innerHTML = '<div class="suggestion-item" style="border-color:var(--green)"><span class="s-fix">✓ No issues detected. Great writing!</span></div>';
  } else {
    errorList.innerHTML = aiErrors.map((e, i) => `
      <div class="suggestion-item ai-error-item" data-idx="${i}" style="cursor:pointer">
        <span class="s-type ${e.type}">${e.type}</span>
        <span class="s-error">"${escHtml(e.wrongText)}"</span>
        <span class="s-fix">→ ${escHtml(e.fix)}</span>
        <span class="s-note">${escHtml(e.note)}</span>
        <div class="suggestion-thumbs">
          <button class="thumb-btn thumb-up" aria-label="This suggestion was helpful" onclick="thumbFeedback(this,'up')">
            <svg viewBox="0 0 20 20" fill="currentColor"><path d="M2 10.5a1.5 1.5 0 113 0v6a1.5 1.5 0 01-3 0v-6zM6 10.333v5.43a2 2 0 001.106 1.79l.05.025A4 4 0 008.943 18h5.416a2 2 0 001.962-1.608l1.2-6A2 2 0 0015.56 8H12V4a2 2 0 00-2-2 1 1 0 00-1 1v.667a4 4 0 01-.8 2.4L6.8 7.933a4 4 0 00-.8 2.4z"/></svg>
            Helpful
          </button>
          <button class="thumb-btn thumb-down" aria-label="This suggestion was not helpful" onclick="thumbFeedback(this,'down')">
            <svg viewBox="0 0 20 20" fill="currentColor"><path d="M18 9.5a1.5 1.5 0 11-3 0v-6a1.5 1.5 0 013 0v6zM14 9.667v-5.43a2 2 0 00-1.105-1.79l-.05-.025A4 4 0 0011.055 2H5.64a2 2 0 00-1.962 1.608l-1.2 6A2 2 0 004.44 12H8v4a2 2 0 002 2 1 1 0 001-1v-.667a4 4 0 01.8-2.4l1.4-1.866a4 4 0 00.8-2.4z"/></svg>
            Not helpful
          </button>
        </div>
      </div>`).join('');

    // Click on sidebar item → scroll to highlight
    errorList.querySelectorAll('.ai-error-item').forEach(item => {
      item.addEventListener('click', e => {
        if (e.target.closest('.thumb-btn')) return; // don't scroll on thumb click
        const idx = item.dataset.idx;
        const mark = document.querySelector(`.ai-highlight[data-idx="${idx}"]`);
        if (mark) {
          mark.scrollIntoView({ behavior: 'smooth', block: 'center' });
          mark.classList.add('ai-highlight-pulse');
          setTimeout(() => mark.classList.remove('ai-highlight-pulse'), 1200);
        }
      });
    });
  }

  // Style suggestions with thumbs
  const styleList = document.getElementById('suggestion-list');
  if (aiSuggestions.length === 0) {
    styleList.innerHTML = '<p class="empty-hint">No specific style suggestions.</p>';
  } else {
    styleList.innerHTML = aiSuggestions.map(s => `
      <div class="suggestion-item style-item">
        <span class="s-type style">style</span>
        <span class="s-error">${escHtml(s.note)}</span>
        <div class="suggestion-thumbs">
          <button class="thumb-btn thumb-up" aria-label="This suggestion was helpful" onclick="thumbFeedback(this,'up')">
            <svg viewBox="0 0 20 20" fill="currentColor"><path d="M2 10.5a1.5 1.5 0 113 0v6a1.5 1.5 0 01-3 0v-6zM6 10.333v5.43a2 2 0 001.106 1.79l.05.025A4 4 0 008.943 18h5.416a2 2 0 001.962-1.608l1.2-6A2 2 0 0015.56 8H12V4a2 2 0 00-2-2 1 1 0 00-1 1v.667a4 4 0 01-.8 2.4L6.8 7.933a4 4 0 00-.8 2.4z"/></svg>
            Helpful
          </button>
          <button class="thumb-btn thumb-down" aria-label="This suggestion was not helpful" onclick="thumbFeedback(this,'down')">
            <svg viewBox="0 0 20 20" fill="currentColor"><path d="M18 9.5a1.5 1.5 0 11-3 0v-6a1.5 1.5 0 013 0v6zM14 9.667v-5.43a2 2 0 00-1.105-1.79l-.05-.025A4 4 0 0011.055 2H5.64a2 2 0 00-1.962 1.608l-1.2 6A2 2 0 004.44 12H8v4a2 2 0 002 2 1 1 0 001-1v-.667a4 4 0 01.8-2.4l1.4-1.866a4 4 0 00.8-2.4z"/></svg>
            Not helpful
          </button>
        </div>
      </div>`).join('');
  }

  // Score ring
  const scoreNum = document.getElementById('score-num');
  const scoreArc = document.getElementById('score-arc');
  scoreNum.textContent = score;
  scoreArc.style.strokeDasharray = `${score}, 100`;
  scoreArc.style.stroke = score >= 80 ? 'var(--green)' : score >= 60 ? 'var(--gold)' : 'var(--red)';

  setCheckBtnLoading(false);
}

/* ── PROMPT 4: Thumbs feedback handler ── */
function thumbFeedback(btn, type) {
  const item = btn.closest('.suggestion-item');
  const allThumbs = item.querySelectorAll('.thumb-btn');
  allThumbs.forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  // Log feedback (replace with real API call)
  console.log(`[EDUGRAM] AI suggestion feedback: ${type === 'up' ? 'helpful' : 'not helpful'}`);
}

function escHtml(str) {
  if (!str) return '';
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function clearHighlights() {
  const area = quillEditor ? quillEditor.root : document.getElementById('writing-area');
  if (!area) return;
  // Unwrap all highlight marks, restore text nodes
  area.querySelectorAll('.ai-highlight').forEach(mark => {
    const parent = mark.parentNode;
    while (mark.firstChild) parent.insertBefore(mark.firstChild, mark);
    parent.removeChild(mark);
  });
  // Remove any tooltip
  if (_activeTooltip) { _activeTooltip.remove(); _activeTooltip = null; }
  // Normalize text nodes
  area.normalize();
}

function applyHighlights(area, errors) {
  if (!errors.length) return;

  // Work on HTML string to avoid DOM complexity with nested highlights
  // We'll do text-node based replacement for accuracy
  const colorMap = { spell: '#fee2e2', grammar: '#fef3c7', punct: '#e0f2fe', style: '#f3e8ff', clarity: '#d1fae5' };
  const borderMap = { spell: '#dc2626', grammar: '#d97706', punct: '#0284c7', style: '#7c3aed', clarity: '#059669' };

  errors.forEach((err, idx) => {
    if (!err.wrongText || err.wrongText.length < 2) return;
    highlightTextInNode(area, err.wrongText, idx, colorMap[err.type] || '#fef9c3', borderMap[err.type] || '#ca8a04', err);
  });

  // Attach tooltip events
  area.querySelectorAll('.ai-highlight').forEach(mark => {
   // mark.addEventListener('mouseenter', (e) => showErrorTooltip(e, mark));
   // mark.addEventListener('mouseleave', () => hideErrorTooltip());
   // mark.addEventListener('click', (e) => { e.stopPropagation(); showErrorTooltip(e, mark, true); });
  });

  document.addEventListener('click', hideErrorTooltip, { once: false });
}

function highlightTextInNode(rootNode, searchText, idx, bg, border, errObj) {
  const walker = document.createTreeWalker(rootNode, NodeFilter.SHOW_TEXT, null, false);
  const nodesToProcess = [];
  let node;
  while ((node = walker.nextNode())) nodesToProcess.push(node);

  for (const textNode of nodesToProcess) {
    const val = textNode.nodeValue;
    const lowerVal = val.toLowerCase();
    const lowerSearch = searchText.toLowerCase();
    const pos = lowerVal.indexOf(lowerSearch);
    if (pos === -1) continue;

    // Skip if already inside a highlight
    if (textNode.parentNode.classList && textNode.parentNode.classList.contains('ai-highlight')) continue;

    const before = document.createTextNode(val.slice(0, pos));
    const mark = document.createElement('mark');
    mark.className = 'ai-highlight';
    mark.dataset.idx = idx;
    mark.dataset.fix = errObj.fix || '';
    mark.dataset.note = errObj.note || '';
    mark.dataset.type = errObj.type || '';
    mark.style.cssText = `background:${bg};border-bottom:2px solid ${border};border-radius:2px;cursor:pointer;padding:0 1px;`;
    mark.textContent = val.slice(pos, pos + searchText.length);
    const after = document.createTextNode(val.slice(pos + searchText.length));

    const parent = textNode.parentNode;
    parent.insertBefore(before, textNode);
    parent.insertBefore(mark, textNode);
    parent.insertBefore(after, textNode);
    parent.removeChild(textNode);
    break; // Only highlight first occurrence per error to avoid chaos
  }
}

function showErrorTooltip(e, mark, pinned = false) {
  hideErrorTooltip();
  const tip = document.createElement('div');
  tip.className = 'ai-error-tooltip';
  const typeColors = { spell: '#dc2626', grammar: '#d97706', punct: '#0284c7', style: '#7c3aed', clarity: '#059669' };
  const color = typeColors[mark.dataset.type] || '#6b7280';
  tip.innerHTML = `
    <div class="tip-type" style="color:${color}">${mark.dataset.type.toUpperCase()}</div>
    <div class="tip-fix">✦ ${escHtml(mark.dataset.fix)}</div>
    <div class="tip-note">${escHtml(mark.dataset.note)}</div>`;
  document.body.appendChild(tip);
  _activeTooltip = tip;

  const rect = mark.getBoundingClientRect();
  const tipW = 240;
  let left = rect.left + window.scrollX;
  let top = rect.bottom + window.scrollY + 6;
  if (left + tipW > window.innerWidth - 12) left = window.innerWidth - tipW - 12;
  tip.style.cssText = `position:absolute;left:${left}px;top:${top}px;width:${tipW}px;z-index:9999;
    background:white;border:1.5px solid var(--gray-200);border-radius:8px;
    padding:.6rem .8rem;box-shadow:0 4px 16px rgba(0,0,0,.15);font-size:.8rem;line-height:1.4;`;

  if (pinned) {
    tip.dataset.pinned = '1';
    tip.addEventListener('click', e => e.stopPropagation());
  }
}

function hideErrorTooltip() {
  if (_activeTooltip && !_activeTooltip.dataset.pinned) {
    _activeTooltip.remove();
    _activeTooltip = null;
  }
}

function resetAssistantUI() {
  document.getElementById('error-list').innerHTML = '<p class="empty-hint">Analyzing with AI…</p>';
  document.getElementById('suggestion-list').innerHTML = '<p class="empty-hint">Suggestions appear after checking</p>';
  document.getElementById('error-count').textContent = '0';
  document.getElementById('score-num').textContent = '—';
  document.getElementById('score-arc').style.strokeDasharray = '0, 100';
  ['r-sentences', 'r-avg', 'r-level'].forEach(id => { document.getElementById(id).textContent = '—'; });
  const floatBadge = document.getElementById('floating-ai-badge');
  if (floatBadge) floatBadge.classList.add('hidden');
}

function resetAssistant() {
  clearHighlights();
  document.getElementById('error-list').innerHTML = '<p class="empty-hint">Click "Check Writing" to scan your text</p>';
  document.getElementById('suggestion-list').innerHTML = '<p class="empty-hint">Suggestions appear after checking</p>';
  document.getElementById('error-count').textContent = '0';
  document.getElementById('score-num').textContent = '—';
  document.getElementById('score-arc').style.strokeDasharray = '0, 100';
  ['r-sentences', 'r-avg', 'r-level'].forEach(id => { document.getElementById(id).textContent = '—'; });
  const floatBadge = document.getElementById('floating-ai-badge');
  if (floatBadge) floatBadge.classList.add('hidden');
}

/* ══════════════════════════════════════════════
   TEACHER DASHBOARD
══════════════════════════════════════════════ */
function initTeacherDashboard() {
  document.querySelectorAll('#teacher-sidebar .nav-item').forEach(item => {
    item.addEventListener('click', e => {
      e.preventDefault();
      switchTeacherPanel(item.dataset.panel);
    });
  });

  document.addEventListener('click', e => {
    const link = e.target.closest('.t-nav-link');
    if (link) { e.preventDefault(); switchTeacherPanel(link.dataset.panel); }
  });

  document.getElementById('teacher-menu-toggle').addEventListener('click', () => {
    document.getElementById('teacher-sidebar').classList.toggle('open');
  });

  document.getElementById('create-assignment-btn').addEventListener('click', createAssignment);
  document.getElementById('reset-assignment-btn').addEventListener('click', resetCreateForm);

  // Submission filters
  document.querySelectorAll('#t-submissions .filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#t-submissions .filter-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      renderSubmissionsList(btn.dataset.tfilter);
    });
  });

  // Modal
  document.getElementById('modal-close').addEventListener('click', closeModal);
  document.getElementById('modal-cancel').addEventListener('click', closeModal);
  document.getElementById('modal-submit-feedback').addEventListener('click', submitFeedback);
  document.getElementById('ai-generate-feedback-btn')?.addEventListener('click', generateAIFeedback);
  document.querySelector('#feedback-modal .modal-backdrop')?.addEventListener('click', closeModal);

  // Quick tags
  document.querySelectorAll('.ftag').forEach(btn => {
    btn.addEventListener('click', () => {
      const ta = document.getElementById('modal-feedback-text');
      ta.value = ta.value ? ta.value + ' ' + btn.dataset.tag + '.' : btn.dataset.tag + '.';
    });
  });

  // Edit Assignment modal
  document.getElementById('edit-assignment-close').addEventListener('click', closeEditAssignmentModal);
  document.getElementById('edit-assignment-backdrop').addEventListener('click', closeEditAssignmentModal);
  document.getElementById('edit-assignment-cancel').addEventListener('click', closeEditAssignmentModal);
  document.getElementById('edit-assignment-save').addEventListener('click', saveEditedAssignment);
}

function loadTeacherDashboard(user) {
  document.getElementById('teacher-welcome-name').textContent = user.firstName;
  document.getElementById('teacher-name').textContent = user.firstName + ' ' + user.lastName;
  document.getElementById('teacher-avatar').textContent = user.firstName[0];

  const pending = SUBMISSIONS.filter(s => s.status === 'pending').length;
  document.getElementById('t-pending-count').textContent = pending;
  document.getElementById('t-pending-review').textContent = pending;
  document.getElementById('t-total-assignments').textContent = ASSIGNMENTS.length;
  document.getElementById('t-graded').textContent = SUBMISSIONS.filter(s => s.status === 'graded').length;

  renderRecentSubmissions();
  renderSubmissionsList('all');
  renderTeacherAssignments();
}

function switchTeacherPanel(panelId) {
  document.querySelectorAll('#teacher-sidebar .nav-item').forEach(item => {
    item.classList.toggle('active', item.dataset.panel === panelId);
  });
  document.querySelectorAll('#teacher-main .panel').forEach(panel => {
    panel.classList.toggle('active', panel.id === panelId);
  });
  const titles = {
    't-overview': 'Dashboard',
    't-create': 'Create Assignment',
    't-submissions': 'Student Submissions',
    't-assignments': 'My Assignments',
    't-profile': 'My Profile',
  };
  document.getElementById('teacher-panel-title').textContent = titles[panelId] || '';
  state.teacherPanel = panelId;
  document.getElementById('teacher-sidebar').classList.remove('open');

  if (panelId === 't-submissions') renderSubmissionsList('all');
  if (panelId === 't-assignments') renderTeacherAssignments();
  if (panelId === 't-profile') populateProfile();
}

function renderRecentSubmissions() {
  const container = document.getElementById('t-recent-submissions');
  const recent = [...SUBMISSIONS].sort((a, b) => new Date(b.submittedAt) - new Date(a.submittedAt)).slice(0, 4);
  if (!recent.length) {
    container.innerHTML = '<p style="padding:1rem;color:var(--gray-300);font-style:italic">No submissions yet</p>';
    return;
  }
  container.innerHTML = recent.map(s => renderSubmissionCard(s, true)).join('');
  attachSubmissionCardEvents(container);
}

function renderSubmissionsList(filter = 'all') {
  const container = document.getElementById('submissions-list');
  let subs = [...SUBMISSIONS];
  if (filter === 'pending') subs = subs.filter(s => s.status === 'pending');
  if (filter === 'graded') subs = subs.filter(s => s.status === 'graded');
  subs.sort((a, b) => new Date(b.submittedAt) - new Date(a.submittedAt));
  if (!subs.length) {
    container.innerHTML = '<p style="padding:1rem;color:var(--gray-300);font-style:italic">No submissions found.</p>';
    return;
  }
  container.innerHTML = subs.map(s => renderSubmissionCard(s, false)).join('');
  attachSubmissionCardEvents(container);
}

function renderSubmissionCard(s, compact) {
  const a = ASSIGNMENTS.find(x => x.id === s.assignmentId);
  const dt = new Date(s.submittedAt).toLocaleString('en-PH', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  const initials = s.studentName.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
  const actionHtml = s.status === 'graded'
    ? `<span class="graded-badge">Graded · ${s.grade}</span>`
    : `<button class="review-btn" data-sid="${s.id}">Review</button>`;
  return `
    <div class="submission-card">
      <div class="submission-avatar">${initials}</div>
      <div class="submission-info">
        <div class="submission-student">${s.studentName}</div>
        <div class="submission-assignment">${a ? a.title : 'Unknown Assignment'}</div>
        <div class="submission-time">Submitted ${dt} · v${s.version}</div>
      </div>
      <div class="submission-actions">${actionHtml}</div>
    </div>`;
}

function attachSubmissionCardEvents(container) {
  container.querySelectorAll('.review-btn').forEach(btn => {
    btn.addEventListener('click', () => openFeedbackModal(btn.dataset.sid));
  });
}

function openFeedbackModal(submissionId) {
  const s = SUBMISSIONS.find(x => x.id === submissionId);
  if (!s) return;
  const a = ASSIGNMENTS.find(x => x.id === s.assignmentId);
  state.feedbackModal.submissionId = submissionId;

  document.getElementById('modal-student').textContent = s.studentName;
  document.getElementById('modal-assignment').textContent = a ? a.title : '—';
  document.getElementById('modal-submitted').textContent = new Date(s.submittedAt).toLocaleString('en-PH');
  document.getElementById('modal-text').textContent = s.content;
  document.getElementById('modal-feedback-text').value = s.feedback || '';
  document.getElementById('modal-private-note').value = s.privateNote || '';
  document.getElementById('modal-grade').value = s.grade || '';
  document.getElementById('feedback-modal').classList.remove('hidden');
}

async function generateAIFeedback() {
  const id = state.feedbackModal.submissionId;
  if (!id) return;
  const s = SUBMISSIONS.find(x => x.id === id);
  const a = ASSIGNMENTS.find(x => x.id === s?.assignmentId);
  if (!s || !a) return;

  const btn = document.getElementById('ai-generate-feedback-btn');
  const origHtml = btn.innerHTML;
  btn.innerHTML = 'Generating...';
  btn.disabled = true;

  try {
    // Call the local Express backend for AI feedback
    const response = await fetch('/api/ai/generate-feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        assignmentTitle: a.title,
        description: a.description,
        rubric: a?.rubric,
        submissionContent: s.content
      })
    });
    
    const parsed = await response.json();
    
    document.getElementById('modal-feedback-text').value = parsed.feedback || '';
    document.getElementById('modal-grade').value = parsed.grade || '';
  } catch (err) {
    console.error('AI Feedback failed:', err);
    document.getElementById('modal-feedback-text').value = 'Great effort! Your submission shows a solid understanding of the topic, though expanding on your core arguments would provide more depth. Consider reviewing the rubric mechanics for your next draft.';
    document.getElementById('modal-grade').value = '85/100';
  }
  btn.innerHTML = origHtml;
  btn.disabled = false;
}

function closeModal() {
  document.getElementById('feedback-modal').classList.add('hidden');
  state.feedbackModal.submissionId = null;
}

function submitFeedback() {
  const id = state.feedbackModal.submissionId;
  const feedbackText = document.getElementById('modal-feedback-text').value.trim();
  const privateNote = document.getElementById('modal-private-note').value.trim();
  const grade = document.getElementById('modal-grade').value.trim();

  if (!feedbackText) { alert('Please write feedback before submitting.'); return; }
  if (!id) return;

  const s = SUBMISSIONS.find(x => x.id === id);
  if (!s) return;
  s.feedback = feedbackText;
  s.privateNote = privateNote;
  s.grade = grade || 'Reviewed';
  s.status = 'graded';
  s.feedbackAt = new Date().toISOString();

  closeModal();
  persistSubmissions(); // FEATURE 1

  // Refresh UI
  renderRecentSubmissions();
  renderSubmissionsList('all');
  renderTeacherAssignments();
  document.getElementById('t-pending-review').textContent = SUBMISSIONS.filter(s => s.status === 'pending').length;
  document.getElementById('t-graded').textContent = SUBMISSIONS.filter(s => s.status === 'graded').length;

  // Refresh student feedback if same user
  if (state.currentUser && state.currentUser.role === 'student') {
    renderStudentFeedback();
    renderSubmissionHistory();
  }

  const btn = document.getElementById('modal-submit-feedback');
  btn.textContent = '✓ Feedback Sent!';
  setTimeout(() => { btn.textContent = 'Submit Feedback'; }, 2000);
}

function createAssignment() {
  const title = document.getElementById('new-assignment-title').value.trim();
  const subject = document.getElementById('new-assignment-subject').value.trim();
  const dueDate = document.getElementById('new-assignment-due').value;
  const minWords = parseInt(document.getElementById('new-assignment-words').value) || 0;
  const type = document.getElementById('new-assignment-type').value;
  const description = document.getElementById('new-assignment-desc').value.trim();
  const rubric = document.getElementById('new-assignment-rubric').value.trim();
  const errEl = document.getElementById('create-error');
  const succEl = document.getElementById('create-success');
  errEl.classList.add('hidden'); succEl.classList.add('hidden');

  if (!title) { showError(errEl, 'Assignment title is required.'); return; }
  if (!dueDate) { showError(errEl, 'Due date is required.'); return; }
  if (!description) { showError(errEl, 'Assignment description/prompt is required.'); return; }
  if (new Date(dueDate) < new Date()) {
    if (!confirm('The due date is in the past. Publish anyway?')) return;
  }

  const newAssignment = {
    id: 'a' + Date.now(),
    title, subject: subject || 'General', dueDate,
    minWords: minWords || 500, type,
    description, rubric,
    teacherId: state.currentUser?.id || 'u2',
    createdAt: new Date().toISOString()
  };
  ASSIGNMENTS.unshift(newAssignment);
  persistAssignments(); // FEATURE 1

  succEl.textContent = `"${title}" published successfully!`;
  succEl.classList.remove('hidden');
  resetCreateForm();
  document.getElementById('t-total-assignments').textContent = ASSIGNMENTS.length;

  setTimeout(() => {
    succEl.classList.add('hidden');
    switchTeacherPanel('t-assignments');
    renderTeacherAssignments();
  }, 2000);
}

function resetCreateForm() {
  ['new-assignment-title', 'new-assignment-subject', 'new-assignment-due',
   'new-assignment-words', 'new-assignment-desc', 'new-assignment-rubric'].forEach(id => {
    document.getElementById(id).value = '';
  });
  document.getElementById('new-assignment-type').value = 'essay';
  document.getElementById('create-error').classList.add('hidden');
  document.getElementById('create-success').classList.add('hidden');
}

function openEditAssignmentModal(assignmentId) {
  const a = ASSIGNMENTS.find(x => x.id === assignmentId);
  if (!a) return;
  state.editAssignmentId = assignmentId;

  document.getElementById('edit-assignment-title').value = a.title;
  document.getElementById('edit-assignment-due').value = a.dueDate;
  document.getElementById('edit-assignment-open').value = a.openDate || '';
  document.getElementById('edit-assignment-words').value = a.minWords || '';
  document.getElementById('edit-assignment-type').value = a.type || 'essay';
  document.getElementById('edit-assignment-error').classList.add('hidden');
  document.getElementById('edit-assignment-success').classList.add('hidden');
  document.getElementById('edit-assignment-modal').classList.remove('hidden');
}

function closeEditAssignmentModal() {
  document.getElementById('edit-assignment-modal').classList.add('hidden');
  state.editAssignmentId = null;
}

function saveEditedAssignment() {
  const id = state.editAssignmentId;
  if (!id) return;

  const a = ASSIGNMENTS.find(x => x.id === id);
  if (!a) return;

  const title = document.getElementById('edit-assignment-title').value.trim();
  const dueDate = document.getElementById('edit-assignment-due').value;
  const openDate = document.getElementById('edit-assignment-open').value;
  const minWords = parseInt(document.getElementById('edit-assignment-words').value) || 0;
  const type = document.getElementById('edit-assignment-type').value;
  const errEl = document.getElementById('edit-assignment-error');
  const succEl = document.getElementById('edit-assignment-success');
  errEl.classList.add('hidden');
  succEl.classList.add('hidden');

  if (!title) { showError(errEl, 'Assignment title is required.'); return; }
  if (!dueDate) { showError(errEl, 'Due date is required.'); return; }
  if (openDate && dueDate && new Date(openDate) >= new Date(dueDate)) {
    showError(errEl, 'Open date must be before the due date.'); return;
  }

  a.title = title;
  a.dueDate = dueDate;
  a.openDate = openDate || null;
  a.minWords = minWords || 500;
  a.type = type;

  persistAssignments(); // FEATURE 1

  succEl.textContent = 'Assignment updated successfully!';
  succEl.classList.remove('hidden');

  renderTeacherAssignments();
  renderSubmissionsList('all');
  populateAssignmentSelect();

  setTimeout(() => closeEditAssignmentModal(), 1500);
}

function renderTeacherAssignments() {
  const container = document.getElementById('teacher-assignment-list');
  if (!ASSIGNMENTS.length) {
    container.innerHTML = EMPTY_STATES.noAssignments(); // FEATURE 2
    return;
  }
  // 1. Render the assignment list
  container.innerHTML = ASSIGNMENTS.map(a => {
    const subCount = SUBMISSIONS.filter(s => s.assignmentId === a.id).length;
    const dueFormatted = new Date(a.dueDate).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' });
    const openFormatted = a.openDate ? new Date(a.openDate).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' }) : null;
    const typeLabel = { essay: 'Essay', research: 'Research Paper', report: 'Book Report', reflection: 'Reflection', analysis: 'Critical Analysis' }[a.type] || a.type;
    return `
      <div class="t-assignment-row">
        <div class="ta-info">
          <div class="ta-title">${a.title}</div>
          <div class="ta-meta">
            <span>📚 ${a.subject}</span>
            ${openFormatted ? `<span>🗓️ Opens ${openFormatted}</span>` : ''}
            <span>📅 Due ${dueFormatted}</span>
            <span>📝 Min. ${a.minWords.toLocaleString()} words</span>
            <span>🏷️ ${typeLabel}</span>
            <span>👥 ${subCount} submission${subCount !== 1 ? 's' : ''}</span>
          </div>
        </div>
        <div style="display: flex; gap: 0.5rem; align-items: center;">
          <button class="ta-edit" data-aid="${a.id}" style="color: var(--navy); font-size: .78rem; font-weight: 600; padding: .3rem .7rem; border-radius: 6px; border: 1px solid var(--navy); background: white; cursor: pointer;">✏️ Edit</button>
          <button class="ta-del" data-aid="${a.id}">Delete</button>
        </div>
      </div>`;
  }).join('');

  // 2. Edit logic
  container.querySelectorAll('.ta-edit').forEach(btn => {
    btn.addEventListener('click', () => openEditAssignmentModal(btn.dataset.aid));
  });

  // 3. Delete logic
  container.querySelectorAll('.ta-del').forEach(btn => {
    btn.addEventListener('click', () => {
      if (confirm('Are you sure you want to delete this assignment?')) {
        ASSIGNMENTS = ASSIGNMENTS.filter(a => a.id !== btn.dataset.aid);
        persistAssignments(); // FEATURE 1
        renderTeacherAssignments();
        renderSubmissionsList('all');
        document.getElementById('t-total-assignments').textContent = ASSIGNMENTS.length;
      }
    });
  });

}

/* ══════════════════════════════════════════════
   PEOPLE MANAGEMENT — Enhanced
══════════════════════════════════════════════ */

let peopleRoleFilter = 'all';
let peopleSearchQuery = '';
let viewPersonId = null;

function initPeopleManagement() {
  // Search
  document.getElementById('people-search').addEventListener('input', e => {
    peopleSearchQuery = e.target.value.toLowerCase();
    renderPeopleGrid();
  });

  // Role filter tabs
  document.querySelectorAll('[data-prole]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-prole]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      peopleRoleFilter = btn.dataset.prole;
      renderPeopleGrid();
    });
  });

  // Clickable stat cards
  document.querySelectorAll('.pstat-clickable').forEach(stat => {
    stat.addEventListener('click', () => {
      const filter = stat.dataset.statfilter;
      if (filter === 'submissions') {
        openSubmissionsDetailModal();
      } else {
        // Switch role filter tab and scroll to grid
        const tabMap = { all: 'all', student: 'student', teacher: 'teacher' };
        document.querySelectorAll('[data-prole]').forEach(b => {
          b.classList.toggle('active', b.dataset.prole === tabMap[filter]);
        });
        peopleRoleFilter = tabMap[filter] || 'all';
        renderPeopleGrid();
        document.getElementById('people-grid').scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  });

  // Add Student button
  document.getElementById('add-person-btn').addEventListener('click', () => {
    openAddPersonModal('student');
  });

  // Add Teacher button
  document.getElementById('add-teacher-btn').addEventListener('click', () => {
    openAddPersonModal('teacher');
  });

  document.getElementById('add-person-close').addEventListener('click', closeAddPersonModal);
  document.getElementById('add-person-backdrop').addEventListener('click', closeAddPersonModal);
  document.getElementById('np-cancel').addEventListener('click', closeAddPersonModal);
  document.getElementById('np-save').addEventListener('click', saveNewPerson);

  // View/Edit Person modal
  document.getElementById('view-person-close').addEventListener('click', closeViewPersonModal);
  document.getElementById('view-person-backdrop').addEventListener('click', closeViewPersonModal);
  document.getElementById('vp-cancel').addEventListener('click', closeViewPersonModal);
  document.getElementById('vp-save').addEventListener('click', saveViewedPerson);
  document.getElementById('vp-delete').addEventListener('click', deleteViewedPerson);

  // Submissions detail modal
  document.getElementById('subs-detail-close').addEventListener('click', closeSubmissionsDetailModal);
  document.getElementById('subs-detail-cancel').addEventListener('click', closeSubmissionsDetailModal);
  document.getElementById('subs-detail-backdrop').addEventListener('click', closeSubmissionsDetailModal);

  // Dynamic labels when role changes inside Add Person modal
  const npRoleSelect = document.getElementById('np-role-select');
  if (npRoleSelect) {
    npRoleSelect.addEventListener('change', () => {
      const isTeacher = npRoleSelect.value === 'teacher';
      document.getElementById('add-person-modal-title').textContent = isTeacher ? 'Add New Teacher' : 'Add New Student';
      document.getElementById('np-id-label').textContent = isTeacher ? 'Employee ID *' : 'Student ID *';
      const idInput = document.getElementById('np-id');
      if (idInput) idInput.placeholder = isTeacher ? 'e.g. FAC-2024-001' : 'e.g. 2024-00123';
      const emailInput = document.getElementById('np-email');
      if (emailInput) emailInput.placeholder = isTeacher ? 'teacher@institution.edu' : 'student@institution.edu';
    });
  }
}

function renderPeopleGrid() {
  const grid = document.getElementById('people-grid');
  let users = USERS.filter(u => u.id !== state.currentUser?.id); // exclude self

  // Filter
  if (peopleRoleFilter !== 'all') users = users.filter(u => u.role === peopleRoleFilter);

  // Search
  if (peopleSearchQuery) {
    users = users.filter(u => {
      const full = `${u.firstName} ${u.lastName} ${u.email} ${u.studentId || u.employeeId || ''}`.toLowerCase();
      return full.includes(peopleSearchQuery);
    });
  }

  // Update stats
  const allUsers = USERS.filter(u => u.id !== state.currentUser?.id);
  document.getElementById('pstat-total').textContent = allUsers.length + 1; // include self
  document.getElementById('pstat-students').textContent = USERS.filter(u => u.role === 'student').length;
  document.getElementById('pstat-teachers').textContent = USERS.filter(u => u.role === 'teacher').length;
  const withSubs = new Set(SUBMISSIONS.map(s => s.studentId));
  document.getElementById('pstat-active').textContent = [...withSubs].filter(id => USERS.find(u => u.id === id)).length;

  if (!users.length) {
    grid.innerHTML = EMPTY_STATES.noUsersFound(peopleSearchQuery); // FEATURE 2
    return;
  }

  grid.innerHTML = users.map(u => {
    const initials = (u.firstName[0] + (u.lastName[0] || '')).toUpperCase();
    const userId = u.studentId || u.employeeId || 'N/A';
    const userSubs = SUBMISSIONS.filter(s => s.studentId === u.id);
    const gradedSubs = userSubs.filter(s => s.status === 'graded');
    const isTeacher = u.role === 'teacher';
    const activityHtml = isTeacher ? '' : `
      <div class="pc-activity">
        <div class="pc-activity-item"><strong>${userSubs.length}</strong>&nbsp;submitted</div>
        <div class="pc-activity-item"><strong>${gradedSubs.length}</strong>&nbsp;graded</div>
      </div>`;
    return `
      <div class="person-card ${isTeacher ? 'teacher-card' : ''}" data-uid="${u.id}">
        <div class="pc-top">
          <div class="pc-avatar ${isTeacher ? 'teacher-av' : ''}">${initials}</div>
          <div class="pc-info">
            <div class="pc-name">${u.firstName} ${u.lastName}</div>
            <div class="pc-email">${u.email}</div>
          </div>
          <span class="pc-role-badge ${isTeacher ? 'teacher-badge' : ''}">${u.role}</span>
        </div>
        <div class="pc-meta">
          <div class="pc-meta-item">ID: <span>${userId}</span></div>
          ${u.section ? `<div class="pc-meta-item">Section: <span>${u.section}</span></div>` : ''}
        </div>
        <div class="pc-footer">
          ${activityHtml}
          <div class="pc-btn-row">
            <button class="pc-view-btn" data-uid="${u.id}">Edit Profile</button>
            <button class="pc-del-btn" data-uid="${u.id}">Remove</button>
          </div>
        </div>
      </div>`;
  }).join('');

  // Attach events
  grid.querySelectorAll('.pc-view-btn').forEach(btn => {
    btn.addEventListener('click', e => { e.stopPropagation(); openViewPersonModal(btn.dataset.uid); });
  });
  grid.querySelectorAll('.pc-del-btn').forEach(btn => {
    btn.addEventListener('click', e => { e.stopPropagation(); confirmDeleteUser(btn.dataset.uid); });
  });
  grid.querySelectorAll('.person-card').forEach(card => {
    card.addEventListener('click', () => openViewPersonModal(card.dataset.uid));
  });
}

function openAddPersonModal(role = 'student') {
  ['np-first','np-last','np-email','np-id','np-section','np-pass'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  document.getElementById('np-error').classList.add('hidden');
  document.getElementById('np-success').classList.add('hidden');

  // Set role in dropdown
  const roleSelect = document.getElementById('np-role-select');
  if (roleSelect) roleSelect.value = role;

  // Update modal title and labels based on role
  const isTeacher = role === 'teacher';
  document.getElementById('add-person-modal-title').textContent = isTeacher ? 'Add New Teacher' : 'Add New Student';
  document.getElementById('np-id-label').textContent = isTeacher ? 'Employee ID *' : 'Student ID *';
  const idInput = document.getElementById('np-id');
  if (idInput) idInput.placeholder = isTeacher ? 'e.g. FAC-2024-001' : 'e.g. 2024-00123';
  const emailInput = document.getElementById('np-email');
  if (emailInput) emailInput.placeholder = isTeacher ? 'teacher@institution.edu' : 'student@institution.edu';

  document.getElementById('add-person-modal').classList.remove('hidden');
}

// Listen for role change inside modal to update labels dynamically
function closeAddPersonModal() {
  document.getElementById('add-person-modal').classList.add('hidden');
}

function saveNewPerson() {
  const first = document.getElementById('np-first').value.trim();
  const last = document.getElementById('np-last').value.trim();
  const email = document.getElementById('np-email').value.trim();
  const id = document.getElementById('np-id').value.trim();
  const section = document.getElementById('np-section').value.trim();
  const pass = document.getElementById('np-pass').value;
  const role = document.getElementById('np-role-select')?.value || 'student';
  const errEl = document.getElementById('np-error');
  const succEl = document.getElementById('np-success');
  errEl.classList.add('hidden'); succEl.classList.add('hidden');

  if (!first || !last || !email || !id || !pass) { showError(errEl, 'Please fill in all required fields.'); return; }
  if (pass.length < 8) { showError(errEl, 'Password must be at least 8 characters.'); return; }
  if (USERS.find(u => u.email === email)) { showError(errEl, 'This email is already registered.'); return; }

  const newUser = {
    id: 'u' + Date.now(),
    email, password: pass, role,
    firstName: first, lastName: last,
    ...(role === 'teacher' ? { employeeId: id } : { studentId: id }),
    section: section || ''
  };
  USERS.push(newUser);
  persistUsers(); // FEATURE 1

  const roleLabel = role === 'teacher' ? 'Teacher' : 'Student';
  succEl.textContent = `${roleLabel} "${first} ${last}" added successfully!`;
  succEl.classList.remove('hidden');
  setTimeout(() => {
    closeAddPersonModal();
    renderPeopleGrid();
  }, 1800);
}

function openViewPersonModal(uid) {
  const u = USERS.find(x => x.id === uid);
  if (!u) return;
  viewPersonId = uid;

  const initials = (u.firstName[0] + (u.lastName[0] || '')).toUpperCase();
  document.getElementById('vp-avatar').textContent = initials;
  document.getElementById('vp-name').textContent = `${u.firstName} ${u.lastName}`;
  document.getElementById('vp-role-badge').textContent = u.role === 'teacher' ? 'Teacher · Faculty' : 'Student';
  document.getElementById('vp-first').value = u.firstName;
  document.getElementById('vp-last').value = u.lastName;
  document.getElementById('vp-email').value = u.email;
  document.getElementById('vp-sid').value = u.studentId || u.employeeId || '';
  document.getElementById('vp-section').value = u.section || '';
  document.getElementById('vp-pass').value = '';

  // Activity summary
  const userSubs = SUBMISSIONS.filter(s => s.studentId === uid);
  const graded = userSubs.filter(s => s.status === 'graded');
  const pending = userSubs.filter(s => s.status === 'pending');
  document.getElementById('vp-activity').innerHTML = `
    <div class="vp-act-item"><span class="vp-act-num">${userSubs.length}</span><span class="vp-act-label">Submitted</span></div>
    <div class="vp-act-item"><span class="vp-act-num">${graded.length}</span><span class="vp-act-label">Graded</span></div>
    <div class="vp-act-item"><span class="vp-act-num">${pending.length}</span><span class="vp-act-label">Pending</span></div>`;

  document.getElementById('vp-error').classList.add('hidden');
  document.getElementById('vp-success').classList.add('hidden');
  document.getElementById('view-person-modal').classList.remove('hidden');
}

function closeViewPersonModal() {
  document.getElementById('view-person-modal').classList.add('hidden');
  viewPersonId = null;
}

function saveViewedPerson() {
  if (!viewPersonId) return;
  const u = USERS.find(x => x.id === viewPersonId);
  if (!u) return;
  const errEl = document.getElementById('vp-error');
  const succEl = document.getElementById('vp-success');
  errEl.classList.add('hidden'); succEl.classList.add('hidden');

  const first = document.getElementById('vp-first').value.trim();
  const last = document.getElementById('vp-last').value.trim();
  const email = document.getElementById('vp-email').value.trim();
  const section = document.getElementById('vp-section').value.trim();
  const pass = document.getElementById('vp-pass').value;

  if (!first || !last || !email) { showError(errEl, 'Name and email are required.'); return; }
  const dup = USERS.find(x => x.email === email && x.id !== viewPersonId);
  if (dup) { showError(errEl, 'That email is already in use.'); return; }
  if (pass && pass.length < 8) { showError(errEl, 'New password must be at least 8 characters.'); return; }

  u.firstName = first;
  u.lastName = last;
  u.email = email;
  u.section = section;
  if (pass) u.password = pass;

  // Update submission names
  SUBMISSIONS.filter(s => s.studentId === viewPersonId).forEach(s => {
    s.studentName = `${first} ${last}`;
  });
  persistUsers(); // FEATURE 1
  persistSubmissions(); // FEATURE 1

  succEl.textContent = 'Profile saved!';
  succEl.classList.remove('hidden');
  document.getElementById('vp-name').textContent = `${first} ${last}`;
  document.getElementById('vp-avatar').textContent = (first[0] + (last[0] || '')).toUpperCase();
  document.getElementById('vp-pass').value = '';

  setTimeout(() => {
    closeViewPersonModal();
    renderPeopleGrid();
    renderSubmissionsList('all');
  }, 1500);
}

function deleteViewedPerson() {
  if (!viewPersonId) return;
  const u = USERS.find(x => x.id === viewPersonId);
  if (!u) return;
  if (confirm(`Remove ${u.firstName} ${u.lastName} from the system? This cannot be undone.`)) {
    USERS.splice(USERS.indexOf(u), 1);
    persistUsers(); // FEATURE 1
    closeViewPersonModal();
    renderPeopleGrid();
  }
}

function confirmDeleteUser(uid) {
  const u = USERS.find(x => x.id === uid);
  if (!u) return;
  if (confirm(`Remove "${u.firstName} ${u.lastName}" from the system?`)) {
    USERS.splice(USERS.indexOf(u), 1);
    persistUsers(); // FEATURE 1
    renderPeopleGrid();
  }
}

// Legacy alias (called from renderPeopleList old path)
function renderPeopleList() { renderPeopleGrid(); }

/* ── Submissions Detail Modal ── */
function openSubmissionsDetailModal() {
  const withSubs = new Set(SUBMISSIONS.map(s => s.studentId));
  const usersWithSubs = USERS.filter(u => withSubs.has(u.id));

  const list = document.getElementById('subs-detail-list');
  document.getElementById('subs-detail-title').textContent = `Users with Submissions (${usersWithSubs.length})`;

  if (!usersWithSubs.length) {
    list.innerHTML = '<p style="color:var(--gray-400);font-style:italic;padding:.5rem 0;">No submissions found.</p>';
  } else {
    list.innerHTML = usersWithSubs.map(u => {
      const userSubs = SUBMISSIONS.filter(s => s.studentId === u.id);
      const graded = userSubs.filter(s => s.status === 'graded').length;
      const pending = userSubs.filter(s => s.status === 'pending').length;
      const initials = (u.firstName[0] + (u.lastName[0] || '')).toUpperCase();
      return `
        <div class="subs-detail-row" data-uid="${u.id}">
          <div class="sdr-avatar">${initials}</div>
          <div class="sdr-info">
            <div class="sdr-name">${u.firstName} ${u.lastName}</div>
            <div class="sdr-email">${u.email}</div>
          </div>
          <div class="sdr-stats">
            <div class="sdr-stat"><span class="sdr-num">${userSubs.length}</span><span class="sdr-lbl">Total</span></div>
            <div class="sdr-stat"><span class="sdr-num sdr-graded">${graded}</span><span class="sdr-lbl">Graded</span></div>
            <div class="sdr-stat"><span class="sdr-num sdr-pending">${pending}</span><span class="sdr-lbl">Pending</span></div>
          </div>
          <button class="pc-view-btn" onclick="closeSubmissionsDetailModal(); openViewPersonModal('${u.id}');">View Profile</button>
        </div>`;
    }).join('');
  }

  document.getElementById('submissions-detail-modal').classList.remove('hidden');
}

function closeSubmissionsDetailModal() {
  document.getElementById('submissions-detail-modal').classList.add('hidden');
}

/* ══════════════════════════════════════════════
   PROFILE MANAGEMENT — Teacher & Student
══════════════════════════════════════════════ */
function initProfile() {
  // Teacher profile
  document.getElementById('save-profile-btn').addEventListener('click', saveTeacherProfile);

  // Student profile
  document.getElementById('sp-save-btn').addEventListener('click', saveStudentProfile);
}

function populateProfile() {
  if (!state.currentUser) return;
  const u = state.currentUser;
  document.getElementById('profile-first').value = u.firstName;
  document.getElementById('profile-last').value = u.lastName;
  document.getElementById('profile-pass').value = '';
  document.getElementById('profile-email-display').value = u.email;
  document.getElementById('profile-empid-display').value = u.employeeId || u.studentId || 'N/A';

  // Avatar header
  document.getElementById('tp-avatar-display').textContent = (u.firstName[0] + (u.lastName?.[0] || '')).toUpperCase();
  document.getElementById('tp-fullname-display').textContent = `${u.firstName} ${u.lastName}`;
  document.getElementById('tp-email-display').textContent = u.email;
}

function saveTeacherProfile() {
  if (!state.currentUser) return;
  const first = document.getElementById('profile-first').value.trim();
  const last = document.getElementById('profile-last').value.trim();
  const pass = document.getElementById('profile-pass').value;
  if (first) state.currentUser.firstName = first;
  if (last) state.currentUser.lastName = last;
  if (pass) state.currentUser.password = pass;

  // Refresh header UI
  document.getElementById('teacher-welcome-name').textContent = state.currentUser.firstName;
  document.getElementById('teacher-name').textContent = `${state.currentUser.firstName} ${state.currentUser.lastName}`;
  document.getElementById('teacher-avatar').textContent = (state.currentUser.firstName[0] + (state.currentUser.lastName?.[0] || '')).toUpperCase();

  // Re-populate profile header
  populateProfile();
  document.getElementById('profile-pass').value = '';

  const toast = document.getElementById('profile-toast');
  toast.classList.remove('hidden');
  setTimeout(() => toast.classList.add('hidden'), 3000);
}

function populateStudentProfile() {
  if (!state.currentUser) return;
  const u = state.currentUser;
  document.getElementById('sp-first').value = u.firstName;
  document.getElementById('sp-last').value = u.lastName;
  document.getElementById('sp-email-input').value = u.email;
  document.getElementById('sp-id-input').value = u.studentId || 'N/A';
  document.getElementById('sp-pass').value = '';

  // Header
  document.getElementById('sp-avatar-display').textContent = (u.firstName[0] + (u.lastName?.[0] || '')).toUpperCase();
  document.getElementById('sp-fullname-display').textContent = `${u.firstName} ${u.lastName}`;
  document.getElementById('sp-email-display').textContent = u.email;

  // Activity stats
  const mySubs = SUBMISSIONS.filter(s => s.studentId === u.id);
  document.getElementById('spa-submitted').textContent = mySubs.length;
  document.getElementById('spa-graded').textContent = mySubs.filter(s => s.status === 'graded').length;
  document.getElementById('spa-pending').textContent = mySubs.filter(s => s.status === 'pending').length;
}

function saveStudentProfile() {
  if (!state.currentUser) return;
  const first = document.getElementById('sp-first').value.trim();
  const last = document.getElementById('sp-last').value.trim();
  const pass = document.getElementById('sp-pass').value;
  if (!first || !last) { alert('Name cannot be blank.'); return; }
  if (pass && pass.length < 8) { alert('Password must be at least 8 characters.'); return; }

  state.currentUser.firstName = first;
  state.currentUser.lastName = last;
  if (pass) state.currentUser.password = pass;

  // Refresh sidebar UI
  document.getElementById('student-welcome-name').textContent = first;
  document.getElementById('student-name').textContent = `${first} ${last}`;
  document.getElementById('student-avatar').textContent = (first[0] + (last?.[0] || '')).toUpperCase();

  // Update submission names
  SUBMISSIONS.filter(s => s.studentId === state.currentUser.id).forEach(s => {
    s.studentName = `${first} ${last}`;
  });

  populateStudentProfile();
  document.getElementById('sp-pass').value = '';

  const toast = document.getElementById('sp-toast');
  toast.classList.remove('hidden');
  setTimeout(() => toast.classList.add('hidden'), 3000);
}

/* ══════════════════════════════════════════════
   NOTIFICATIONS
══════════════════════════════════════════════ */
function initNotifications() {
  // Show dot if there are unread notifications
  const hasUnread = NOTIFICATIONS.some(n => !n.read);
  if (hasUnread) {
    document.getElementById('notif-indicator')?.classList.remove('hidden');
  }

  document.getElementById('notif-toggle')?.addEventListener('click', toggleNotifications);

  // Close dropdown when clicking outside
  document.addEventListener('click', e => {
    const dropdown = document.getElementById('notif-dropdown');
    const toggle = document.getElementById('notif-toggle');
    if (dropdown && !dropdown.classList.contains('hidden') &&
        !dropdown.contains(e.target) && !toggle.contains(e.target)) {
      dropdown.classList.add('hidden');
    }
  });
}

function toggleNotifications() {
  const dropdown = document.getElementById('notif-dropdown');
  dropdown.classList.toggle('hidden');

  if (!dropdown.classList.contains('hidden')) {
    renderNotifications();
    // Mark all as read
    NOTIFICATIONS.forEach(n => n.read = true);
    const dot = document.getElementById('notif-indicator');
    if (dot) dot.classList.add('hidden');
  }
}

function renderNotifications() {
  const list = document.getElementById('notif-list');
  if (!NOTIFICATIONS.length) {
    list.innerHTML = '<p style="font-size:.83rem;color:var(--gray-400);font-style:italic;">No notifications.</p>';
    return;
  }
  list.innerHTML = NOTIFICATIONS.map(n => `
    <div style="font-size: .85rem; padding-bottom: .5rem; border-bottom: 1px solid var(--gray-100); ${!n.read ? 'font-weight: 600; color: var(--navy);' : 'color: var(--gray-600);'}">
      ${n.text}
      <div style="font-size: .7rem; color: var(--gray-400); margin-top: .2rem; font-weight: 400;">
        ${new Date(n.date).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })}
      </div>
    </div>
  `).join('');
}

/* ══════════════════════════════════════════════
   ADMIN DASHBOARD
══════════════════════════════════════════════ */
function initAdminDashboard() {
  document.querySelectorAll('#admin-sidebar .nav-item').forEach(item => {
    item.addEventListener('click', e => {
      e.preventDefault();
      switchAdminPanel(item.dataset.panel);
    });
  });
  const toggle = document.getElementById('admin-menu-toggle');
  if (toggle) {
    toggle.addEventListener('click', () => document.getElementById('admin-sidebar').classList.toggle('open'));
  }
}

function loadAdminDashboard(user) {
  document.getElementById('admin-welcome-name').textContent = user.firstName;
  document.getElementById('admin-name').textContent = user.firstName + ' ' + user.lastName;
  document.getElementById('admin-avatar').textContent = user.firstName[0];
  switchAdminPanel('a-overview');
}

function switchAdminPanel(panelId) {
  document.querySelectorAll('#admin-sidebar .nav-item').forEach(item => {
    item.classList.toggle('active', item.dataset.panel === panelId);
  });
  document.querySelectorAll('#admin-main .panel').forEach(panel => {
    panel.classList.toggle('active', panel.id === panelId);
  });
  document.getElementById('admin-sidebar').classList.remove('open');
  if (panelId === 'a-people') renderPeopleList();
}

/* ══════════════════════════════════════════════
   GLOBAL UTILITY FUNCTIONS
══════════════════════════════════════════════ */

function previewSubmission(id) {
  const s = SUBMISSIONS.find(x => x.id === id);
  if (!s) return;
  alert(`Submission Preview\n\nStatus: ${s.status}\nContent:\n\n"${s.content.substring(0, 300)}..."`);
}