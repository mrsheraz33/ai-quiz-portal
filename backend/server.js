// backend/server.js
const express = require("express");
const cors = require("cors");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../.env") });

const connectDB = require("./config/db");

const teacherRoutes = require("./routes/teacherRoutes");
const studentRoutes = require("./routes/studentRoutes");
const quizRoutes = require("./routes/quizRoutes");

const app = express();

// Allowed origins ki list
const allowedOrigins = [
  'http://localhost:3000', // Agar React/Vite default port 3000 ya 5173 hai toh woh bhi add kar sakte hain
  'http://localhost:5173',
  'https://aiquizportal33.vercel.app'
];

app.use(cors({
  origin: function (origin, callback) {
    // Postman ya server-to-server requests ke liye (jahan origin undefined hota hai) allow karein
    if (!origin) return callback(null, true);
    if (allowedOrigins.indexOf(origin) === -1) {
      const msg = 'The CORS policy for this site does not allow access from the specified Origin.';
      return callback(new Error(msg), false);
    }
    return callback(null, true);
  },
  credentials: true // Agar cookies ya authorization headers bhej rahe hain
}));
app.use(express.json());

// Database
connectDB();

// API routes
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

// Start server
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});