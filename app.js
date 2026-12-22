(() => {
  // =========================================
  // Storage Keys & State
  // =========================================
  const STORAGE_KEYS = {
    TASKS: "taskflow_tasks_v1",
    THEME: "taskflow_theme_v1",
  };

  let tasks = loadTasks();
  let currentFilter = "all"; // 'all' | 'active' | 'completed'
  let currentCategory = "all";
  let searchQuery = "";
  let editingTaskId = null;
  let lastDeleted = null; // { task, index }
  let toastTimeout = null;
  let draggedTaskId = null;

  // =========================================
  // DOM Elements
  // =========================================
  const htmlEl = document.documentElement;
  const themeToggle = document.getElementById("themeToggle");
  const currentDateEl = document.getElementById("currentDate");

  const progressText = document.getElementById("progressText");
  const progressPercent = document.getElementById("progressPercent");
  const progressFill = document.getElementById("progressFill");

  const taskForm = document.getElementById("taskForm");
  const taskInput = document.getElementById("taskInput");
  const prioritySelect = document.getElementById("prioritySelect");
  const categorySelect = document.getElementById("categorySelect");
  const dueDateInput = document.getElementById("dueDateInput");

  const searchInput = document.getElementById("searchInput");
  const clearSearchBtn = document.getElementById("clearSearchBtn");
  const tabButtons = document.querySelectorAll(".tab-btn");
  const categoryFilter = document.getElementById("categoryFilter");

  const countAll = document.getElementById("countAll");
  const countActive = document.getElementById("countActive");
  const countCompleted = document.getElementById("countCompleted");

  const taskList = document.getElementById("taskList");
  const emptyState = document.getElementById("emptyState");
  const emptyTitle = document.getElementById("emptyTitle");
  const emptySubtitle = document.getElementById("emptySubtitle");

  const appFooter = document.getElementById("appFooter");
  const clearCompletedBtn = document.getElementById("clearCompletedBtn");

  // Edit Modal Elements
  const editModal = document.getElementById("editModal");
  const editForm = document.getElementById("editForm");
  const editTaskTitle = document.getElementById("editTaskTitle");
  const editPriority = document.getElementById("editPriority");
  const editCategory = document.getElementById("editCategory");
  const editDueDate = document.getElementById("editDueDate");
  const closeModalBtn = document.getElementById("closeModalBtn");
  const cancelEditBtn = document.getElementById("cancelEditBtn");

  // Toast Elements
  const toast = document.getElementById("toast");
  const toastMessage = document.getElementById("toastMessage");
  const undoBtn = document.getElementById("undoBtn");

  // =========================================
  // Initialization
  // =========================================
  function init() {
    initTheme();
    renderCurrentDate();
    bindEvents();
    render();
  }

  function renderCurrentDate() {
    const now = new Date();
    currentDateEl.textContent = now.toLocaleDateString("en-US", {
      weekday: "long",
      month: "short",
      day: "numeric",
    });
  }

  // =========================================
  // LocalStorage Helpers
  // =========================================
  function loadTasks() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.TASKS);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  function saveTasks() {
    localStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify(tasks));
  }

  function initTheme() {
    const savedTheme = localStorage.getItem(STORAGE_KEYS.THEME);
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const theme = savedTheme || (prefersDark ? "dark" : "light");
    htmlEl.setAttribute("data-theme", theme);
  }

  function toggleTheme() {
    const current = htmlEl.getAttribute("data-theme");
    const next = current === "dark" ? "light" : "dark";
    htmlEl.setAttribute("data-theme", next);
    localStorage.setItem(STORAGE_KEYS.THEME, next);
  }

  // =========================================
  // Event Listeners
  // =========================================
  function bindEvents() {
    themeToggle.addEventListener("click", toggleTheme);

    // Add Task
    taskForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const title = taskInput.value.trim();
      if (!title) return;

      const newTask = {
        id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
        title,
        priority: prioritySelect.value,
        category: categorySelect.value,
        dueDate: dueDateInput.value,
        completed: false,
        createdAt: Date.now(),
      };

      tasks.unshift(newTask);
      saveTasks();

      taskInput.value = "";
      dueDateInput.value = "";
      taskInput.focus();
      render();
    });

    // Search
    searchInput.addEventListener("input", (e) => {
      searchQuery = e.target.value.trim().toLowerCase();
      clearSearchBtn.classList.toggle("hidden", !searchQuery);
      render();
    });

    clearSearchBtn.addEventListener("click", () => {
      searchQuery = "";
      searchInput.value = "";
      clearSearchBtn.classList.add("hidden");
      render();
    });

    // Status Tabs
    tabButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        tabButtons.forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        currentFilter = btn.dataset.filter;
        render();
      });
    });

    // Category Filter
    categoryFilter.addEventListener("change", (e) => {
      currentCategory = e.target.value;
      render();
    });

    // Clear Completed
    clearCompletedBtn.addEventListener("click", () => {
      const completedCount = tasks.filter((t) => t.completed).length;
      if (!completedCount) return;
      tasks = tasks.filter((t) => !t.completed);
      saveTasks();
      render();
    });

    // Edit Modal
    editForm.addEventListener("submit", (e) => {
      e.preventDefault();
      if (!editingTaskId) return;
      const title = editTaskTitle.value.trim();
      if (!title) return;

      tasks = tasks.map((t) =>
        t.id === editingTaskId
          ? {
              ...t,
              title,
              priority: editPriority.value,
              category: editCategory.value,
              dueDate: editDueDate.value,
            }
          : t
      );

      saveTasks();
      closeEditModal();
      render();
    });

    closeModalBtn.addEventListener("click", closeEditModal);
    cancelEditBtn.addEventListener("click", closeEditModal);
    editModal.addEventListener("click", (e) => {
      if (e.target === editModal) closeEditModal();
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !editModal.classList.contains("hidden")) {
        closeEditModal();
      }
    });

    // Toast Undo
    undoBtn.addEventListener("click", () => {
      if (!lastDeleted) return;
      tasks.splice(lastDeleted.index, 0, lastDeleted.task);
      lastDeleted = null;
      saveTasks();
      hideToast();
      render();
    });
  }

  // =========================================
  // Task Operations
  // =========================================
  function toggleTask(id) {
    tasks = tasks.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t));
    saveTasks();
    render();
  }

  function deleteTask(id) {
    const index = tasks.findIndex((t) => t.id === id);
    if (index === -1) return;

    const [removed] = tasks.splice(index, 1);
    lastDeleted = { task: removed, index };
    saveTasks();
    render();
    showToast(`Deleted "${truncate(removed.title, 24)}"`);
  }

  function openEditModal(id) {
    const task = tasks.find((t) => t.id === id);
    if (!task) return;

    editingTaskId = id;
    editTaskTitle.value = task.title;
    editPriority.value = task.priority;
    editCategory.value = task.category;
    editDueDate.value = task.dueDate || "";

    editModal.classList.remove("hidden");
    editTaskTitle.focus();
  }

  function closeEditModal() {
    editingTaskId = null;
    editModal.classList.add("hidden");
  }

  // =========================================
  // Toast Helpers
  // =========================================
  function showToast(msg) {
    toastMessage.textContent = msg;
    toast.classList.remove("hidden");
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(hideToast, 4500);
  }

  function hideToast() {
    toast.classList.add("hidden");
    clearTimeout(toastTimeout);
  }

  // =========================================
  // Rendering
  // =========================================
  function getFilteredTasks() {
    return tasks.filter((task) => {
      if (currentFilter === "active" && task.completed) return false;
      if (currentFilter === "completed" && !task.completed) return false;
      if (currentCategory !== "all" && task.category !== currentCategory) return false;
      if (searchQuery && !task.title.toLowerCase().includes(searchQuery)) return false;
      return true;
    });
  }

  function updateStats() {
    const total = tasks.length;
    const completed = tasks.filter((t) => t.completed).length;
    const active = total - completed;
    const percent = total === 0 ? 0 : Math.round((completed / total) * 100);

    countAll.textContent = total;
    countActive.textContent = active;
    countCompleted.textContent = completed;

    progressText.textContent = `${completed} of ${total} ${total === 1 ? "task" : "tasks"} completed`;
    progressPercent.textContent = `${percent}%`;
    progressFill.style.width = `${percent}%`;

    clearCompletedBtn.classList.toggle("hidden", completed === 0);
    appFooter.classList.toggle("hidden", total === 0);
  }

  function render() {
    updateStats();
    const filtered = getFilteredTasks();
    taskList.innerHTML = "";

    if (filtered.length === 0) {
      emptyState.classList.remove("hidden");
      if (tasks.length === 0) {
        emptyTitle.textContent = "You're all caught up!";
        emptySubtitle.textContent = "Add a new task above to get started on your day.";
      } else {
        emptyTitle.textContent = "No matching tasks";
        emptySubtitle.textContent = "Try adjusting your search or filter settings.";
      }
      return;
    }

    emptyState.classList.add("hidden");

    const todayStr = getTodayDateString();

    filtered.forEach((task) => {
      const li = document.createElement("li");
      li.className = `task-item${task.completed ? " completed" : ""}`;
      li.draggable = true;
      li.dataset.id = task.id;

      // Drag handle
      const dragHandle = document.createElement("span");
      dragHandle.className = "drag-handle";
      dragHandle.title = "Drag to reorder";
      dragHandle.innerHTML = `
        <svg viewBox="0 0 24 24" fill="currentColor">
          <circle cx="9" cy="6" r="1.5"/><circle cx="15" cy="6" r="1.5"/>
          <circle cx="9" cy="12" r="1.5"/><circle cx="15" cy="12" r="1.5"/>
          <circle cx="9" cy="18" r="1.5"/><circle cx="15" cy="18" r="1.5"/>
        </svg>`;

      // Checkbox
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.className = "task-checkbox";
      checkbox.checked = task.completed;
      checkbox.setAttribute("aria-label", `Mark "${task.title}" as ${task.completed ? "incomplete" : "complete"}`);
      checkbox.addEventListener("change", () => toggleTask(task.id));

      // Content
      const content = document.createElement("div");
      content.className = "task-content";

      const titleEl = document.createElement("div");
      titleEl.className = "task-title";
      titleEl.textContent = task.title;

      const metaEl = document.createElement("div");
      metaEl.className = "task-meta";

      // Priority pill
      const priorityPill = document.createElement("span");
      priorityPill.className = `pill priority-${task.priority}`;
      priorityPill.textContent = capitalize(task.priority);
      metaEl.appendChild(priorityPill);

      // Category pill
      const categoryPill = document.createElement("span");
      categoryPill.className = "pill category-pill";
      categoryPill.textContent = task.category;
      metaEl.appendChild(categoryPill);

      // Due date pill
      if (task.dueDate) {
        const isOverdue = !task.completed && task.dueDate < todayStr;
        const datePill = document.createElement("span");
        datePill.className = `pill date-pill${isOverdue ? " overdue" : ""}`;
        datePill.textContent = isOverdue
          ? `Overdue · ${formatShortDate(task.dueDate)}`
          : formatShortDate(task.dueDate);
        metaEl.appendChild(datePill);
      }

      content.append(titleEl, metaEl);

      // Actions
      const actions = document.createElement("div");
      actions.className = "task-actions";

      const editBtn = document.createElement("button");
      editBtn.className = "action-btn edit-btn";
      editBtn.title = "Edit task";
      editBtn.setAttribute("aria-label", "Edit task");
      editBtn.innerHTML = `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
          <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
        </svg>`;
      editBtn.addEventListener("click", () => openEditModal(task.id));

      const deleteBtn = document.createElement("button");
      deleteBtn.className = "action-btn delete-btn";
      deleteBtn.title = "Delete task";
      deleteBtn.setAttribute("aria-label", "Delete task");
      deleteBtn.innerHTML = `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <polyline points="3 6 5 6 21 6"/>
          <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
          <path d="M10 11v6"/><path d="M14 11v6"/>
          <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>
        </svg>`;
      deleteBtn.addEventListener("click", () => deleteTask(task.id));

      actions.append(editBtn, deleteBtn);
      li.append(dragHandle, checkbox, content, actions);

      // Drag & Drop Events
      li.addEventListener("dragstart", () => {
        draggedTaskId = task.id;
        setTimeout(() => li.classList.add("dragging"), 0);
      });

      li.addEventListener("dragend", () => {
        draggedTaskId = null;
        li.classList.remove("dragging");
      });

      li.addEventListener("dragover", (e) => {
        e.preventDefault();
      });

      li.addEventListener("drop", (e) => {
        e.preventDefault();
        if (!draggedTaskId || draggedTaskId === task.id) return;

        const fromIndex = tasks.findIndex((t) => t.id === draggedTaskId);
        const toIndex = tasks.findIndex((t) => t.id === task.id);
        if (fromIndex === -1 || toIndex === -1) return;

        const [moved] = tasks.splice(fromIndex, 1);
        tasks.splice(toIndex, 0, moved);
        saveTasks();
        render();
      });

      taskList.appendChild(li);
    });
  }

  // =========================================
  // Utility Functions
  // =========================================
  function getTodayDateString() {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function formatShortDate(dateStr) {
    const [y, m, d] = dateStr.split("-").map(Number);
    const date = new Date(y, m - 1, d);
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  }

  function capitalize(str) {
    return str.charAt(0).toUpperCase() + str.slice(1);
  }

  function truncate(str, max) {
    return str.length > max ? str.slice(0, max) + "..." : str;
  }

  // Start App
  init();
})();