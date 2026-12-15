const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const root = path.join(__dirname, "..");

function makeElement(id) {
  return {
    id,
    style: {},
    listeners: {},
    textContent: "",
    innerHTML: "",
    value: "",
    addEventListener(type, handler) {
      this.listeners[type] = handler;
    },
  };
}

test("teacher records search filters by student name, ID, and quiz topic", async () => {
  const file = path.join(root, "frontend", "teacher", "records.html");
  const html = fs.readFileSync(file, "utf8");
  const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)]
    .map((match) => match[1])
    .filter((script) => script.trim());
  const elements = new Map();
  const records = [
    {
      studentName: "Alice Ahmed",
      studentId: "24-Arid-4836",
      topic: "Algebra Basics",
      difficulty: "Easy",
      score: 4,
      total: 5,
      status: "completed",
      date: "2026-01-10T00:00:00.000Z",
    },
    {
      studentName: "Bilal Khan",
      studentId: "25-Arid-123",
      topic: "World History",
      difficulty: "Medium",
      score: 3,
      total: 5,
      status: "completed",
      date: "2026-01-11T00:00:00.000Z",
    },
  ];
  const document = {
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, makeElement(id));
      return elements.get(id);
    },
  };
  const context = vm.createContext({
    document,
    window: { location: { href: "" } },
    getToken: () => "teacher-token",
    getUser: () => ({ name: "Teacher One", email: "teacher@example.com" }),
    apiCall: async () => ({ records }),
    lucide: { createIcons() {} },
    showAlert() {},
    logout() {},
    console,
  });

  vm.runInContext(scripts[scripts.length - 1], context);
  await vm.runInContext("loadRecords()", context);

  const search = elements.get("recordsSearch");
  const tbody = elements.get("recordsBody");
  const table = elements.get("recordsTable");

  assert.equal((tbody.innerHTML.match(/class="student-name"/g) || []).length, 2);

  search.value = "ALICE";
  search.listeners.input();
  assert.ok(tbody.innerHTML.includes("Alice Ahmed"));
  assert.ok(!tbody.innerHTML.includes("Bilal Khan"));

  search.value = "25-arid-123";
  search.listeners.input();
  assert.ok(tbody.innerHTML.includes("Bilal Khan"));
  assert.ok(!tbody.innerHTML.includes("Alice Ahmed"));

  search.value = "history";
  search.listeners.input();
  assert.ok(tbody.innerHTML.includes("World History"));
  assert.ok(!tbody.innerHTML.includes("Algebra Basics"));

  search.value = "no matching topic";
  search.listeners.input();
  assert.equal(table.style.display, "none");
  assert.equal(elements.get("emptyStateTitle").textContent, "No matching records");
  assert.match(elements.get("recordsSearchStatus").textContent, /No records match/);
});
