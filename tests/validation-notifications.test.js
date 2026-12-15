const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const root = path.join(__dirname, "..");

function readInlineScript(relativePath) {
  const html = fs.readFileSync(path.join(root, relativePath), "utf8");
  const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)]
    .map((match) => match[1])
    .filter((script) => script.trim());
  return scripts[scripts.length - 1];
}

function createElement(tagName) {
  const element = {
    tagName,
    children: [],
    listeners: {},
    attributes: {},
    className: "",
    textContent: "",
    value: "",
    setAttribute(name, value) {
      this.attributes[name] = value;
    },
    addEventListener(type, handler) {
      this.listeners[type] = handler;
    },
    append(...children) {
      children.forEach((child) => this.appendChild(child));
    },
    appendChild(child) {
      child.parentNode = this;
      this.children.push(child);
      return child;
    },
    remove() {
      if (!this.parentNode) return;
      this.parentNode.children = this.parentNode.children.filter((child) => child !== this);
      this.parentNode = null;
    },
    get childElementCount() {
      return this.children.length;
    },
  };
  return element;
}

test("shared validation helpers reject malformed email and Student ID values", () => {
  const source = fs.readFileSync(path.join(root, "frontend", "js", "config.js"), "utf8");
  const context = vm.createContext({
    window: { location: { hostname: "localhost" } },
    document: {},
  });
  vm.runInContext(source, context);

  assert.equal(vm.runInContext('isValidEmail("teacher@example.com")', context), true);
  assert.equal(vm.runInContext('isValidEmail("teacher@invalid")', context), false);
  assert.equal(vm.runInContext('isValidStudentId("24-Arid-4836")', context), true);
  assert.equal(vm.runInContext('isValidStudentId("24-Arid-48")', context), true);
  assert.equal(vm.runInContext('isValidStudentId("24-Arid-ABC")', context), false);
});

test("shared alerts create an accessible popup and insert messages as text", () => {
  const source = fs.readFileSync(path.join(root, "frontend", "js", "config.js"), "utf8");
  const body = createElement("body");
  let nextTimer = 1;
  const timers = new Map();
  const document = {
    body,
    createElement,
    getElementById(id) {
      const find = (element) => {
        if (element.id === id) return element;
        for (const child of element.children) {
          const match = find(child);
          if (match) return match;
        }
        return null;
      };
      return find(body);
    },
  };
  const context = vm.createContext({
    window: {
      location: { hostname: "localhost" },
      setTimeout(callback, delay) {
        const timerId = nextTimer++;
        timers.set(timerId, { callback, delay });
        return timerId;
      },
      clearTimeout(timerId) {
        timers.delete(timerId);
      },
    },
    document,
    lucide: { createIcons() {} },
  });
  vm.runInContext(source, context);

  vm.runInContext('showAlert("unused", "<img src=x onerror=alert(1)>", "success", 900)', context);
  const container = document.getElementById("toastContainer");
  const toast = container.children[0];
  const message = toast.children[1];

  assert.equal(toast.className, "toast toast-success");
  assert.equal(toast.attributes.role, "status");
  assert.equal(message.textContent, "<img src=x onerror=alert(1)>");
  assert.equal(message.innerHTML, undefined);
  assert.equal([...timers.values()][0].delay, 900);

  toast.children[2].listeners.click();
  assert.equal(document.getElementById("toastContainer"), null);
});

test("auth forms validate inputs and defer Student ID login checks to the server", async () => {
  const cases = [
    ["frontend/student/login.html", "loginForm", {}, "Enter your Student ID and password."],
    ["frontend/student/signup.html", "signupForm", {}, "Complete all fields before creating your account."],
    ["frontend/teacher/login.html", "loginForm", {}, "Enter your email address and password."],
    ["frontend/teacher/signup.html", "signupForm", {}, "Complete all fields before creating your account."],
    ["frontend/student/signup.html", "signupForm", { name: "Ali", studentId: "bad-id", password: "secret1", confirmPassword: "secret1" }, "Enter a valid Student ID, such as 24-Arid-4836."],
    ["frontend/student/signup.html", "signupForm", { name: "Ali", studentId: "24-Arid-48", password: "secret1", confirmPassword: "secret2" }, "Passwords do not match", 0],
    ["frontend/student/login.html", "loginForm", { studentId: "legacy-student-id", password: "secret" }, "Invalid ID or password", 1],
    ["frontend/teacher/login.html", "loginForm", { email: "not-an-email", password: "secret" }, "Enter a valid email address."],
    ["frontend/teacher/signup.html", "signupForm", { name: "Ali", email: "not-an-email", password: "secret1", confirmPassword: "secret1" }, "Enter a valid email address."],
  ];

  for (const [file, formId, values, expectedMessage, expectedApiCalls = 0] of cases) {
    const elements = new Map();
    const document = {
      getElementById(id) {
        if (!elements.has(id)) {
          const element = createElement("element");
          element.id = id;
          elements.set(id, element);
        }
        return elements.get(id);
      },
    };
    const alerts = [];
    let apiCalls = 0;
    const context = vm.createContext({
      document,
      window: { location: { search: "", href: "" } },
      URLSearchParams,
      lucide: { createIcons() {} },
      isValidEmail: (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
      isValidStudentId: (value) => /^\d{2}-[A-Za-z]+-\d+$/.test(value),
      showValidationError(message, input) {
        alerts.push(message);
        if (input) input.focused = true;
      },
      showAlert(_id, message) { alerts.push(message); },
      apiCall() {
        apiCalls++;
        throw new Error("Invalid ID or password");
      },
      saveToken() {},
      saveUser() {},
      setTimeout() {},
    });
    for (const [id, value] of Object.entries(values)) {
      document.getElementById(id).value = value;
    }
    vm.runInContext(readInlineScript(file), context);
    await elements.get(formId).listeners.submit({ preventDefault() {} });

    assert.ok(alerts.includes(expectedMessage), `${file} should show the expected validation or authentication message`);
    assert.equal(apiCalls, expectedApiCalls, `${file} should make the expected number of API requests`);
  }
});
