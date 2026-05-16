'use strict';

/* ═══════════════════════════════════════════════
   1. STATE & CONSTANTS
═══════════════════════════════════════════════ */

let tasks         = [];
let currentFilter = 'all';
let currentSort   = 'newest';
let searchQuery   = '';
let editingId     = null;

const STORAGE_KEY    = 'taskflow_tasks';
const THEME_KEY      = 'taskflow_theme';
const PRIORITY_ORDER = { high: 0, medium: 1, low: 2 };

/* ═══════════════════════════════════════════════
   2. LOCALSTORAGE HELPERS
═══════════════════════════════════════════════ */

function loadTasks() {
  try {
    tasks = JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
  } catch {
    tasks = [];
  }
}

function saveTasks() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
}

/* ═══════════════════════════════════════════════
   3. UTILITY HELPERS
═══════════════════════════════════════════════ */

function generateId() {
  return Date.now() + Math.floor(Math.random() * 1000);
}

function formatDate(dateStr) {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function dueDateStatus(dateStr) {
  if (!dateStr) return '';
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const [y, m, d] = dateStr.split('-').map(Number);
  const due = new Date(y, m - 1, d);
  if (due < today) return 'overdue';
  if (due.getTime() === today.getTime()) return 'today';
  return 'upcoming';
}

/* ═══════════════════════════════════════════════
   4. RENDER ENGINE
═══════════════════════════════════════════════ */

function render() {
  const list       = document.getElementById('task-list');
  const emptyState = document.getElementById('empty-state');

  // 1. Filter
  let visible = tasks.filter(t => {
    if (currentFilter === 'active')    return !t.done;
    if (currentFilter === 'completed') return  t.done;
    if (currentFilter === 'high')      return  t.priority === 'high';
    return true;
  });

  // 2. Search
  if (searchQuery) {
    const q = searchQuery.toLowerCase();
    visible = visible.filter(t =>
      t.text.toLowerCase().includes(q) ||
      (t.note && t.note.toLowerCase().includes(q))
    );
  }

  // 3. Sort
  visible = [...visible].sort((a, b) => {
    switch (currentSort) {
      case 'oldest':   return a.createdAt - b.createdAt;
      case 'priority': return PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
      case 'duedate':
        if (!a.dueDate && !b.dueDate) return 0;
        if (!a.dueDate) return 1;
        if (!b.dueDate) return -1;
        return a.dueDate.localeCompare(b.dueDate);
      case 'alpha':    return a.text.localeCompare(b.text);
      default:         return b.createdAt - a.createdAt;
    }
  });

  // 4. Build DOM
  list.innerHTML = '';

  if (visible.length === 0) {
    emptyState.classList.remove('hidden');
  } else {
    emptyState.classList.add('hidden');
    visible.forEach(task => list.appendChild(createTaskElement(task)));
  }

  updateProgress();
  updateFooterCount();
}

function createTaskElement(task) {
  const li = document.createElement('li');
  li.className = 'task-item priority-' + task.priority + (task.done ? ' done' : '');
  li.dataset.id = task.id;

  // Checkbox
  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.className = 'task-checkbox';
  checkbox.checked = task.done;
  checkbox.setAttribute('aria-label', 'Mark task complete');
  checkbox.addEventListener('change', () => toggleTask(task.id));

  // Body
  const body = document.createElement('div');
  body.className = 'task-body';

  const textEl = document.createElement('span');
  textEl.className = 'task-text';
  textEl.textContent = task.text;

  const meta = document.createElement('div');
  meta.className = 'task-meta';

  // Priority badge
  const badge = document.createElement('span');
  badge.className = 'priority-badge badge-' + task.priority;
  badge.textContent = task.priority;
  meta.appendChild(badge);

  // Note
  if (task.note) {
    const noteEl = document.createElement('span');
    noteEl.className = 'task-note';
    noteEl.textContent = task.note;
    meta.appendChild(noteEl);
  }

  // Due date
  if (task.dueDate) {
    const status = dueDateStatus(task.dueDate);
    const dueEl = document.createElement('span');
    dueEl.className = 'task-due ' + status;
    dueEl.textContent = status === 'today'
      ? 'Due Today'
      : (status === 'overdue' ? 'Overdue: ' : 'Due: ') + formatDate(task.dueDate);
    meta.appendChild(dueEl);
  }

  body.appendChild(textEl);
  body.appendChild(meta);

  // Action buttons
  const actions = document.createElement('div');
  actions.className = 'task-actions';

  const editBtn = document.createElement('button');
  editBtn.className = 'action-btn edit';
  editBtn.textContent = 'Edit';
  editBtn.setAttribute('aria-label', 'Edit task');
  editBtn.addEventListener('click', () => openEditModal(task.id));

  const delBtn = document.createElement('button');
  delBtn.className = 'action-btn delete';
  delBtn.textContent = 'Delete';
  delBtn.setAttribute('aria-label', 'Delete task');
  delBtn.addEventListener('click', () => deleteTask(task.id));

  actions.append(editBtn, delBtn);
  li.append(checkbox, body, actions);
  return li;
}

/* ═══════════════════════════════════════════════
   5. TASK CRUD
═══════════════════════════════════════════════ */

function addTask() {
  const textInput = document.getElementById('task-input');
  const text = textInput.value.trim();

  if (!text) {
    textInput.focus();
    showToast('Please enter a task name.');
    return;
  }

  tasks.unshift({
    id:        generateId(),
    text:      text,
    note:      document.getElementById('task-note').value.trim(),
    priority:  document.getElementById('priority-select').value,
    dueDate:   document.getElementById('due-date').value,
    done:      false,
    createdAt: Date.now()
  });

  saveTasks();
  render();

  textInput.value = '';
  document.getElementById('task-note').value = '';
  document.getElementById('due-date').value = '';
  document.getElementById('priority-select').value = 'medium';
  textInput.focus();

  showToast('Task added.');
}

function toggleTask(id) {
  const task = tasks.find(t => t.id === id);
  if (!task) return;
  task.done = !task.done;
  saveTasks();
  render();
}

function deleteTask(id) {
  // Animate out before removing
  var el = document.querySelector('.task-item[data-id="' + id + '"]');
  if (el) {
    el.classList.add('removing');
    setTimeout(function() {
      tasks = tasks.filter(t => t.id !== id);
      saveTasks();
      render();
    }, 260);
  } else {
    tasks = tasks.filter(t => t.id !== id);
    saveTasks();
    render();
  }
  showToast('Task deleted.');
}

function saveEdit() {
  const text = document.getElementById('edit-text').value.trim();
  if (!text) { showToast('Task name cannot be empty.'); return; }

  const task = tasks.find(t => t.id === editingId);
  if (!task) return;

  task.text     = text;
  task.priority = document.getElementById('edit-priority').value;
  task.dueDate  = document.getElementById('edit-due').value;
  task.note     = document.getElementById('edit-note').value.trim();

  saveTasks();
  render();
  closeEditModal();
  showToast('Task updated.');
}

/* ═══════════════════════════════════════════════
   6. PROGRESS BAR
═══════════════════════════════════════════════ */

function updateProgress() {
  const total     = tasks.length;
  const completed = tasks.filter(t => t.done).length;
  const pct       = total === 0 ? 0 : Math.round((completed / total) * 100);

  document.getElementById('progress-fill').style.width = pct + '%';
  document.getElementById('progress-pct').textContent  = pct + '%';
  document.getElementById('progress-label').textContent =
    completed + ' of ' + total + ' task' + (total !== 1 ? 's' : '') + ' completed';

  document.querySelector('.progress-bar').setAttribute('aria-valuenow', pct);
}

/* ═══════════════════════════════════════════════
   7. FOOTER COUNT
═══════════════════════════════════════════════ */

function updateFooterCount() {
  const remaining = tasks.filter(t => !t.done).length;
  document.getElementById('footer-count').textContent =
    remaining + ' task' + (remaining !== 1 ? 's' : '') + ' remaining';
}

/* ═══════════════════════════════════════════════
   8. BULK ACTIONS
═══════════════════════════════════════════════ */

function markAllDone() {
  if (tasks.length === 0) return;
  tasks.forEach(t => { t.done = true; });
  saveTasks();
  render();
  showToast('All tasks marked as done.');
}

function clearCompleted() {
  const count = tasks.filter(t => t.done).length;
  if (count === 0) { showToast('No completed tasks to clear.'); return; }
  tasks = tasks.filter(t => !t.done);
  saveTasks();
  render();
  showToast(count + ' completed task' + (count !== 1 ? 's' : '') + ' cleared.');
}

/* ═══════════════════════════════════════════════
   9. EDIT MODAL
═══════════════════════════════════════════════ */

function openEditModal(id) {
  const task = tasks.find(t => t.id === id);
  if (!task) return;

  editingId = id;
  document.getElementById('edit-text').value     = task.text;
  document.getElementById('edit-priority').value = task.priority;
  document.getElementById('edit-due').value      = task.dueDate || '';
  document.getElementById('edit-note').value     = task.note || '';

  document.getElementById('edit-modal').classList.remove('hidden');
  document.getElementById('edit-text').focus();
}

function closeEditModal() {
  editingId = null;
  document.getElementById('edit-modal').classList.add('hidden');
}

/* ═══════════════════════════════════════════════
   10. TOAST
═══════════════════════════════════════════════ */

let toastTimer = null;

function showToast(message, duration) {
  duration = duration || 2500;
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.add('hidden'), duration);
}

/* ═══════════════════════════════════════════════
   11. DARK MODE
═══════════════════════════════════════════════ */

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  document.getElementById('theme-toggle').textContent = theme === 'dark' ? '☀️' : '🌙';
  localStorage.setItem(THEME_KEY, theme);
}

function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme');
  applyTheme(current === 'dark' ? 'light' : 'dark');
}

/* ═══════════════════════════════════════════════
   12. INIT
═══════════════════════════════════════════════ */

function init() {
  loadTasks();
  applyTheme(localStorage.getItem(THEME_KEY) || 'light');
  render();

  document.getElementById('add-btn').addEventListener('click', addTask);
  document.getElementById('task-input').addEventListener('keydown', function(e) {
    if (e.key === 'Enter') addTask();
  });

  document.getElementById('search-input').addEventListener('input', function(e) {
    searchQuery = e.target.value.trim();
    render();
  });

  document.querySelectorAll('.filter-btn').forEach(function(btn) {
    btn.addEventListener('click', function() {
      document.querySelector('.filter-btn.active').classList.remove('active');
      btn.classList.add('active');
      currentFilter = btn.dataset.filter;
      render();
    });
  });

  document.getElementById('sort-select').addEventListener('change', function(e) {
    currentSort = e.target.value;
    render();
  });

  document.getElementById('mark-all-btn').addEventListener('click', markAllDone);
  document.getElementById('clear-btn').addEventListener('click', clearCompleted);

  document.getElementById('modal-save').addEventListener('click', saveEdit);
  document.getElementById('modal-cancel').addEventListener('click', closeEditModal);

  document.getElementById('edit-modal').addEventListener('click', function(e) {
    if (e.target === document.getElementById('edit-modal')) closeEditModal();
  });

  document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape') closeEditModal();
  });

  document.getElementById('theme-toggle').addEventListener('click', toggleTheme);
}

document.addEventListener('DOMContentLoaded', init);
