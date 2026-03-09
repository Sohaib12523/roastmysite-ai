require("dotenv").config();

const express = require("express");
const cors = require("cors");
const path = require("path");
const cheerio = require("cheerio");
const { GoogleGenerativeAI } = require("@google/generative-ai");
const { OpenAI } = require("openai");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// ── Serve the public folder as static files ──────────────────────────────────
app.use(express.static(path.join(__dirname, "public")));

// ── POST /api/analyze ────────────────────────────────────────────────────────
app.post("/api/analyze", async (req, res) => {
  try {
    const { url, mode = "roast" } = req.body || {};

    if (!url) {
      return res.status(400).json({ error: "Please provide a website URL." });
    }

    let parsedUrl;
    try {
      parsedUrl = new URL(url);
    } catch {
      return res.status(400).json({
        error: "Invalid URL format. Make sure to include https://",
      });
    }

    // ── Step 1: Fetch the website HTML ────────────────────────────────────
    let html;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);

      const siteRes = await fetch(parsedUrl.href, {
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; RoastMySiteAI/1.0)",
          Accept: "text/html",
        },
        redirect: "follow",
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!siteRes.ok) {
        return res.status(400).json({
          error: `Could not reach website (HTTP ${siteRes.status}). Ensure the URL is correct and public.`,
        });
      }
      html = await siteRes.text();
    } catch (fetchErr) {
      if (fetchErr.name === "AbortError" || fetchErr.name === "TimeoutError") {
        return res.status(504).json({ error: "The website took too long to respond. Try another URL." });
      }
      return res.status(400).json({
        error: `Failed to fetch website. It might be blocking bots. Details: ${fetchErr.message}`,
      });
    }

    // ── Step 2: Extract visible text with Cheerio ─────────────────────────
    const $ = cheerio.load(html);
    $("script, style, noscript, iframe, svg, link, meta").remove();

    const title = $("title").first().text().trim();
    const metaDesc = $('meta[name="description"]').attr("content") || "";
    const headings = $("h1, h2, h3")
      .map((_, el) => $(el).text().trim())
      .get()
      .join(" | ");
    const bodyText = $("body").text().replace(/\s+/g, " ").trim();
    const pageContent = bodyText.slice(0, 4000);

    const siteInfo = [
      `WEBSITE TITLE: ${title || "(none)"}`,
      `META DESCRIPTION: ${metaDesc || "(none)"}`,
      `KEY HEADINGS: ${headings || "(none)"}`,
      `PAGE CONTENT:\n${pageContent}`,
    ].join("\n");

    // ── Step 3: Try AI Models (Fallback Logic) ───────────────────────────
    let jsonResult = null;
    let geminiError = null;
    let groqError = null;
    let openaiError = null;

    // First try: Gemini (Primary for Quality)
    if (process.env.GEMINI_API_KEY) {
      try {
        console.log("Attempting to use Gemini...");
        const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
        const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

        const safetySettings = [
          { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_NONE" },
          { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "BLOCK_NONE" },
          { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_NONE" },
          { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_NONE" },
        ];

        const completion = await model.generateContent({
          contents: [
            { role: "user", parts: [{ text: systemPrompt(mode) }] },
            { role: "model", parts: [{ text: "Okay, I understand." }] },
            { role: "user", parts: [{ text: userPrompt(mode, siteInfo) }] },
          ],
          safetySettings,
        });

        const text = completion.response.text();
        jsonResult = safeJsonParse(text);
        console.log("Gemini API succeeded.");
      } catch (err) {
        console.warn("Gemini failed, falling back to Groq. Error:", err.message);
        geminiError = err;
      }
    }

    // Second try: Groq (Backup with high limits)
    if (!jsonResult && process.env.GROQ_API_KEY) {
      try {
        console.log("Attempting to use Groq...");
        const groq = new OpenAI({
          apiKey: process.env.GROQ_API_KEY,
          baseURL: "https://api.groq.com/openai/v1"
        });
        const completion = await groq.chat.completions.create({
          model: "llama-3.3-70b-versatile",
          messages: [
            { role: "system", content: systemPrompt(mode) },
            { role: "user", content: userPrompt(mode, siteInfo) },
          ],
          response_format: { type: "json_object" },
        });

        jsonResult = safeJsonParse(completion.choices[0].message.content);
        console.log("Groq API succeeded.");
      } catch (err) {
        console.warn("Groq failed, falling back to OpenAI. Error:", err.message);
        groqError = err;
      }
    }

    // Third try: OpenAI (Final fallback)
    if (!jsonResult && process.env.OPENAI_API_KEY) {
      try {
        console.log("Attempting to use OpenAI...");
        const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
        const completion = await openai.chat.completions.create({
          model: "gpt-4o-mini",
          messages: [
            { role: "system", content: systemPrompt(mode) },
            { role: "user", content: userPrompt(mode, siteInfo) },
          ],
          temperature: mode === "roast" ? 0.9 : 0.7,
          response_format: { type: "json_object" },
        });

        jsonResult = safeJsonParse(completion.choices[0].message.content);
        console.log("OpenAI API succeeded.");
      } catch (err) {
        console.error("OpenAI failed. Error:", err.message);
        openaiError = err;
      }
    }

    if (!jsonResult) {
      // User-friendly error message as requested
      return res.status(500).json({
        error: "Analysis failed. Please try again."
      });
    }

    // Ensure websiteScore exists (fallback if AI missed it)
    if (mode === "roast" && typeof jsonResult.websiteScore === "undefined") {
      const level = jsonResult.roastLevel || 3;
      jsonResult.websiteScore = Math.max(0, 100 - (level * 18) - Math.floor(Math.random() * 10));
    }

    return res.status(200).json(jsonResult);

  } catch (err) {
    console.error("Analysis error:", err);
    return res.status(500).json({ error: "Analysis failed: " + err.message });
  }
});

// ── Fallback ─────────────────────────────────────────────────────────────────
app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  console.log(`\n🔥 RoastMySite AI running at http://localhost:${PORT}\n`);
});

// ── Prompts ──────────────────────────────────────────────────────────────────
function systemPrompt(mode) {
  if (mode === "fix") {
    return [
      "You are an expert UX designer, copywriter, and conversion-rate optimizer.",
      "Analyze ONLY the provided landing page data.",
      "Provide specific, highly actionable improvements for website owners.",
      "Focus ONLY on the page structure, CTAs, headings, and value propositions.",
      "Create a perfect, optimized rewrite of the homepage hero section.",
      "Always respond with valid JSON.",
      "CRITICAL: If you use double quotes inside a string, you MUST escape them with a backslash.",
    ].join(" ");
  }

  return [
    "You are a brutally honest website critic. You roast websites mercilessly, but your critiques are always insightful, strictly actionable, and easy to understand.",
    "Think Gordon Ramsay reviewing a restaurant — but for landing pages.",
    "Analyze ONLY the single landing page data provided.",
    "Always respond with valid JSON.",
    "CRITICAL: If you use double quotes inside a string, you MUST escape them with a backslash.",
  ].join(" ");
}

/**
 * Robustly parses JSON from AI responses, handling markdown code fences,
 * common AI chatter, and minor malformations.
 */
function safeJsonParse(text) {
  try {
    // 1. Remove markdown code fences
    let cleaned = text.replace(/```json\n?/gi, "").replace(/```\n?/g, "").trim();

    // 2. Find the first '{' and last '}' to strip any surrounding chatter
    const firstBrace = cleaned.indexOf("{");
    const lastBrace = cleaned.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace !== -1) {
      cleaned = cleaned.substring(firstBrace, lastBrace + 1);
    }

    // 3. Attempt to fix common minor JSON errors (like trailing commas)
    // This is a basic regex-based fix for trailing commas in arrays/objects
    cleaned = cleaned.replace(/,\s*([\]}])/g, "$1");

    return JSON.parse(cleaned);
  } catch (err) {
    console.error("Failed to parse JSON. Raw text:", text);
    throw new Error(`Invalid JSON format from AI: ${err.message}`);
  }
}

function userPrompt(mode, siteInfo) {
  if (mode === "fix") {
    return `Analyze ONLY this specific single landing page and generate an optimized "99% Conversion Roadmap".
 
 ${siteInfo}
 
 IMPORTANT: Respond with ONLY a valid JSON object, no markdown. Use exactly these fields:
 {
   "heroHeadline": "benefit-driven headline",
   "subheadline": "clarifying subheadline",
   "primaryCTA": "compelling CTA button text",
   "valueProp": "powerful value proposition",
   "benefits": ["Benefit 1", "Benefit 2", "Benefit 3"],
   "ctaGuide": {
     "ctaType": "Direct vs Transitional explanation",
     "placementStrategy": "Specific advice on where to place CTAs for this page",
     "wordingTips": "How to word CTAs to maximize clicks for this specific audience"
   },
   "fixSections": [
     {
       "sectionName": "e.g. Hero, Features, Testimonials, FAQ, etc.",
       "whereToImprove": "what specifically is wrong or weak in this section",
       "howToImprove": "exact steps to reach 99% conversion quality",
       "contentIdeas": "specific ideas for new content/images/sections",
       "recommendedWords": "power words or phrases to include here"
     }
   ]
 }
 
 CRITICAL: Provide a fix card for EVERY significant section found on the page. Guide the user through the entire customer journey.`;
  }

  return `Roast ONLY this specific single landing page. Be savage, be funny, but make the actionable advice extremely easy for a beginner to understand and fix. If the website is actually good, acknowledge it with a 'backhanded compliment' or 'respectful roast' but still give high scores.
 
 ${siteInfo}
 
 IMPORTANT: Respond with ONLY a valid JSON object, no markdown. Use exactly these fields:
 {
   "roastLevel": <number 1-5>,
   "websiteScore": <number 0-100>,
   "brutalRoast": ["point 1", "point 2", "point 3", "point 4", "point 5", "point 6"],
   "conversionScores": {
     "design": <1-10>,
     "copywriting": <1-10>,
     "ux": <1-10>,
     "cta": <1-10>,
     "potential": <1-10>
   },
   "weakestAreaExplanation": "short explanation of weakest areas or appreciation if site is good",
   "problems": ["problem1", "problem2", "problem3"],
   "suggestions": ["fix1", "fix2", "fix3"]
 }
 
 Requirements:
 - If the site is good (score 80+), keep the roast tone but admit it's a solid start.
 - conversionScores must evaluate Design, Copy, UX, CTA, and Potential from 1 to 10.
 - Suggestions must be specific, simple, and easy to execute.`;
}
