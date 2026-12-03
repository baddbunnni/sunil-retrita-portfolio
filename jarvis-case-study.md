<!--
Jarvis case study for sunilretrita.co.uk/projects
Structured like the existing project pages: card text, then the detail page.
-->

# Card (Projects page)

**Category label:** AI · WEARABLES · PROTOTYPE

**Title:** Jarvis: an AI Assistant for Ray-Ban Meta Glasses

**Summary:** A voice assistant for Ray-Ban Meta glasses, built on Meta's official toolkit, Gemini and read-only Google data. I took it to a working prototype, benchmarked it against off-the-shelf apps, then made a deliberate call to stop.

**Tags:** SwiftUI · Meta Wearables SDK · Gemini Live · Next.js

---

# Detail page

**Label:** AI · Wearables · Prototype
**Title:** Jarvis: an AI Assistant for Ray-Ban Meta Glasses
**Subtitle:** A personal voice assistant for Ray-Ban Meta (Gen 1) glasses that could talk naturally, check my calendar and flag important emails. It was taken from idea to an installed prototype in two days, then stopped once a benchmark showed it wasn't worth the ongoing cost.
**Status badge:** Prototype · Development stopped

## Overview

I wanted a "Jarvis" for my Ray-Ban Meta glasses: something I could just talk to, which knew my day and could tell me when an important email arrived. I wanted it without the awkward "Hey Meta" and without being limited to what Meta AI offers.

The project had firm ground rules from the start:

- use only Meta's official Wearables Device Access Toolkit (no firmware hacking or reverse engineering),
- give the AI read-only access to Gmail and Calendar,
- never put API keys or Google tokens on the phone,
- put clear limits on spending.

I built it in three stages, tested each on the real glasses, and reviewed the architecture against two open-source projects. I then decided to stop, because the free Gemini app could already deliver most of the value with none of the ongoing cost.

## The challenge

Smart glasses look like an obvious home for an AI assistant, but this hardware has hard limits:

- **No display.** Everything must be spoken and kept short.
- **Phone-call audio.** The glasses' mic and speakers reach the iPhone over Bluetooth hands-free (HFP): 16 kHz mono, phone-call quality.
- **A preview SDK.** Meta's toolkit is in developer preview and gives no direct access to the glasses' audio.
- **iOS rules.** Background listening is restricted, and free developer builds expire every 7 days.
- **Private data.** Email and calendar access has to be secure and least-privilege.

## What I built

### Stage 1: iPhone app and glasses connection (verified on real glasses)
- A SwiftUI app (Swift 6, strict concurrency) using the Meta Wearables SDK 1.1.0 for registration through the Meta AI app, device sessions and glasses touchpad triggers.
- A voice loop: tap → "Yes?" → speech recognition through the glasses mic → reply spoken through the glasses speakers.
- A platform-independent core package (state machines, voice pipeline, error handling) covered by unit tests.
- Real-hardware debugging. For example, one iOS audio mode gave silent mic buffers on the glasses, and another silenced speech output. I had to diagnose each from audio-route logs.

### Stage 2: AI backend and Google integration (verified with my own account)
- A Next.js / TypeScript backend that keeps the Gemini API key server-side. The pipeline is: intent router → typed tools → Gemini → a short spoken reply.
- Eight read-only tools (today's calendar, next event, search Gmail, important emails and more). The model can only call these predefined functions, never arbitrary web requests.
- **Deterministic email filtering.** Rules pick candidate "important" emails before any AI sees them, so the whole inbox never goes to the model.
- **Security.** Read-only Google OAuth scopes, refresh tokens encrypted at rest (AES-256-GCM), short-lived encrypted conversation context, rate limiting, and no tokens or email bodies in logs.
- **Cost control.** A model abstraction with fast and smart tiers, timeouts and bounded retries, per-request cost tracking and a daily spending cap.
- A private dashboard showing calendar, important emails, connection status and AI costs.

### Stage 3: rebuilding the voice around Gemini Live (installed, not field-tested)
The Stage 1 loop worked but felt robotic, so I rebuilt the voice on Gemini Live, Google's real-time speech-to-speech API:
- **Ephemeral tokens.** The backend mints single-use tokens with the persona, tools and voice locked, so the phone never holds the API key.
- **Full-duplex audio.** A WebSocket client in Swift streams the glasses mic as 16 kHz PCM in 100 ms chunks and plays Gemini's 24 kHz voice back, with barge-in (you can interrupt it).
- **Tools through the backend.** Gemini's tool calls go via the backend, so Google data access stays server-side.
- **Cost guards.** A daily minutes cap, a hard per-session limit enforced by token expiry, an automatic hang-up on silence, and a usage report after every conversation.
- Session resumption, a live transcript and a "Classic" fallback mode.
- 56 backend tests and 96 Swift tests, with the audio, socket and backend replaced by test doubles.

## Diagnosing the original voice loop

The first version kept missing words and felt slow. Working out why mattered more than any feature:

1. **Audio mode switching.** Each turn ("Yes?", listening, answering) switched iOS audio modes. Every switch renegotiated the Bluetooth link, and anything said during the gap was lost.
2. **The wrong recognition tool.** Apple's speech recogniser is built for dictation. It finalises after short silences and can drop audio between utterances.
3. **Nothing streamed.** The full answer was generated, then converted to speech, before anything played.
4. **The voice itself.** iOS text-to-speech over a phone-call link sounds robotic.

Gemini Live addresses causes 2–4 by design. Cause 1 becomes a single audio-mode choice per conversation.

## Benchmarking and the decision to stop

Before investing further, I compared the project with two open-source glasses assistants (one iOS, one Android) and with an off-the-shelf option. The Gemini app's own Live mode already works through the glasses as an ordinary Bluetooth headset.

That benchmark changed the picture. The remaining work was substantial:
- tuning audio on the glasses' Bluetooth link,
- hosting the backend so it didn't depend on my laptop,
- a paid Apple developer account to avoid 7-day reinstalls and to enable push alerts,
- working within iOS background restrictions.

Running costs would be about 2–3 US cents per conversation minute. The off-the-shelf route already gave most of the experience for free. I decided to stop, wrote up a recommended architecture in case I return to it, then shut everything down cleanly: deleted the API keys, revoked Google access and removed the cloud project.

## What I learned

- **Prototype the riskiest part first, on real hardware.** The hardest problem was audio over the glasses' Bluetooth link, not the AI. Testing that round trip first would have saved a full stage of work.
- **Benchmark against what already exists before building.** Asking "what does this do that the free app doesn't?" earlier would have focused the project on its truly unique features, such as proactive important-email alerts.
- **Set kill criteria up front.** Clear latency, reliability and cost targets made the decision to stop straightforward.
- **Security can't be bolted on later.** Server-side keys, ephemeral tokens, least-privilege scopes and typed tools shaped the whole architecture.
- **Treat the AI as one component.** Most of the engineering went into audio, platform limits, security and cost control.

## Key details
- Built on Meta's official Wearables SDK, with no firmware modification or reverse engineering
- Voice loop verified on real Ray-Ban Meta glasses through an iPhone
- Read-only Gmail and Calendar access with encrypted tokens and typed, predefined AI tools
- Real-time Gemini Live conversation with interruption, using single-use tokens so the API key never leaves the server
- Cost controls: daily spending cap, conversation minute limits, automatic hang-up
- Over 150 automated tests across the backend and the Swift core
- Benchmarked against open-source and off-the-shelf alternatives; stopped on evidence and shut down securely

## Technology & methods
SwiftUI · Swift 6 concurrency · AVFoundation · Meta Wearables Device Access Toolkit · Bluetooth audio (HFP) · Gemini API · Gemini Live (WebSockets) · Next.js · TypeScript · Google OAuth 2.0 · Gmail & Calendar APIs · AES-256-GCM encryption · Vitest · Swift Testing · Architecture review

<!-- Optional attribution line, in the same style as the Proof of Delivery page:
"Designed, tested and evaluated by Sunil Retrita, with AI-assisted development (Claude Code)." -->
