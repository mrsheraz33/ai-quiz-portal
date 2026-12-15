// backend/controllers/quizController.js
const Quiz = require("../models/Quiz");
const Attempt = require("../models/Attempt");
const Student = require("../models/Student");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const { generateQuiz } = require("../services/geminiService");

// Generate a short unique code (e.g., a7x9k2)
const generateQuizCode = () => {
  return Math.random().toString(36).substring(2, 8);
};

// Teacher: Generate quiz using AI
const createQuiz = async (req, res) => {
  try {
    const { topic, difficulty, timeLimit, questionCount } = req.body;

    if (
      typeof topic !== "string" ||
      !topic.trim() ||
      !["Easy", "Medium", "Hard"].includes(difficulty) ||
      !Number.isInteger(timeLimit) ||
      timeLimit < 1 ||
      timeLimit > 120 ||
      !Number.isInteger(questionCount) ||
      questionCount < 3 ||
      questionCount > 20
    ) {
      return res.status(400).json({ message: "Invalid quiz details" });
    }

    const questions = await generateQuiz(topic.trim(), difficulty, questionCount);

    let quizCode;
    let exists = true;
    while (exists) {
      quizCode = generateQuizCode();
      exists = await Quiz.findOne({ quizCode });
    }

    const quiz = await Quiz.create({
      topic,
      difficulty,
      timeLimit,
      questions,
      teacherId: req.teacher.id,
      quizCode,
    });

    res.status(201).json({
      message: "Quiz created successfully",
      quiz: {
        id: quiz._id,
        topic: quiz.topic,
        difficulty: quiz.difficulty,
        timeLimit: quiz.timeLimit,
        totalQuestions: quiz.questions.length,
        quizCode: quiz.quizCode,
        link: `/student/quiz.html?code=${quiz.quizCode}`,
      },
    });
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
};

// Student: Get quiz by code (without correct answers)
// + Check if student already attempted
const getQuizByCode = async (req, res) => {
  try {
    const { code } = req.params;

    const quiz = await Quiz.findOne({ quizCode: code });
    if (!quiz) {
      return res.status(404).json({ message: "Quiz not found" });
    }

    // If the student is logged in, check whether they have already attempted the quiz
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith("Bearer ")) {
      try {
        const token = authHeader.split(" ")[1];
        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        const existingAttempt = await Attempt.findOne({
          studentId: decoded.id,
          quizId: quiz._id,
          status: { $in: ["completed", "auto-submitted"] },
        });

        if (existingAttempt) {
          return res.status(403).json({
            message: "You have already attempted this quiz",
            alreadyAttempted: true,
          });
        }
      } catch (e) {
        // Invalid token: ignore it and treat the user as a guest
      }
    }

    const safeQuestions = quiz.questions.map((q) => ({
      _id: q._id,
      question: q.question,
      options: q.options,
    }));

    res.status(200).json({
      quiz: {
        id: quiz._id,
        topic: quiz.topic,
        difficulty: quiz.difficulty,
        timeLimit: quiz.timeLimit,
        questions: safeQuestions,
      },
    });
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
};

// Student: Submit quiz
// + Check duplicate submit
const submitQuiz = async (req, res) => {
  try {
    const { quizId, answers, status } = req.body;

    if (
      !quizId ||
      !mongoose.Types.ObjectId.isValid(quizId) ||
      !Array.isArray(answers) ||
      !["completed", "auto-submitted"].includes(status || "completed")
    ) {
      return res.status(400).json({ message: "Missing data" });
    }

    const quiz = await Quiz.findById(quizId);
    if (!quiz) {
      return res.status(404).json({ message: "Quiz not found" });
    }

    // Duplicate submit check
    const existingAttempt = await Attempt.findOne({
      studentId: req.student.id,
      quizId,
      status: { $in: ["completed", "auto-submitted"] },
    });

    if (existingAttempt) {
      return res.status(400).json({
        message: "You have already submitted this quiz",
      });
    }

    const validQuestionIds = new Set(quiz.questions.map((question) => question._id.toString()));
    const validAnswers = answers.every(
      (answer) =>
        answer &&
        typeof answer.questionId === "string" &&
        validQuestionIds.has(answer.questionId) &&
        typeof answer.selected === "string" &&
        (answer.selected === "" ||
          quiz.questions.some(
            (question) =>
              question._id.toString() === answer.questionId &&
              question.options.includes(answer.selected)
          ))
    );

    if (!validAnswers) {
      return res.status(400).json({ message: "Invalid quiz answers" });
    }

    // Calculate score
    let score = 0;
    const detailed = quiz.questions.map((q) => {
      const submitted = answers.find(
        (a) => a.questionId === q._id.toString()
      );
      const selected = submitted ? submitted.selected : "";
      const isCorrect = selected === q.correct;
      if (isCorrect) score++;

      return {
        question: q.question,
        correct: q.correct,
        selected,
        isCorrect,
        explanation: q.explanation,
      };
    });

    const attempt = await Attempt.create({
      studentId: req.student.id,
      quizId,
      answers,
      score,
      total: quiz.questions.length,
      status: status || "completed",
      submittedAt: new Date(),
    });

    res.status(201).json({
      message: "Quiz submitted",
      attemptId: attempt._id,
      score,
      total: quiz.questions.length,
      details: detailed,
    });
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
};

// Student: Get own progress
const getMyProgress = async (req, res) => {
  try {
    const attempts = await Attempt.find({ studentId: req.student.id })
      .populate("quizId", "topic difficulty")
      .sort({ createdAt: -1 });

    const formatted = attempts.map((a) => ({
      attemptId: a._id,
      topic: a.quizId?.topic || "Deleted Quiz",
      difficulty: a.quizId?.difficulty || "-",
      score: a.score,
      total: a.total,
      status: a.status,
      date: a.createdAt,
    }));

    res.status(200).json({ attempts: formatted });
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
};

// Teacher: Get all attempts on own quizzes
const getAllRecords = async (req, res) => {
  try {
    const quizzes = await Quiz.find({ teacherId: req.teacher.id }).select(
      "_id topic"
    );
    const quizIds = quizzes.map((q) => q._id);

    const attempts = await Attempt.find({ quizId: { $in: quizIds } })
      .populate("studentId", "name studentId")
      .populate("quizId", "topic difficulty")
      .sort({ createdAt: -1 });

    const formatted = attempts.map((a) => ({
      studentName: a.studentId?.name || "Unknown",
      studentId: a.studentId?.studentId || "-",
      topic: a.quizId?.topic || "-",
      difficulty: a.quizId?.difficulty || "-",
      score: a.score,
      total: a.total,
      status: a.status,
      date: a.createdAt,
    }));

    res.status(200).json({ records: formatted });
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
};

// Teacher: Get quizzes created by the current teacher
const getMyQuizzes = async (req, res) => {
  try {
    const quizzes = await Quiz.find({ teacherId: req.teacher.id })
      .select("topic difficulty timeLimit questions quizCode createdAt updatedAt")
      .sort({ createdAt: -1 });

    res.status(200).json({ quizzes });
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
};

// Teacher: Update an existing quiz
const updateQuiz = async (req, res) => {
  try {
    const { quizId } = req.params;
    const { topic, difficulty, timeLimit, questions } = req.body || {};

    if (
      !mongoose.Types.ObjectId.isValid(quizId) ||
      typeof topic !== "string" ||
      !topic.trim() ||
      !["Easy", "Medium", "Hard"].includes(difficulty) ||
      !Number.isInteger(timeLimit) ||
      timeLimit < 1 ||
      timeLimit > 120 ||
      !Array.isArray(questions) ||
      questions.length < 3 ||
      questions.length > 20
    ) {
      return res.status(400).json({ message: "Invalid quiz details" });
    }

    const normalizedQuestions = [];
    for (const question of questions) {
      if (
        !question ||
        typeof question.question !== "string" ||
        !question.question.trim() ||
        !Array.isArray(question.options) ||
        question.options.length !== 4 ||
        question.options.some(
          (option) => typeof option !== "string" || !option.trim()
        ) ||
        typeof question.correct !== "string" ||
        !question.options.some(
          (option) => option.trim() === question.correct.trim()
        ) ||
        (question.explanation !== undefined &&
          typeof question.explanation !== "string")
      ) {
        return res.status(400).json({ message: "Invalid quiz question details" });
      }

      normalizedQuestions.push({
        question: question.question.trim(),
        options: question.options.map((option) => option.trim()),
        correct: question.correct.trim(),
        explanation: (question.explanation || "").trim(),
      });
    }

    const quiz = await Quiz.findOneAndUpdate(
      { _id: quizId, teacherId: req.teacher.id },
      {
        topic: topic.trim(),
        difficulty,
        timeLimit,
        questions: normalizedQuestions,
      },
      { new: true, runValidators: true }
    );

    if (!quiz) {
      return res.status(404).json({ message: "Quiz not found" });
    }

    res.status(200).json({ message: "Quiz updated successfully", quiz });
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
};

// Teacher: Regenerate questions for one of their quizzes
const regenerateQuizQuestions = async (req, res) => {
  try {
    const { quizId } = req.params;
    const { topic, difficulty, timeLimit, questionCount } = req.body || {};

    if (
      !mongoose.Types.ObjectId.isValid(quizId) ||
      typeof topic !== "string" ||
      !topic.trim() ||
      !["Easy", "Medium", "Hard"].includes(difficulty) ||
      !Number.isInteger(timeLimit) ||
      timeLimit < 1 ||
      timeLimit > 120 ||
      !Number.isInteger(questionCount) ||
      questionCount < 3 ||
      questionCount > 20
    ) {
      return res.status(400).json({ message: "Invalid quiz details" });
    }

    const quiz = await Quiz.findOne({
      _id: quizId,
      teacherId: req.teacher.id,
    });

    if (!quiz) {
      return res.status(404).json({ message: "Quiz not found" });
    }

    const questions = await generateQuiz(topic.trim(), difficulty, questionCount);
    quiz.topic = topic.trim();
    quiz.difficulty = difficulty;
    quiz.timeLimit = timeLimit;
    quiz.questions = questions;
    await quiz.save();

    res.status(200).json({
      message: "Quiz questions regenerated successfully",
      quiz,
    });
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
};

// Teacher: Delete one of their quizzes
const deleteQuiz = async (req, res) => {
  try {
    const { quizId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(quizId)) {
      return res.status(400).json({ message: "Invalid quiz ID" });
    }

    const quiz = await Quiz.findOneAndDelete({
      _id: quizId,
      teacherId: req.teacher.id,
    });

    if (!quiz) {
      return res.status(404).json({ message: "Quiz not found" });
    }

    res.status(200).json({ message: "Quiz deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
};

// Teacher: Dashboard stats
const getDashboardStats = async (req, res) => {
  try {
    const quizzes = await Quiz.find({ teacherId: req.teacher.id }).select("_id");
    const quizIds = quizzes.map((q) => q._id);

    const totalQuizzes = quizzes.length;

    const attempts = await Attempt.find({ quizId: { $in: quizIds } });
    const totalAttempts = attempts.length;

    let avgScore = 0;
    if (attempts.length > 0) {
      const totalPct = attempts.reduce((sum, a) => {
        return sum + (a.total > 0 ? (a.score / a.total) * 100 : 0);
      }, 0);
      avgScore = Math.round(totalPct / attempts.length);
    }

    res.status(200).json({ totalQuizzes, totalAttempts, avgScore });
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
};

module.exports = {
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
};