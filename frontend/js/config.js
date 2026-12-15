// frontend/js/config.js
const isLocalHost = ["localhost", "127.0.0.1"].includes(window.location.hostname);
const API_BASE =
  window.API_BASE ||
  (isLocalHost
    ? "http://localhost:5000/api"
    : "https://ai-quiz-portal-y0ym.onrender.com/api");

// Token helpers
function saveToken(role, token) {
  localStorage.setItem(`${role}_token`, token);
}

function getToken(role) {
  return localStorage.getItem(`${role}_token`);
}

function saveUser(role, user) {
  localStorage.setItem(`${role}_user`, JSON.stringify(user));
}

function getUser(role) {
  const u = localStorage.getItem(`${role}_user`);
  return u ? JSON.parse(u) : null;
}

function logout(role) {
  if (role === "teacher") {
    try {
      const user = getUser(role);
      if (user && user.id) {
        sessionStorage.removeItem(`teacher_quiz_history_${user.id}`);
      }
    } catch (error) {
      console.error("Unable to clear teacher quiz history cache:", error.message);
    }
  }
  localStorage.removeItem(`${role}_token`);
  localStorage.removeItem(`${role}_user`);
  window.location.href = "login.html";
}

// API call helper
async function apiCall(endpoint, method = "GET", body = null, role = null) {
  const headers = { "Content-Type": "application/json" };

  if (role) {
    const token = getToken(role);
    if (token) headers["Authorization"] = `Bearer ${token}`;
  }

  const options = { method, headers };
  if (body) options.body = JSON.stringify(body);

  const res = await fetch(`${API_BASE}${endpoint}`, options);
  const responseText = await res.text();
  let data = {};
  if (responseText) {
    try {
      data = JSON.parse(responseText);
    } catch {
      throw new Error(`The server returned an invalid response (${res.status})`);
    }
  }

  if (!res.ok) {
    throw new Error(data.message || "Something went wrong");
  }
  return data;
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isValidStudentId(studentId) {
  return /^\d{2}-[A-Za-z]+-\d+$/.test(studentId);
}

function showValidationError(message, input) {
  showAlert("validation", message, "error");
  if (input) input.focus();
}

function showAlert(id, message, type = "error", duration = 4500) {
  const alertTypes = ["success", "warning", "info"];
  const alertType = alertTypes.includes(type) ? type : "error";
  let container = document.getElementById("toastContainer");

  if (!container) {
    container = document.createElement("div");
    container.id = "toastContainer";
    container.className = "toast-container";
    container.setAttribute("aria-live", "polite");
    container.setAttribute("aria-relevant", "additions");
    document.body.appendChild(container);
  }

  const toast = document.createElement("div");
  toast.className = `toast toast-${alertType}`;
  toast.setAttribute("role", alertType === "error" ? "alert" : "status");
  toast.setAttribute("aria-live", alertType === "error" ? "assertive" : "polite");

  const icon = document.createElement("span");
  icon.className = "toast-icon";
  icon.setAttribute("aria-hidden", "true");
  const iconName = {
    success: "circle-check",
    warning: "triangle-alert",
    info: "info",
    error: "circle-alert",
  }[alertType];
  icon.innerHTML = `<i data-lucide="${iconName}"></i>`;

  const text = document.createElement("span");
  text.className = "toast-message";
  text.textContent = String(message);

  const closeButton = document.createElement("button");
  closeButton.type = "button";
  closeButton.className = "toast-close";
  closeButton.setAttribute("aria-label", "Dismiss message");
  closeButton.textContent = "×";

  let timeoutId;
  const dismiss = () => {
    window.clearTimeout(timeoutId);
    toast.remove();
    if (container.childElementCount === 0) container.remove();
  };
  closeButton.addEventListener("click", dismiss);
  toast.append(icon, text, closeButton);
  container.appendChild(toast);

  if (typeof lucide !== "undefined") lucide.createIcons();
  timeoutId = window.setTimeout(dismiss, duration);
  return toast;
}