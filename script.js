/**
 * StudyOS — script.js
 * Student Productivity Dashboard
 * Pure Vanilla JS · No frameworks
 */

'use strict';

/* ═══════════════════════════════════════════
   STATE
═══════════════════════════════════════════ */
const STATE = {
  tasks:       [],      // Array of task objects
  studyLog:    {},      // { subject: totalHours }
  weeklyHours: [],      // [Mon..Sun] hours studied
  pomSessions: 0,       // Completed pomodoro sessions today
  pomBreaks:   0,       // Breaks taken today
  pomFocusMin: 0,       // Total focus minutes today
  streak:      0,       // Day streak
  profile: {
    name:     'Scholar',
    email:    'student@studyos.app',
    goal:     6,
    notifs:   true,
    sounds:   true,
  },
  theme: 'dark',
};

/* ═══════════════════════════════════════════
   LOCAL STORAGE
═══════════════════════════════════════════ */
function saveState() {
  try {
    localStorage.setItem('studyos_state', JSON.stringify(STATE));
  } catch (e) { console.warn('Storage unavailable', e); }
}

function loadState() {
  try {
    const raw = localStorage.getItem('studyos_state');
    if (!raw) return;
    const saved = JSON.parse(raw);
    Object.assign(STATE, saved);
  } catch (e) { console.warn('Could not load state', e); }
}

/* ═══════════════════════════════════════════
   UTILITIES
═══════════════════════════════════════════ */
const $ = (sel, ctx = document) => ctx.querySelector(sel);
const $$ = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function formatDate(isoStr) {
  if (!isoStr) return '';
  const d = new Date(isoStr + 'T00:00:00');
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function daysUntil(isoStr) {
  if (!isoStr) return null;
  const today = new Date(); today.setHours(0,0,0,0);
  const due   = new Date(isoStr + 'T00:00:00');
  return Math.ceil((due - today) / 86400000);
}

function clamp(v, min, max) { return Math.min(Math.max(v, min), max); }

/* ═══════════════════════════════════════════
   LOADER
═══════════════════════════════════════════ */
function hideLoader() {
  const loader = $('#loader');
  if (!loader) return;
  setTimeout(() => {
    loader.classList.add('hidden');
    // Remove from DOM after transition
    loader.addEventListener('transitionend', () => loader.remove(), { once: true });
  }, 900);
}

/* ═══════════════════════════════════════════
   TOAST NOTIFICATIONS
═══════════════════════════════════════════ */
function showToast(msg, type = 'default', duration = 3000) {
  const container = $('#toast-container');
  const toast = document.createElement('div');
  toast.className = `toast toast--${type}`;
  const icon = { success: '✓', error: '✕', info: 'ℹ', default: '◈' }[type] || '◈';
  toast.innerHTML = `<span>${icon}</span><span>${msg}</span>`;
  container.appendChild(toast);

  // Notify if enabled
  if (STATE.profile.notifs && 'Notification' in window &&
      Notification.permission === 'granted' && type !== 'default') {
    new Notification('StudyOS', { body: msg, icon: '' });
  }

  setTimeout(() => {
    toast.classList.add('out');
    toast.addEventListener('animationend', () => toast.remove(), { once: true });
  }, duration);
}

/* ═══════════════════════════════════════════
   THEME
═══════════════════════════════════════════ */
function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  STATE.theme = theme;

  const label = $('.theme-toggle__label');
  if (label) label.textContent = theme === 'dark' ? 'Dark Mode' : 'Light Mode';
}

function toggleTheme() {
  const next = STATE.theme === 'dark' ? 'light' : 'dark';
  applyTheme(next);
  saveState();
  showToast(`Switched to ${next} mode`, 'info', 2000);
}

/* ═══════════════════════════════════════════
   SIDEBAR / NAVIGATION
═══════════════════════════════════════════ */
let currentPage = 'home';

function initNav() {
  const hamburger = $('#hamburger');
  const sidebar   = $('#sidebar');

  // Create overlay
  const overlay = document.createElement('div');
  overlay.className = 'sidebar-overlay';
  overlay.id = 'sidebar-overlay';
  document.body.appendChild(overlay);

  hamburger.addEventListener('click', () => {
    const open = sidebar.classList.toggle('open');
    hamburger.classList.toggle('open', open);
    hamburger.setAttribute('aria-expanded', open);
    overlay.classList.toggle('show', open);
  });

  overlay.addEventListener('click', closeSidebar);

  // Nav items
  $$('.nav-item').forEach(btn => {
    btn.addEventListener('click', () => {
      navigateTo(btn.dataset.page);
      closeSidebar();
    });
  });

  // Inline "view all" and page-jump buttons
  document.addEventListener('click', e => {
    const target = e.target.closest('[data-page]');
    if (target && !target.classList.contains('nav-item')) {
      navigateTo(target.dataset.page);
    }
  });

  // Theme toggles
  $('#theme-toggle').addEventListener('click', toggleTheme);
  $('#theme-toggle-mobile').addEventListener('click', toggleTheme);
}

function closeSidebar() {
  const sidebar = $('#sidebar');
  const hamburger = $('#hamburger');
  const overlay = $('#sidebar-overlay');
  sidebar.classList.remove('open');
  hamburger.classList.remove('open');
  hamburger.setAttribute('aria-expanded', 'false');
  if (overlay) overlay.classList.remove('show');
}

function navigateTo(page) {
  if (page === currentPage) return;
  currentPage = page;

  // Hide all pages
  $$('.page').forEach(p => {
    p.classList.remove('active');
    p.setAttribute('hidden', '');
  });

  // Show target
  const target = $(`#page-${page}`);
  if (target) {
    target.removeAttribute('hidden');
    target.classList.add('active');
  }

  // Update nav
  $$('.nav-item').forEach(btn => {
    const active = btn.dataset.page === page;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-current', active ? 'page' : 'false');
  });

  // Update topbar title
  const titles = { home: 'Dashboard', tasks: 'Tasks', progress: 'Progress', pomodoro: 'Pomodoro', settings: 'Settings' };
  const topbarTitle = $('#topbar-title');
  if (topbarTitle) topbarTitle.textContent = titles[page] || page;

  // Re-trigger scroll reveals
  triggerReveal();

  // Page-specific refresh
  if (page === 'home')     refreshHome();
  if (page === 'tasks')    renderTaskList();
  if (page === 'progress') refreshProgress();
  if (page === 'settings') refreshSettings();
}

/* ═══════════════════════════════════════════
   SCROLL REVEAL
═══════════════════════════════════════════ */
function triggerReveal() {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry, i) => {
      if (entry.isIntersecting) {
        setTimeout(() => entry.target.classList.add('visible'), i * 80);
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.05 });

  $$('.reveal').forEach(el => {
    if (!el.classList.contains('visible')) observer.observe(el);
  });
}

/* ═══════════════════════════════════════════
   MODAL
═══════════════════════════════════════════ */
let selectedPriority = 'low';

function openModal() {
  const overlay = $('#modal-overlay');
  overlay.classList.add('open');
  // Set min date to today
  const today = new Date().toISOString().split('T')[0];
  $('#task-due').setAttribute('min', today);
  setTimeout(() => $('#task-title').focus(), 100);
}

function closeModal() {
  const overlay = $('#modal-overlay');
  overlay.classList.remove('open');
  clearForm();
}

function clearForm() {
  $('#task-form').reset();
  selectedPriority = 'low';
  $$('.pri-btn').forEach(b => b.classList.remove('active'));
  $('.pri-btn--low').classList.add('active');
  $$('.form-error').forEach(e => e.textContent = '');
  $$('.form-group input, .form-group select, .form-group textarea')
    .forEach(f => f.classList.remove('invalid'));
}

function initModal() {
  // Open buttons
  ['#open-add-task','#open-add-task-2','#open-add-task-3'].forEach(sel => {
    const btn = $(sel);
    if (btn) btn.addEventListener('click', openModal);
  });

  // Close
  $('#modal-close').addEventListener('click', closeModal);
  $('#modal-overlay').addEventListener('click', e => {
    if (e.target === $('#modal-overlay')) closeModal();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeModal();
  });

  // Priority buttons
  $$('.pri-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      $$('.pri-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      selectedPriority = btn.dataset.pri;
    });
  });

  // Form submit
  $('#task-form').addEventListener('submit', handleAddTask);
}

/* ═══════════════════════════════════════════
   TASK MANAGEMENT
═══════════════════════════════════════════ */
function handleAddTask(e) {
  e.preventDefault();
  let valid = true;

  const title   = $('#task-title').value.trim();
  const subject = $('#task-subject').value;
  const due     = $('#task-due').value;
  const notes   = $('#task-notes').value.trim();

  // Validate title
  if (!title) {
    $('#err-title').textContent = 'Task title is required.';
    $('#task-title').classList.add('invalid');
    valid = false;
  } else {
    $('#err-title').textContent = '';
    $('#task-title').classList.remove('invalid');
  }

  // Validate due date
  if (!due) {
    $('#err-due').textContent = 'Please select a due date.';
    $('#task-due').classList.add('invalid');
    valid = false;
  } else {
    $('#err-due').textContent = '';
    $('#task-due').classList.remove('invalid');
  }

  if (!valid) return;

  const task = {
    id:       uid(),
    title,
    subject:  subject || 'Other',
    due,
    priority: selectedPriority,
    notes,
    done:     false,
    createdAt: new Date().toISOString(),
  };

  STATE.tasks.unshift(task);
  saveState();
  closeModal();
  showToast('Task added successfully!', 'success');
  refreshHome();
  if (currentPage === 'tasks') renderTaskList();
}

function toggleTaskDone(id) {
  const task = STATE.tasks.find(t => t.id === id);
  if (!task) return;
  task.done = !task.done;
  saveState();
  refreshHome();
  renderTaskList();
  showToast(task.done ? 'Task completed! 🎉' : 'Task marked as pending.', task.done ? 'success' : 'info');
}

function deleteTask(id) {
  const idx = STATE.tasks.findIndex(t => t.id === id);
  if (idx === -1) return;
  STATE.tasks.splice(idx, 1);
  saveState();
  refreshHome();
  renderTaskList();
  showToast('Task removed.', 'info');
}

/* ── Render task list ── */
let activeFilter = 'all';

function initFilters() {
  $$('.filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      $$('.filter-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      activeFilter = btn.dataset.filter;
      renderTaskList();
    });
  });
}

function getFilteredTasks() {
  switch (activeFilter) {
    case 'pending': return STATE.tasks.filter(t => !t.done);
    case 'done':    return STATE.tasks.filter(t => t.done);
    case 'high':    return STATE.tasks.filter(t => t.priority === 'high');
    default:        return STATE.tasks;
  }
}

function renderTaskList() {
  const list = $('#task-list');
  if (!list) return;
  const tasks = getFilteredTasks();

  if (!tasks.length) {
    list.innerHTML = `
      <div class="empty-state empty-state--lg">
        <span aria-hidden="true">📝</span>
        <p>No tasks found.</p>
        <button class="btn btn--primary" id="open-add-task-3">Add your first task</button>
      </div>`;
    const btn = $('#open-add-task-3');
    if (btn) btn.addEventListener('click', openModal);
    return;
  }

  list.innerHTML = tasks.map(task => {
    const days = daysUntil(task.due);
    const overdue = days !== null && days < 0;
    const dueLabel = days === null ? '' :
      days === 0 ? '⚠ Due today' :
      days < 0   ? `⚠ ${Math.abs(days)}d overdue` :
                   `${days}d left`;

    return `
      <article class="task-card ${task.done ? 'done' : ''}" data-id="${task.id}" role="listitem">
        <button class="task-check ${task.done ? 'checked' : ''}"
          aria-label="${task.done ? 'Mark pending' : 'Mark complete'}"
          data-action="toggle" data-id="${task.id}">
          ${task.done ? '✓' : ''}
        </button>
        <div class="task-card__body">
          <div class="task-card__name">${escapeHtml(task.title)}</div>
          <div class="task-card__meta">
            ${task.subject ? `<span class="badge badge--subj">${task.subject}</span>` : ''}
            <span class="badge badge--${task.priority}">${task.priority}</span>
            ${task.due ? `<span style="color:${overdue ? 'var(--red)' : 'var(--text-3)'}">${dueLabel || formatDate(task.due)}</span>` : ''}
          </div>
          ${task.notes ? `<p style="font-size:0.78rem;color:var(--text-3);margin-top:0.4rem;">${escapeHtml(task.notes)}</p>` : ''}
        </div>
        <div class="task-card__actions">
          <button class="btn-icon-sm btn-icon-sm--del" data-action="delete" data-id="${task.id}" aria-label="Delete task">✕</button>
        </div>
      </article>`;
  }).join('');

  // Event delegation
  list.addEventListener('click', handleTaskListClick, { once: true });
}

function handleTaskListClick(e) {
  const btn = e.target.closest('[data-action]');
  if (!btn) {
    // Re-attach if clicked elsewhere
    $('#task-list').addEventListener('click', handleTaskListClick, { once: true });
    return;
  }
  const { action, id } = btn.dataset;
  if (action === 'toggle') toggleTaskDone(id);
  if (action === 'delete') deleteTask(id);
}

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/* ═══════════════════════════════════════════
   HOME DASHBOARD
═══════════════════════════════════════════ */
function refreshHome() {
  const total   = STATE.tasks.length;
  const done    = STATE.tasks.filter(t => t.done).length;
  const pending = total - done;
  const pct     = total ? Math.round((done / total) * 100) : 0;

  // Stats
  animateCount('#stat-total',   total);
  animateCount('#stat-done',    done);
  animateCount('#stat-pending', pending);
  animateCount('#stat-streak',  STATE.streak);

  // Progress bar
  const bar = $('#overall-bar');
  const pctEl = $('#completion-pct');
  const wrap = $('#overall-bar-wrap');
  if (bar)  { setTimeout(() => bar.style.width = pct + '%', 100); }
  if (pctEl) pctEl.textContent = pct + '%';
  if (wrap)  wrap.setAttribute('aria-valuenow', pct);

  // Date
  const dateEl = $('#home-date');
  if (dateEl) {
    const now = new Date();
    dateEl.textContent = now.toLocaleDateString('en-GB', {
      weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
    });
  }

  // Greeting
  const title = $('.page-title');
  if (title) {
    const h = new Date().getHours();
    const greet = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
    title.innerHTML = `${greet}, ${escapeHtml(STATE.profile.name)} <span aria-hidden="true">✦</span>`;
  }

  // Task preview
  renderTaskPreview();

  // Subject breakdown
  renderSubjectBreakdown();
}

function animateCount(sel, target) {
  const el = $(sel);
  if (!el) return;
  const start = parseInt(el.textContent, 10) || 0;
  const duration = 600;
  const startTime = performance.now();

  function update(now) {
    const elapsed = now - startTime;
    const progress = Math.min(elapsed / duration, 1);
    el.textContent = Math.round(start + (target - start) * easeOut(progress));
    if (progress < 1) requestAnimationFrame(update);
  }
  requestAnimationFrame(update);
}
function easeOut(t) { return 1 - Math.pow(1 - t, 3); }

function renderTaskPreview() {
  const list = $('#task-preview-list');
  if (!list) return;
  const upcoming = STATE.tasks.filter(t => !t.done).slice(0, 5);

  if (!upcoming.length) {
    list.innerHTML = '<li class="empty-state">No pending tasks — you\'re all caught up!</li>';
    return;
  }

  list.innerHTML = upcoming.map(t => `
    <li class="task-preview-item">
      <span class="task-preview-dot task-preview-dot--${t.priority}" aria-hidden="true"></span>
      <span class="task-preview-name">${escapeHtml(t.title)}</span>
      <span class="task-preview-due">${formatDate(t.due)}</span>
    </li>`).join('');
}

function renderSubjectBreakdown() {
  const el = $('#subject-breakdown');
  if (!el) return;

  const counts = {};
  STATE.tasks.forEach(t => {
    counts[t.subject] = (counts[t.subject] || 0) + 1;
  });

  if (!Object.keys(counts).length) {
    el.innerHTML = '<p class="empty-state">No tasks yet.</p>';
    return;
  }

  const total = STATE.tasks.length;
  el.innerHTML = Object.entries(counts)
    .sort((a,b) => b[1] - a[1])
    .map(([subj, count]) => {
      const pct = Math.round((count / total) * 100);
      return `
        <div class="subject-row">
          <div class="subject-row__header">
            <span class="subject-row__label">${subj}</span>
            <span class="subject-row__count">${count} task${count !== 1 ? 's' : ''}</span>
          </div>
          <div class="progress-bar-wrap">
            <div class="progress-bar" style="width:${pct}%;background:var(--blue)"></div>
          </div>
        </div>`;
    }).join('');
}

/* ═══════════════════════════════════════════
   PROGRESS PAGE
═══════════════════════════════════════════ */
const SUBJECTS_COLOR = {
  Math: 'var(--accent)', CS: 'var(--blue)', Physics: 'var(--green)',
  Literature: 'var(--red)', History: 'var(--accent-2)', Other: 'var(--text-3)',
};

function refreshProgress() {
  renderSubjectProgress();
  renderWeekChart();
  renderMilestones();
}

function renderSubjectProgress() {
  const el = $('#subject-progress-list');
  if (!el) return;
  const log = STATE.studyLog;

  if (!Object.keys(log).length) {
    el.innerHTML = '<p class="empty-state">No study sessions logged yet.</p>';
    return;
  }

  const maxHours = Math.max(...Object.values(log), 1);
  el.innerHTML = Object.entries(log)
    .sort((a,b) => b[1] - a[1])
    .map(([subj, hrs]) => {
      const pct = Math.round((hrs / maxHours) * 100);
      const color = SUBJECTS_COLOR[subj] || 'var(--text-2)';
      return `
        <div class="subj-prog-row">
          <div class="subj-prog-row__header">
            <span class="subj-prog-row__label">${subj}</span>
            <span class="subj-prog-row__val">${hrs}h</span>
          </div>
          <div class="progress-bar-wrap">
            <div class="progress-bar" style="width:${pct}%;background:${color}"></div>
          </div>
        </div>`;
    }).join('');
}

function renderWeekChart() {
  const el = $('#week-chart');
  if (!el) return;

  // Ensure we have 7 days
  while (STATE.weeklyHours.length < 7) STATE.weeklyHours.push(0);
  const hours = STATE.weeklyHours.slice(0, 7);
  const maxH = Math.max(...hours, 1);

  el.innerHTML = hours.map((h, i) => {
    const pct = Math.round((h / maxH) * 100);
    return `
      <div class="week-bar-wrap">
        <div class="week-bar" style="height:${clamp(pct, 2, 100)}%">
          ${h > 0 ? `<span class="week-bar__label">${h}h</span>` : ''}
        </div>
      </div>`;
  }).join('');
}

function renderMilestones() {
  const el = $('#milestone-list');
  if (!el) return;

  const totalDone  = STATE.tasks.filter(t => t.done).length;
  const totalTasks = STATE.tasks.length;
  const totalHrs   = Object.values(STATE.studyLog).reduce((a,b) => a+b, 0);

  const milestones = [
    { title: 'First task added',    sub: 'Start your journey',      achieved: totalTasks >= 1,   icon: '🌱' },
    { title: '5 tasks completed',   sub: `${totalDone}/5 done`,     achieved: totalDone >= 5,    icon: '⭐' },
    { title: '10 tasks completed',  sub: `${totalDone}/10 done`,    achieved: totalDone >= 10,   icon: '🏆' },
    { title: 'First study session', sub: 'Log a study session',     achieved: totalHrs > 0,      icon: '📚' },
    { title: '10 hours studied',    sub: `${totalHrs}/10 hours`,    achieved: totalHrs >= 10,    icon: '🎯' },
    { title: '3-day streak',        sub: `${STATE.streak}/3 days`,  achieved: STATE.streak >= 3, icon: '🔥' },
    { title: 'Pomodoro pro',        sub: '10 sessions completed',   achieved: STATE.pomSessions >= 10, icon: '🍅' },
  ];

  el.innerHTML = milestones.map(m => `
    <li class="milestone-item ${m.achieved ? 'achieved' : ''}">
      <span class="milestone-item__icon" aria-hidden="true">${m.icon}</span>
      <div class="milestone-item__info">
        <div class="milestone-item__title">${m.title}</div>
        <div class="milestone-item__sub">${m.sub}</div>
      </div>
      <span aria-label="${m.achieved ? 'achieved' : 'not yet'}">${m.achieved ? '✓' : '○'}</span>
    </li>`).join('');
}

function initStudyLog() {
  const form = $('#study-log-form');
  if (!form) return;

  form.addEventListener('submit', e => {
    e.preventDefault();
    const subj = $('#log-subject').value;
    const hrs  = parseFloat($('#log-hours').value);

    if (!subj || !hrs || hrs <= 0) {
      showToast('Please fill in subject and hours.', 'error');
      return;
    }

    STATE.studyLog[subj] = (STATE.studyLog[subj] || 0) + hrs;

    // Add to today (index based on day of week, Mon=0)
    const dayIdx = (new Date().getDay() + 6) % 7; // Mon=0
    while (STATE.weeklyHours.length < 7) STATE.weeklyHours.push(0);
    STATE.weeklyHours[dayIdx] = (STATE.weeklyHours[dayIdx] || 0) + hrs;

    saveState();
    form.reset();
    renderSubjectProgress();
    renderWeekChart();
    renderMilestones();
    showToast(`Logged ${hrs}h of ${subj}!`, 'success');
  });
}

/* ═══════════════════════════════════════════
   POMODORO TIMER
═══════════════════════════════════════════ */
const POM_MODES = {
  work:  { label: 'Focus Time',   secs: 25 * 60, color: 'var(--accent)' },
  short: { label: 'Short Break',  secs:  5 * 60, color: 'var(--green)' },
  long:  { label: 'Long Break',   secs: 15 * 60, color: 'var(--blue)' },
};

const pom = {
  mode:      'work',
  remaining: POM_MODES.work.secs,
  total:     POM_MODES.work.secs,
  running:   false,
  interval:  null,
};

function initPomodoro() {
  $$('.pom-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      if (pom.running) {
        showToast('Stop the timer before switching modes.', 'info');
        return;
      }
      $$('.pom-tab').forEach(t => { t.classList.remove('active'); t.setAttribute('aria-selected', 'false'); });
      tab.classList.add('active');
      tab.setAttribute('aria-selected', 'true');
      setPomMode(tab.dataset.mode);
    });
  });

  $('#pom-start').addEventListener('click', togglePomodoro);
  $('#pom-reset').addEventListener('click', resetPomodoro);
  $('#pom-skip').addEventListener('click',  skipPomodoro);

  renderPomDisplay();
  renderPomDots();
}

function setPomMode(mode) {
  pom.mode      = mode;
  pom.remaining = POM_MODES[mode].secs;
  pom.total     = POM_MODES[mode].secs;
  renderPomDisplay();
}

function togglePomodoro() {
  if (pom.running) {
    pausePomodoro();
  } else {
    startPomodoro();
  }
}

function startPomodoro() {
  pom.running = true;
  $('#pom-start').textContent = 'Pause';
  pom.interval = setInterval(() => {
    pom.remaining--;
    renderPomDisplay();
    if (pom.remaining <= 0) {
      clearInterval(pom.interval);
      onPomComplete();
    }
  }, 1000);
}

function pausePomodoro() {
  pom.running = false;
  clearInterval(pom.interval);
  $('#pom-start').textContent = 'Resume';
}

function resetPomodoro() {
  pom.running = false;
  clearInterval(pom.interval);
  pom.remaining = pom.total;
  $('#pom-start').textContent = 'Start';
  renderPomDisplay();
}

function skipPomodoro() {
  pom.running = false;
  clearInterval(pom.interval);
  pom.remaining = 0;
  onPomComplete();
}

function onPomComplete() {
  pom.running = false;
  $('#pom-start').textContent = 'Start';

  if (pom.mode === 'work') {
    STATE.pomSessions++;
    STATE.pomFocusMin += Math.round(pom.total / 60);
    showToast('Focus session complete! Take a break. 🍅', 'success');

    // Auto-switch to break
    const isLong = STATE.pomSessions % 4 === 0;
    setPomMode(isLong ? 'long' : 'short');
    $$('.pom-tab').forEach(t => {
      const m = t.dataset.mode;
      const active = m === (isLong ? 'long' : 'short');
      t.classList.toggle('active', active);
      t.setAttribute('aria-selected', active ? 'true' : 'false');
    });
  } else {
    STATE.pomBreaks++;
    showToast('Break over — back to work! 💪', 'info');
    setPomMode('work');
    $$('.pom-tab').forEach(t => {
      const active = t.dataset.mode === 'work';
      t.classList.toggle('active', active);
      t.setAttribute('aria-selected', active ? 'true' : 'false');
    });
  }

  saveState();
  renderPomDots();
  updatePomStats();

  // Sound (Web Audio API beep)
  if (STATE.profile.sounds) playBeep();
}

function renderPomDisplay() {
  const mins = Math.floor(pom.remaining / 60).toString().padStart(2, '0');
  const secs = (pom.remaining % 60).toString().padStart(2, '0');
  const display = $(`#pom-display`);
  if (display) display.textContent = `${mins}:${secs}`;

  // Ring progress
  const ring = $('#pom-ring-fill');
  if (ring) {
    const progress = pom.remaining / pom.total;
    const circumference = 2 * Math.PI * 100; // r=100
    ring.style.strokeDashoffset = circumference * (1 - progress);
    const isBreak = pom.mode !== 'work';
    ring.classList.toggle('break', isBreak);
  }

  // Phase label
  const label = $('#pom-phase-label');
  if (label) label.textContent = POM_MODES[pom.mode].label;

  // Browser tab title
  if (currentPage === 'pomodoro') {
    document.title = `${mins}:${secs} — StudyOS`;
  }
}

function renderPomDots() {
  const container = $('#pom-dots');
  if (!container) return;
  container.innerHTML = Array.from({ length: Math.max(4, STATE.pomSessions + 1) }, (_, i) =>
    `<span class="pom-dot ${i < STATE.pomSessions ? 'done' : ''}" aria-hidden="true"></span>`
  ).join('');
}

function updatePomStats() {
  const el1 = $('#pom-stat-sessions');
  const el2 = $('#pom-stat-time');
  const el3 = $('#pom-stat-breaks');
  if (el1) el1.textContent = STATE.pomSessions;
  if (el2) el2.textContent = `${STATE.pomFocusMin} min`;
  if (el3) el3.textContent = STATE.pomBreaks;
}

function playBeep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain); gain.connect(ctx.destination);
    osc.frequency.value = 880;
    osc.type = 'sine';
    gain.gain.setValueAtTime(0.3, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
    osc.start(); osc.stop(ctx.currentTime + 0.6);
  } catch(e) { /* audio not available */ }
}

/* ═══════════════════════════════════════════
   SETTINGS
═══════════════════════════════════════════ */
function initSettings() {
  const form = $('#settings-form');
  if (form) {
    form.addEventListener('submit', handleSaveSettings);
  }

  const clearBtn = $('#clear-data-btn');
  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      if (confirm('Are you sure? This will delete ALL your data permanently.')) {
        STATE.tasks = [];
        STATE.studyLog = {};
        STATE.weeklyHours = [];
        STATE.pomSessions = 0;
        STATE.pomBreaks = 0;
        STATE.pomFocusMin = 0;
        STATE.streak = 0;
        saveState();
        refreshHome();
        showToast('All data cleared.', 'info');
      }
    });
  }
}

function handleSaveSettings(e) {
  e.preventDefault();
  let valid = true;

  const name  = $('#set-name').value.trim();
  const email = $('#set-email').value.trim();
  const goal  = parseFloat($('#set-goal').value);

  if (!name) {
    $('#err-set-name').textContent = 'Name is required.';
    $('#set-name').classList.add('invalid');
    valid = false;
  } else {
    $('#err-set-name').textContent = '';
    $('#set-name').classList.remove('invalid');
  }

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    $('#err-set-email').textContent = 'Enter a valid email address.';
    $('#set-email').classList.add('invalid');
    valid = false;
  } else {
    $('#err-set-email').textContent = '';
    $('#set-email').classList.remove('invalid');
  }

  if (!valid) return;

  STATE.profile.name   = name;
  STATE.profile.email  = email;
  STATE.profile.goal   = goal || 6;
  STATE.profile.notifs = $('#set-notifs').checked;
  STATE.profile.sounds = $('#set-sounds').checked;

  saveState();
  refreshSettings();
  refreshHome();
  showToast('Profile saved! ✓', 'success');
}

function refreshSettings() {
  // Update profile card
  const avatar = $('#profile-avatar');
  const nameEl = $('#profile-display-name');
  const emailEl = $('#profile-display-email');
  if (avatar) avatar.textContent = STATE.profile.name.charAt(0).toUpperCase();
  if (nameEl) nameEl.textContent = STATE.profile.name;
  if (emailEl) emailEl.textContent = STATE.profile.email;

  // Populate form
  const setName  = $('#set-name');
  const setEmail = $('#set-email');
  const setGoal  = $('#set-goal');
  const setNotifs = $('#set-notifs');
  const setSounds = $('#set-sounds');
  if (setName)   setName.value   = STATE.profile.name;
  if (setEmail)  setEmail.value  = STATE.profile.email;
  if (setGoal)   setGoal.value   = STATE.profile.goal;
  if (setNotifs) setNotifs.checked = STATE.profile.notifs;
  if (setSounds) setSounds.checked = STATE.profile.sounds;
}

/* ═══════════════════════════════════════════
   STREAK TRACKING
═══════════════════════════════════════════ */
function updateStreak() {
  const today = new Date().toDateString();
  const lastLogin = localStorage.getItem('studyos_last_login');

  if (!lastLogin) {
    STATE.streak = 1;
  } else {
    const last = new Date(lastLogin);
    const diff = Math.floor((new Date() - last) / 86400000);
    if (diff === 0) {
      // Same day, no change
    } else if (diff === 1) {
      STATE.streak++;
    } else {
      STATE.streak = 1; // Reset
    }
  }

  localStorage.setItem('studyos_last_login', today);
  saveState();
}

/* ═══════════════════════════════════════════
   INIT
═══════════════════════════════════════════ */
document.addEventListener('DOMContentLoaded', () => {
  loadState();
  applyTheme(STATE.theme);
  updateStreak();

  initNav();
  initModal();
  initFilters();
  initPomodoro();
  initStudyLog();
  initSettings();

  refreshHome();
  updatePomStats();
  renderPomDots();

  // Trigger reveal for initial page
  setTimeout(triggerReveal, 200);

  // Hide loader
  hideLoader();

  // Window focus → reset page title
  window.addEventListener('focus', () => {
    if (currentPage !== 'pomodoro') document.title = 'StudyOS — Student Productivity Dashboard';
  });

  // Request notification permission
  if ('Notification' in window && Notification.permission === 'default') {
    Notification.requestPermission();
  }
});
