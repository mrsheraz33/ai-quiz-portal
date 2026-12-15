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
  return { html, script: scripts[scripts.length - 1] };
}

function makeElement(id) {
  return {
    id,
    style: {},
    className: "",
    textContent: "",
    innerHTML: "",
    value: "",
    listeners: {},
    dataset: {},
    attributes: {},
    classList: { add() {}, remove() {}, toggle() {} },
    addEventListener(type, handler) {
      this.listeners[type] = handler;
    },
    setAttribute(name, value) {
      this.attributes[name] = value;
    },
    querySelectorAll() {
      return [];
    },
    querySelector() {
      return null;
    },
    scrollIntoView(options) {
      this.scrollOptions = options;
    },
    focus() {},
    select() {},
  };
}

test("result page displays the final score and every question, including skipped ones", () => {
  const { script } = readInlineScript(path.join("frontend", "student", "result.html"));
  const elements = new Map();
  const result = {
    score: 2,
    total: 4,
    details: [
      { question: "First question", correct: "A", selected: "A", isCorrect: true },
      { question: "Second question", correct: "C", selected: "B", isCorrect: false },
      { question: "Third question", correct: "D", selected: "", isCorrect: false },
      { question: "Fourth question", correct: "B", selected: "B", isCorrect: true },
    ],
  };
  let resultRemoved = false;
  const document = {
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, makeElement(id));
      return elements.get(id);
    },
  };
  const context = {
    document,
    window: { history: { pushState() {} }, addEventListener() {}, location: { href: "" } },
    sessionStorage: {
      getItem: () => JSON.stringify(result),
      removeItem: () => { resultRemoved = true; },
    },
    getToken: () => "student-token",
    lucide: { createIcons() {} },
    showAlert() {},
    alert() {},
    console,
  };

  vm.runInNewContext(script, context);

  assert.equal(elements.get("scoreValue").textContent, 2);
  assert.equal(elements.get("totalValue").textContent, 4);
  assert.equal(elements.get("percentValue").textContent, "50%");
  assert.equal(elements.get("correctCount").textContent, 2);
  assert.equal(elements.get("incorrectCount").textContent, 1);
  assert.equal(elements.get("skippedCount").textContent, 1);
  for (const question of result.details) {
    assert.ok(elements.get("detailsContainer").innerHTML.includes(question.question));
  }
  const renderedDetails = elements.get("detailsContainer").innerHTML;
  assert.equal((renderedDetails.match(/class="result-card /g) || []).length, 4);
  const incorrectCardStart = renderedDetails.indexOf('class="result-card incorrect"');
  const skippedCardStart = renderedDetails.indexOf('class="result-card skipped"', incorrectCardStart);
  const incorrectCard = renderedDetails.slice(incorrectCardStart, skippedCardStart);
  assert.ok(incorrectCard.includes("Correct answer:"));
  assert.ok(incorrectCard.includes("<span>C</span>"));
  assert.equal(resultRemoved, false, "refreshing the result page should retain its result payload");
});

test("student quiz page provides direct navigation to each question without requiring answers", async () => {
  const { html, script } = readInlineScript(path.join("frontend", "student", "quiz.html"));
  const questions = [
    { _id: "q1", question: "First question", options: ["A", "B", "C", "D"] },
    { _id: "q2", question: "Second question", options: ["A", "B", "C", "D"] },
    { _id: "q3", question: "Third question", options: ["A", "B", "C", "D"] },
  ];
  const elements = new Map();
  const radioInputs = Array.from({ length: 12 }, (_, index) => {
    const input = makeElement(`radio-${index}`);
    input.addEventListener = () => {};
    return input;
  });
  let resultWrites = 0;
  const alerts = [];
  const document = {
    hidden: false,
    body: {},
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, makeElement(id));
      return elements.get(id);
    },
    querySelectorAll() {
      return [];
    },
    querySelector() {
      return null;
    },
    addEventListener() {},
  };
  elements.set("questionsContainer", {
    ...makeElement("questionsContainer"),
    querySelectorAll: () => radioInputs,
  });
  const context = {
    document,
    window: { location: { search: "?code=test-code", href: "" } },
    URLSearchParams,
    getToken: () => "student-token",
    getUser: () => ({ id: "student-1" }),
    apiCall: async (endpoint) => {
      if (endpoint === "/quiz/submit") throw new Error("Offline");
      return { quiz: { id: "quiz-1", topic: "Testing", timeLimit: 10, questions } };
    },
    sessionStorage: {
      removeItem() {},
      setItem() { resultWrites += 1; },
    },
    lucide: { createIcons() {} },
    showAlert(_id, message) { alerts.push(message); },
    setInterval: () => 1,
    clearInterval() {},
    setTimeout() {},
    alert(message) { alerts.push(message); },
    console,
  };

  vm.runInNewContext(script, context);
  await new Promise((resolve) => setImmediate(resolve));

  const nav = elements.get("questionNavigator");
  assert.ok(nav, "question navigator should be present");
  assert.equal((nav.innerHTML.match(/data-question-index=/g) || []).length, questions.length);
  assert.doesNotMatch(html, /type="radio"[^>]*required/);

  let targetId;
  document.getElementById = (id) => {
    if (id.startsWith("question-")) {
      targetId = id;
      return { scrollIntoView(options) { this.scrollOptions = options; } };
    }
    return elements.get(id) || makeElement(id);
  };

  const jumpButton = { dataset: { questionIndex: "2" } };
  await nav.listeners.click({ target: { closest: () => jumpButton } });
  assert.equal(targetId, "question-3");

  await elements.get("quizForm").listeners.submit({ preventDefault() {} });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(resultWrites, 0, "a failed submission must not create a fake zero-score result");
  assert.ok(alerts.some((message) => message.includes("Your answers are still on this page")));
  assert.equal(context.window.location.href, "", "a failed submission should stay on the quiz for retry");
});
