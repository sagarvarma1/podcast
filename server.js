const path = require("path");
const express = require("express");
const dotenv = require("dotenv");
const OpenAI = require("openai");

dotenv.config();

const app = express();
const port = Number(process.env.PORT || 3000);
const model = process.env.OPENAI_MODEL || "gpt-4.1";

if (!process.env.OPENAI_API_KEY) {
  console.warn("Warning: OPENAI_API_KEY is not set. The /api/brief endpoint will fail until it is configured.");
}

const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

function cleanInput(value, fallback = "") {
  if (typeof value !== "string") {
    return fallback;
  }
  return value.trim();
}

function buildUserPrompt(payload) {
  const podcastName = cleanInput(payload.podcastName);
  const additionalNotes = cleanInput(payload.additionalNotes, "None provided");

  return `Create a Zipline podcast briefing.

Inputs:
- Podcast: ${podcastName}
- Company: Zipline
- Additional notes from user: ${additionalNotes}

Research requirements:
- Use web search to verify podcast details, host style, and recent themes.
- Use web search to gather up-to-date Zipline context and relevant industry context.
- Prefer recent sources from the last 12 months unless older context is essential.
- Do not invent facts. If a fact cannot be verified, leave it out.

Output requirements:
- Return ONLY markdown.
- Keep total length suitable for 1-2 pages.
- Keep high signal and concise.
- Assume the speaker is a senior Zipline executive who already knows the company deeply.
- Do NOT include beginner-level company explainers or generic PR language.
- Use compact bullets and tactical language; each bullet should be one short line when possible.
- Prioritize strategic implications, likely pushback, and message discipline over broad background.
- Target about 500-750 words total.
- Use these exact section headers in this order:
  1. Episode Objective
  2. Podcast Snapshot
  3. Core Message Map
  4. Likely Questions + Answers
  5. Risk & Red Lines
  6. Soundbite Bank
  7. Open and Close
  8. Fact Check Box
- In Core Message Map include exactly 3 pillars.
- In Likely Questions + Answers include 6-8 questions, with at least 2 tough questions.
- In Fact Check Box include a short source list with markdown links.
- Every non-obvious factual claim should be traceable to a source in Fact Check Box.
- The briefing must be speaker-agnostic: do not mention any specific spokesperson by name.
- In Likely Questions + Answers, emphasize hard or skeptical framing where appropriate.
- Do not use the word "spine" in any heading.
- Skip obvious points unless they directly affect interview performance.`;
}

function buildSystemPrompt() {
  return `You are a chief-of-staff communications strategist preparing Zipline executives for major podcasts.
Write for an experienced operator, not a beginner.
Be direct, concrete, and high-density.
Avoid fluff, generic biography, obvious company background, and broad industry 101 explanations.
Optimize for interview performance, message discipline, and risk control.
Prefer specific claims, likely challenge lines, and actionable talking points.`;
}

function getBriefingText(response) {
  if (response && typeof response.output_text === "string" && response.output_text.trim()) {
    return response.output_text.trim();
  }

  const aggregated = [];
  const outputs = Array.isArray(response?.output) ? response.output : [];
  for (const item of outputs) {
    const content = Array.isArray(item?.content) ? item.content : [];
    for (const entry of content) {
      if (entry?.type === "output_text" && typeof entry?.text === "string") {
        aggregated.push(entry.text);
      }
    }
  }

  return aggregated.join("\n").trim();
}

async function createBriefingWithWebSearch(inputText) {
  const request = {
    model,
    input: [
      { role: "system", content: [{ type: "input_text", text: buildSystemPrompt() }] },
      { role: "user", content: [{ type: "input_text", text: inputText }] }
    ],
    tools: [{ type: "web_search_preview" }],
    tool_choice: "auto"
  };

  try {
    return await client.responses.create(request);
  } catch (error) {
    const message = String(error?.message || "");
    if (!message.toLowerCase().includes("web_search_preview")) {
      throw error;
    }

    return client.responses.create({
      ...request,
      tools: [{ type: "web_search" }]
    });
  }
}

app.post("/api/brief", async (req, res) => {
  try {
    const podcastName = cleanInput(req.body?.podcastName);

    if (!podcastName) {
      return res.status(400).json({ error: "podcastName is required." });
    }

    if (!process.env.OPENAI_API_KEY) {
      return res.status(500).json({ error: "OPENAI_API_KEY is missing on the server." });
    }

    const prompt = buildUserPrompt(req.body);
    const response = await createBriefingWithWebSearch(prompt);
    const briefing = getBriefingText(response);

    if (!briefing) {
      return res.status(502).json({ error: "Model returned an empty response." });
    }

    return res.json({
      briefing,
      model,
      createdAt: new Date().toISOString()
    });
  } catch (error) {
    const statusCode = Number(error?.status) || 500;
    return res.status(statusCode).json({
      error: "Failed to generate briefing.",
      details: error?.message || "Unknown error"
    });
  }
});

app.get("/health", (_req, res) => {
  res.json({ ok: true, timestamp: new Date().toISOString() });
});

app.listen(port, () => {
  console.log(`Podcast briefing app running on http://localhost:${port}`);
});
