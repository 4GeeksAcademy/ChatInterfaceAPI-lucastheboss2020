# Groq Chat Interface POC

This project is a Next.js chat interface proof of concept that connects directly to the Groq Chat Completions API and surfaces usage/latency metrics in the UI.

## What is implemented

- Three-column layout based on [Component-spec.md](Component-spec.md):
	- Left: session history with search and grouped sections.
	- Center: conversation panel with message thread and prompt input bar.
	- Right: cumulative session usage metrics.
- Mobile/tablet behavior:
	- Mobile top bar with toggles for left and right drawers.
	- Sidebars collapse into slide-over drawers on smaller screens.
- Groq API integration using `fetch` in the browser:
	- `Authorization: Bearer <key>` header.
	- `Content-Type: application/json` header.
	- Full conversation history sent on every request.
- Async flow handling:
	- Loading state (`Thinking...`) while waiting for API response.
	- Readable error messages when requests fail.
- Metrics and observability:
	- Per-response metadata bar on assistant messages: model, latency, prompt tokens, completion tokens, total.
	- Cumulative prompt/completion/total token totals for active session.
	- Additional metric: average response time for the session.
	- Model usage summary list.
- Session persistence:
	- Sessions and active session ID stored in `localStorage`.
	- Data restored after page refresh.
	- Clear conversation action resets active session messages.

## Setup

1. Install dependencies:

```bash
npm install
```

2. Create your environment file:

```bash
cp .env.local.example .env.local
```

3. Add your Groq key to `.env.local`:

```env
NEXT_PUBLIC_GROQ_API_KEY=your_real_key
```

4. Run the app:

```bash
npm run dev
```

Open `http://localhost:3000`.

## Validation checklist

- Confirm the chat request hits `https://api.groq.com/openai/v1/chat/completions`.
- Confirm request headers include `Authorization` and `Content-Type: application/json`.
- Confirm the payload includes full previous conversation messages.
- Confirm loading state appears while waiting.
- Confirm errors are shown in the UI when key is invalid.
- Confirm response metadata and cumulative token metrics update every turn.
- Confirm sessions persist after refresh and can be cleared.

## Notes

- This assignment uses `NEXT_PUBLIC_GROQ_API_KEY` so requests are made directly from the browser.
- Because this is public runtime config, do not commit real keys.
