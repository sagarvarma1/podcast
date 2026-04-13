# Zipline Podcast Briefing Web App

Simple web app that generates a high-signal 1-2 page Zipline podcast briefing for any podcast (Lex Fridman, a16z, YC, etc.) using OpenAI + web search.

## What it does

- Takes only two inputs from a web form:
  - Podcast name
  - Additional notes (optional)
- Runs live web research through OpenAI built-in web search.
- Returns a concise markdown briefing with this fixed structure:
  1. Episode Objective
  2. Podcast Snapshot
  3. Core Message Map
  4. Likely Questions + Answer Spine
  5. Risk & Red Lines
  6. Soundbite Bank
  7. Open and Close
  8. Fact Check Box

## Setup

1. Install dependencies:

```bash
npm install
```

2. Create env file:

```bash
cp .env.example .env
```

3. Set your API key in `.env`:

```bash
OPENAI_API_KEY=...
OPENAI_MODEL=gpt-4.1
PORT=3000
```

## Run

```bash
npm start
```

Then open:

- http://localhost:3000

## Notes

- No database or storage is used.
- Output is generated fresh for each request.
- Briefings are always generated for Zipline and are speaker-agnostic.
- Output panel renders Markdown and LaTeX (`$$...$$`, `\\(...\\)`, `\\[...\\]`).
- Result actions are Copy, Download PDF, and Regenerate.
