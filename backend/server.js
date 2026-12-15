// backend/server.js
const express = require("express");
const cors = require("cors");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });

const connectDB = require("./config/db");

const teacherRoutes = require("./routes/teacherRoutes");
const studentRoutes = require("./routes/studentRoutes");
const quizRoutes = require("./routes/quizRoutes");

const app = express();
app.use(cors())
app.use(express.json({ limit: "1mb" }));

app.use("/api/teacher", teacherRoutes);
app.use("/api/student", studentRoutes);
app.use("/api/quiz", quizRoutes);

// Root route (health check)
app.get("/", (req, res) => {
  res.json({ message: "AI Quiz Portal API is running" });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ message: "Route not found" });
});

const PORT = process.env.PORT || 5000;

async function startServer() {
  const requiredEnvironmentVariables = ["MONGODB_URI", "JWT_SECRET", "GEMINI_API_KEY"];
  const missingEnvironmentVariables = requiredEnvironmentVariables.filter(
    (name) => !process.env[name]
  );
  if (missingEnvironmentVariables.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missingEnvironmentVariables.join(", ")}`
    );
  }

  await connectDB();
  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer().catch((error) => {
  console.error("Server startup failed:", error.message);
  process.exit(1);
});