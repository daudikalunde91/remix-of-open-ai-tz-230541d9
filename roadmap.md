# Stage 2: Live web search (current priority)
- [x] Connect Gemini free-tier text chat without injecting saved memories or account profile; verify connector credentials and privacy tests.
- [x] Verify a real signed-in Gemini chat reply in Rafiki; all 34 tests pass, including privacy checks.
- [ ] Publish the Gemini provider change: waiting on the owner's Publish → Update action.
- [x] Add real web image references with source links and desktop/mobile verification; real photos loaded and persisted after reload.
- [ ] Live web research alongside reference photos: still uses Lovable AI credits; Gemini text replies can continue when research fails.
- [x] Add an optional web-search control without changing normal chat or image generation.
- [x] Retrieve live information through authenticated AI requests and show verified source links.
- [x] Verify a signed-in search end-to-end and preserve source links in conversation history.

# Remaining planned stages
- [ ] Stage 1: PWA installation, profile settings, account deletion and final legal review.
- [ ] Stage 3: Live voice implemented; audible two-way verification blocked by insufficient AI credits.
- [ ] Stage 4: Conversation search, pinned chats and shared links.
- [ ] Stage 5: Language teacher, business advisor and study assistant modes.

# Account recognition and persistent memory
- [x] Use the signed-in account name in AI conversations.
- [x] Save and update memories durably with account isolation and accurate save feedback.
- [x] Add memory editing and verify persistence across logout/sign-in.

# Legal pages
- [x] Add public Privacy Policy and Terms of Service pages reflecting current data handling.
- [x] Link policies from sign-in and chat navigation and verify public access, navigation and small-screen layout.
- [x] Apply required package security update.
- [x] Owner supplied verified contact email and phone; added to legal pages and Rafiki's identity rules.
- [ ] Owner/legal must still confirm provider retention practices, account-deletion process, governing law and age requirements before store submission.

# Auto web search and quizzes
- [x] Search the web automatically for live-information questions; 🌐 still forces search.
- [x] Interactive multiple-choice quizzes with optional countdown timer and scoring.

# Mobile screen sharing
- [x] Remove automatic camera substitution and explain unsupported browser screen capture accurately.
- [ ] Live phone-screen sharing: blocked on a native Android/iOS app with OS screen-capture integration; unavailable through current mobile-browser capture APIs.

# Voice integration
- [x] Replace browser narration with four selectable AI voices; signed-in narration returned real audio and played in chat.
- [x] Replace browser speech recognition with device microphone recording and AI transcription; recorded Kiswahili read back into the chat input.
- [x] Add authenticated real-time two-way voice calls with interruption, mute and End call; preserve final-event draining.
- [x] Verify account rejection, Stop during authentication, preview upgrade and mobile controls; all tests pass.
- [ ] Verify audible Live exchanges, delegation, interruptions and hosted calls: blocked by insufficient AI credits (payment rejection before session creation); not yet published.
