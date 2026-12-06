// backend/services/geminiService.js
const { GoogleGenAI } = require("@google/genai");

async function generateQuiz(topic, difficulty, count) {
  try {
    if (!process.env.GEMINI_API_KEY) {
      throw new Error("GEMINI_API_KEY is required");
    }

    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const quizSchema = {
      type: "array",
      items: {
        type: "object",
        properties: {
          question: { type: "string" },
          options: {
            type: "array",
            items: { type: "string" },
            minItems: 4,
            maxItems: 4,
          },
          correct: { type: "string" },
          explanation: { type: "string" },
        },
        required: ["question", "options", "correct", "explanation"],
        additionalProperties: false,
      },
    };

    const interaction = await ai.interactions.create({
      model: "gemini-3.5-flash",
      input: `Generate ${count} multiple choice questions on "${topic}" with "${difficulty}" difficulty level. Each question must have exactly 4 options. Only one option is correct. Set "correct" to the exact text of the correct option. Provide a short explanation for the correct answer.`,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: quizSchema,
      },
    });

    const text = interaction.output_text;
    if (!text) {
      throw new Error("AI returned an empty response");
    }
    const questions = JSON.parse(text);

    if (
      !Array.isArray(questions) ||
      questions.length !== count ||
      questions.some(
        (question) =>
          typeof question.question !== "string" ||
          !question.question.trim() ||
          !Array.isArray(question.options) ||
          question.options.length !== 4 ||
          question.options.some((option) => typeof option !== "string" || !option.trim()) ||
          !question.options.includes(question.correct) ||
          typeof question.explanation !== "string"
      )
    ) {
      throw new Error("Invalid quiz format from AI");
    }

    return questions;
  } catch (error) {
    console.error("Gemini Error:", error.message);
    throw new Error("Failed to generate quiz from AI");
  }
}

module.exports = { generateQuiz };
