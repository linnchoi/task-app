const STORAGE_KEY = "tasks";
const CATEGORIES_KEY = "categories";
const SORT_KEY = "sort";
const SORT_OPTIONS = [
  "deadline-asc",
  "deadline-desc",
  "category-asc",
  "title-asc",
  "created-desc",
  "created-asc",
];
const DEFAULT_CATEGORIES = ["WeSA", "ELEKTRA", "Personal", "Finance"];
const MAX_CATEGORY_LENGTH = 40;
const MAX_MEMO_LENGTH = 500;

const editor = document.getElementById("editor");
const form = document.getElementById("add-form");
const input = document.getElementById("task-input");
const categoryInput = document.getElementById("task-category");
const deadlineInput = document.getElementById("task-deadline");
const memoInput = document.getElementById("task-memo");
const list = document.getElementById("task-list");
const emptyState = document.getElementById("empty-state");
const taskCount = document.getElementById("task-count");
const pageTitle = document.getElementById("page-title");
const showCompletedBtn = document.getElementById("show-completed-btn");
const showActiveBtn = document.getElementById("show-active-btn");
const todayDate = document.getElementById("today-date");
const manageCategoriesBtn = document.getElementById("manage-categories-btn");
const categoryModal = document.getElementById("category-modal");
const categoryManageList = document.getElementById("category-manage-list");
const addCategoryForm = document.getElementById("add-category-form");
const newCategoryInput = document.getElementById("new-category-input");
const closeCategoryModalBtn = document.getElementById("close-category-modal");
const categoryModalError = document.getElementById("category-modal-error");
const sortSelect = document.getElementById("sort-select");

const dateFormatter = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  year: "numeric",
});

let categories = loadCategories();
let tasks = loadTasks();
let view = "active";
let sortMode = loadSort();

function loadSort() {
  const saved = localStorage.getItem(SORT_KEY);
  return SORT_OPTIONS.includes(saved) ? saved : "deadline-asc";
}

function saveSort() {
  localStorage.setItem(SORT_KEY, sortMode);
}

function getDefaultCategory() {
  if (categories.includes("Personal")) return "Personal";
  return categories[0];
}

function loadCategories() {
  try {
    const raw = localStorage.getItem(CATEGORIES_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (Array.isArray(parsed) && parsed.length > 0) {
      const cleaned = parsed
        .map((c) => (typeof c === "string" ? c.trim() : ""))
        .filter((c) => c.length > 0 && c.length <= MAX_CATEGORY_LENGTH);
      const unique = [...new Set(cleaned)];
      if (unique.length > 0) return unique;
    }
  } catch {
    /* use defaults */
  }
  return [...DEFAULT_CATEGORIES];
}

function saveCategories() {
  localStorage.setItem(CATEGORIES_KEY, JSON.stringify(categories));
}

function normalizeCategoryName(name) {
  const trimmed = typeof name === "string" ? name.trim() : "";
  if (!trimmed || trimmed.length > MAX_CATEGORY_LENGTH) return null;
  return trimmed;
}

function showCategoryError(message) {
  categoryModalError.textContent = message;
}

function clearCategoryError() {
  categoryModalError.textContent = "";
}

function populateCategorySelect(select, selected) {
  const value =
    selected && categories.includes(selected) ? selected : getDefaultCategory();
  select.innerHTML = "";
  categories.forEach((cat) => {
    const opt = document.createElement("option");
    opt.value = cat;
    opt.textContent = cat;
    opt.selected = cat === value;
    select.appendChild(opt);
  });
}

function syncCategoryDropdowns() {
  populateCategorySelect(categoryInput, categoryInput.value);
}

function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function formatTodayDisplay() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}.${m}.${day}`;
}

todayDate.textContent = formatTodayDisplay();

function isValidDeadline(value) {
  if (!value) return false;
  const d = new Date(`${value}T00:00:00`);
  if (Number.isNaN(d.getTime())) return false;
  const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return iso === value;
}

function formatDeadline(value) {
  return dateFormatter.format(new Date(`${value}T00:00:00`));
}

function isOverdue(task) {
  return !task.done && task.deadline && task.deadline < todayISO();
}

function normalizeMemo(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function hasMemo(task) {
  return normalizeMemo(task.memo) !== null;
}

function loadTasks() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    const fallback = getDefaultCategory();
    return parsed.map((t, index) => ({
      ...t,
      category: categories.includes(t.category) ? t.category : fallback,
      deadline: isValidDeadline(t.deadline) ? t.deadline : null,
      createdAt:
        typeof t.createdAt === "number" && !Number.isNaN(t.createdAt)
          ? t.createdAt
          : index,
      memo: normalizeMemo(t.memo),
    }));
  } catch {
    return [];
  }
}

function compareDeadline(a, b, direction) {
  const aHas = !!a.deadline;
  const bHas = !!b.deadline;
  if (aHas && bHas) {
    const cmp = a.deadline.localeCompare(b.deadline);
    return direction === "asc" ? cmp : -cmp;
  }
  if (aHas) return -1;
  if (bHas) return 1;
  return 0;
}

function sortTasks(list) {
  return [...list].sort((a, b) => {
    switch (sortMode) {
      case "deadline-desc":
        return compareDeadline(a, b, "desc");
      case "category-asc": {
        const byCategory = a.category.localeCompare(b.category);
        return byCategory !== 0 ? byCategory : a.text.localeCompare(b.text);
      }
      case "title-asc":
        return a.text.localeCompare(b.text, undefined, { sensitivity: "base" });
      case "created-desc":
        return (b.createdAt ?? 0) - (a.createdAt ?? 0);
      case "created-asc":
        return (a.createdAt ?? 0) - (b.createdAt ?? 0);
      default:
        return compareDeadline(a, b, "asc");
    }
  });
}

function getVisibleTasks() {
  const filtered =
    view === "active"
      ? tasks.filter((t) => !t.done)
      : tasks.filter((t) => t.done);
  return sortTasks(filtered);
}

function saveTasks() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
}

function setView(next) {
  view = next;
  render();
}

function updateCount() {
  const active = tasks.filter((t) => !t.done).length;
  const done = tasks.filter((t) => t.done).length;

  if (view === "active") {
    pageTitle.textContent = "Tasks";
    if (active === 0) {
      taskCount.textContent =
        done > 0 ? "All tasks completed" : "0 tasks";
    } else {
      taskCount.textContent =
        active === 1 ? "1 task left" : `${active} tasks left`;
    }
  } else {
    pageTitle.textContent = "Completed";
    if (done === 0) {
      taskCount.textContent = "0 completed";
    } else {
      taskCount.textContent =
        done === 1 ? "1 completed task" : `${done} completed tasks`;
    }
  }

  showCompletedBtn.classList.toggle("hidden", view !== "active");
  showActiveBtn.classList.toggle("hidden", view !== "completed");
  editor.classList.toggle("hidden", view !== "active");
}

function updateEmptyState(visibleCount) {
  if (visibleCount > 0) {
    emptyState.classList.add("hidden");
    return;
  }

  emptyState.classList.remove("hidden");
  if (view === "active") {
    const hasCompleted = tasks.some((t) => t.done);
    emptyState.textContent = hasCompleted
      ? "No active tasks. You're all caught up."
      : "No tasks yet. Add one above.";
  } else {
    emptyState.textContent = "No completed tasks yet.";
  }
}

function createCategorySelect(task) {
  const select = document.createElement("select");
  select.className = "task-category";
  select.setAttribute("aria-label", `Category for "${task.text}"`);
  populateCategorySelect(select, task.category);
  select.addEventListener("change", () => setCategory(task.id, select.value));
  return select;
}

function createMemoTextarea(task, value) {
  const textarea = document.createElement("textarea");
  textarea.className = "task-memo-input";
  textarea.value = value;
  textarea.rows = 2;
  textarea.maxLength = MAX_MEMO_LENGTH;
  textarea.setAttribute("aria-label", `Memo for "${task.text}"`);
  textarea.addEventListener("blur", () => setMemo(task.id, textarea.value));
  return textarea;
}

function createMemoSection(task) {
  const memo = normalizeMemo(task.memo);

  if (memo) {
    const wrap = document.createElement("div");
    wrap.className = "task-memo";
    wrap.appendChild(createMemoTextarea(task, memo));
    return wrap;
  }

  const addBtn = document.createElement("button");
  addBtn.type = "button";
  addBtn.className = "add-memo-btn";
  addBtn.textContent = "Add memo";
  addBtn.setAttribute("aria-label", `Add memo to "${task.text}"`);
  addBtn.addEventListener("click", () => {
    const wrap = document.createElement("div");
    wrap.className = "task-memo";
    const textarea = createMemoTextarea(task, "");
    wrap.appendChild(textarea);
    addBtn.replaceWith(wrap);
    textarea.focus();
  });

  return addBtn;
}

function createDeadlineInput(task) {
  const deadlineEl = document.createElement("input");
  deadlineEl.type = "date";
  deadlineEl.className = "task-deadline";
  deadlineEl.setAttribute("aria-label", `Deadline for "${task.text}"`);
  deadlineEl.value = task.deadline || "";

  if (task.deadline) {
    deadlineEl.classList.add("has-date");
    deadlineEl.title = formatDeadline(task.deadline);
  }

  deadlineEl.addEventListener("change", () => {
    setDeadline(task.id, deadlineEl.value);
  });

  return deadlineEl;
}

function render() {
  list.innerHTML = "";
  const visible = getVisibleTasks();

  visible.forEach((task) => {
    const li = document.createElement("li");
    li.className =
      "task-item" +
      (task.done ? " done" : "") +
      (isOverdue(task) ? " overdue" : "") +
      (hasMemo(task) ? " has-memo" : "");
    li.dataset.id = task.id;

    const row = document.createElement("div");
    row.className = "task-row";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.className = "task-check";
    checkbox.checked = task.done;
    checkbox.setAttribute(
      "aria-label",
      task.done
        ? `Mark "${task.text}" incomplete`
        : `Mark "${task.text}" complete`
    );

    const content = document.createElement("div");
    content.className = "task-content";

    const label = document.createElement("span");
    label.className = "task-label";
    label.textContent = task.text;

    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "task-delete";
    deleteBtn.setAttribute("aria-label", `Delete "${task.text}"`);
    deleteBtn.textContent = "×";

    checkbox.addEventListener("change", () => toggleTask(task.id));
    label.addEventListener("click", () => toggleTask(task.id));
    deleteBtn.addEventListener("click", () => deleteTask(task.id));

    content.append(label, createCategorySelect(task), createDeadlineInput(task));
    row.append(checkbox, content, deleteBtn);
    li.append(row, createMemoSection(task));
    list.appendChild(li);
  });

  updateCount();
  updateEmptyState(visible.length);
}

function addTask(text, category, deadline, memo) {
  const trimmed = text.trim();
  if (!trimmed) return;

  tasks.unshift({
    id: crypto.randomUUID(),
    text: trimmed,
    done: false,
    category: categories.includes(category) ? category : getDefaultCategory(),
    deadline: isValidDeadline(deadline) ? deadline : null,
    memo: normalizeMemo(memo),
    createdAt: Date.now(),
  });

  saveTasks();
  render();
}

function setCategory(id, category) {
  const task = tasks.find((t) => t.id === id);
  if (!task || !categories.includes(category)) return;

  task.category = category;
  saveTasks();
  render();
}

function setDeadline(id, value) {
  const task = tasks.find((t) => t.id === id);
  if (!task) return;

  task.deadline = isValidDeadline(value) ? value : null;
  saveTasks();
  render();
}

function setMemo(id, value) {
  const task = tasks.find((t) => t.id === id);
  if (!task) return;

  const normalized = normalizeMemo(value);
  if (task.memo === normalized) return;

  task.memo = normalized;
  saveTasks();
  render();
}

function toggleTask(id) {
  const task = tasks.find((t) => t.id === id);
  if (!task) return;

  task.done = !task.done;
  saveTasks();
  render();
}

function deleteTask(id) {
  tasks = tasks.filter((t) => t.id !== id);
  saveTasks();
  render();
}

function renderCategoryManageList() {
  categoryManageList.innerHTML = "";

  categories.forEach((name) => {
    const li = document.createElement("li");
    li.className = "category-manage-item";

    const nameInput = document.createElement("input");
    nameInput.type = "text";
    nameInput.className = "category-manage-input";
    nameInput.value = name;
    nameInput.maxLength = MAX_CATEGORY_LENGTH;
    nameInput.setAttribute("aria-label", `Edit category ${name}`);

    const saveBtn = document.createElement("button");
    saveBtn.type = "button";
    saveBtn.className = "category-manage-save";
    saveBtn.textContent = "Save";
    saveBtn.setAttribute("aria-label", `Save category ${name}`);

    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "category-manage-delete";
    deleteBtn.textContent = "Delete";
    deleteBtn.setAttribute("aria-label", `Delete category ${name}`);
    deleteBtn.disabled = categories.length <= 1;

    const save = () => renameCategory(name, nameInput.value);
    saveBtn.addEventListener("click", save);
    nameInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        save();
      }
    });

    deleteBtn.addEventListener("click", () => deleteCategory(name));

    li.append(nameInput, saveBtn, deleteBtn);
    categoryManageList.appendChild(li);
  });
}

function renameCategory(oldName, newName) {
  clearCategoryError();
  const normalized = normalizeCategoryName(newName);

  if (!normalized) {
    showCategoryError("Enter a valid category name.");
    renderCategoryManageList();
    return;
  }

  if (normalized === oldName) return;

  if (categories.includes(normalized)) {
    showCategoryError("That category name already exists.");
    renderCategoryManageList();
    return;
  }

  const index = categories.indexOf(oldName);
  if (index === -1) return;

  categories[index] = normalized;
  tasks.forEach((t) => {
    if (t.category === oldName) t.category = normalized;
  });

  saveCategories();
  saveTasks();
  syncCategoryDropdowns();
  renderCategoryManageList();
  render();
}

function deleteCategory(name) {
  clearCategoryError();

  if (categories.length <= 1) {
    showCategoryError("You need at least one category.");
    return;
  }

  const fallback = categories.find((c) => c !== name);
  categories = categories.filter((c) => c !== name);

  tasks.forEach((t) => {
    if (t.category === name) t.category = fallback;
  });

  saveCategories();
  saveTasks();
  syncCategoryDropdowns();
  renderCategoryManageList();
  render();
}

function addCategory(name) {
  clearCategoryError();
  const normalized = normalizeCategoryName(name);

  if (!normalized) {
    showCategoryError("Enter a valid category name.");
    return false;
  }

  if (categories.includes(normalized)) {
    showCategoryError("That category already exists.");
    return false;
  }

  categories.push(normalized);
  saveCategories();
  syncCategoryDropdowns();
  renderCategoryManageList();
  return true;
}

function openCategoryModal() {
  clearCategoryError();
  renderCategoryManageList();
  categoryModal.classList.remove("hidden");
  document.body.classList.add("modal-open");
  newCategoryInput.focus();
}

function closeCategoryModal() {
  categoryModal.classList.add("hidden");
  document.body.classList.remove("modal-open");
  clearCategoryError();
}

form.addEventListener("submit", (e) => {
  e.preventDefault();
  addTask(input.value, categoryInput.value, deadlineInput.value, memoInput.value);
  input.value = "";
  deadlineInput.value = "";
  memoInput.value = "";
  input.focus();
});

manageCategoriesBtn.addEventListener("click", openCategoryModal);
closeCategoryModalBtn.addEventListener("click", closeCategoryModal);
categoryModal.querySelectorAll("[data-close-modal]").forEach((el) => {
  el.addEventListener("click", closeCategoryModal);
});

addCategoryForm.addEventListener("submit", (e) => {
  e.preventDefault();
  if (addCategory(newCategoryInput.value)) {
    newCategoryInput.value = "";
    newCategoryInput.focus();
  }
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !categoryModal.classList.contains("hidden")) {
    closeCategoryModal();
  }
});

sortSelect.value = sortMode;
sortSelect.addEventListener("change", () => {
  sortMode = sortSelect.value;
  saveSort();
  render();
});

showCompletedBtn.addEventListener("click", () => setView("completed"));
showActiveBtn.addEventListener("click", () => setView("active"));

syncCategoryDropdowns();
render();
