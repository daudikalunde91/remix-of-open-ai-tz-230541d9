# Project conventions
- Screen capture must never fall back to camera capture; unsupported browsers get a truthful limitation message to preserve source consent.
- Keep legal documents in public leaf routes using a shared document layout so visitors can read them without signing in.
- Describe only verified data handling in legal documents; mark unconfirmed contact and legal details as pending rather than inventing them.
- Treat account-scoped cloud memory rows as authoritative and acknowledge changes only after successful writes; this preserves memories across logout without false save feedback.
- Gemini text chat uses the private Google connector and never reads or injects account profiles or saved memories; the owner's free-tier privacy choice overrides chat personalization. Voice context remains unchanged.
- Keep optional web research in a server-only module using the Gateway SDK, then ground the existing chat model with its notes and verified source parts; this preserves normal chat behavior and avoids sending account memories to search.- Assistant quizzes are a fenced `quiz` JSON block parsed by src/lib/quiz.ts and rendered by QuizCard; keeps quizzes interactive without a new endpoint.

- Voice narration and dictation use authenticated audio routes with the Gateway SDK; keep audio ephemeral and replay generated narration locally to avoid duplicate charges.
- Live voice uses the shared persistent relay in the Worker entry and Vite adapter; preserve readiness, heartbeats, authenticated account context, delegation revisions and final-event draining.
- The Live Vite adapter pre-transforms only its server dependency modules so preview SSR loading works on plugin hosts without native TypeScript transformation.
- Web image references use authenticated Parallel image search in a server-only module and persistent data-image-references message parts, never model-invented URLs; this keeps sources verifiable without mixing reference photos with generated images.
