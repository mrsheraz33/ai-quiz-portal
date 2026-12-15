// backend/routes/quizRoutes.js
const express = require("express");
const router = express.Router();

const {
  createQuiz,
  getQuizByCode,
  submitQuiz,
  getMyProgress,
  getAllRecords,
  getMyQuizzes,
  updateQuiz,
  regenerateQuizQuestions,
  deleteQuiz,
  getDashboardStats,
} = require("../controllers/quizController");

const {
  protectTeacher,
  protectStudent,
} = require("../middleware/authMiddleware");

// Teacher routes
router.post("/create", protectTeacher, createQuiz);
router.get("/records", protectTeacher, getAllRecords);
router.get("/mine", protectTeacher, getMyQuizzes);
router.post("/:quizId/regenerate", protectTeacher, regenerateQuizQuestions);
router.put("/:quizId", protectTeacher, updateQuiz);
router.delete("/:quizId", protectTeacher, deleteQuiz);
router.get("/stats", protectTeacher, getDashboardStats);
// Student routes
router.get("/code/:code", getQuizByCode); // Public route for quiz links
router.post("/submit", protectStudent, submitQuiz);
router.get("/my-progress", protectStudent, getMyProgress);

module.exports = router;