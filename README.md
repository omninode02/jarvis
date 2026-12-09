# jarvis

# AI Desktop Assistant (JARVIS-Inspired) — MVP Build Prompt

Build a **Windows Desktop AI Assistant** inspired by the futuristic experience of JARVIS, but with its own original identity, branding, interface, and personality. The assistant should feel like a premium AI operating system companion rather than a simple chatbot.

The project should be built with clean, scalable architecture so that future features can be added easily.

---

# Creator Information

The application should proudly display the following credits:

**Created by:** **ROSHAN**

**Founder & CEO:** **INDUS FORGE**

Display this subtly in the Settings/About section and optionally as a small footer on the startup screen.

---

# Platform

* Windows Desktop Application

* Electron

* React

* TypeScript

* TailwindCSS

* Framer Motion

* React Three Fiber (Three.js)

* Node.js

---

# Design Theme

Create a premium futuristic interface featuring:

* Dark futuristic theme

* Glassmorphism

* Neon Cyan & Electric Blue accents

* Smooth animations

* High FPS motion

* Soft glowing effects

* Modern sci-fi operating system aesthetics

* Minimal UI

* Rounded panels

* Premium lighting effects

The application should feel alive and intelligent.

---

# Main Layout

## Left Sidebar

Display:

* Local Time (Real-Time)

* Current Date

* User Location

* Weather

* Internet Status

* Microphone Status

* AI Status (Online/Offline)

Everything should update automatically.

---

## Center Panel

The center should contain a large animated AI Orb.

The orb is the identity of the assistant.

### Idle

* Slow floating

* Gentle breathing animation

* Soft blue glow

### Listening

* Reacts to microphone volume

* Expands while listening

* Dynamic glow

### Thinking

* Faster rotation

* Particle effects

* Cyan energy pulse

### Speaking

* Audio-reactive animation

* Dynamic glow intensity

* Smooth pulse synced with speech

All animations must transition smoothly.

---

## Right Sidebar

Live AI Statistics

Display:

* AI Model

* Response Time

* Voice Latency

* Tokens Used

* Search Status

* Confidence Level

* Memory Status

* Internet Latency

Update after every interaction.

---

# Top Navigation

Top Right Corner

Add a small **Settings (⚙️) icon**.

Clicking it opens a futuristic settings panel.

Settings should include:

### General

* Change Assistant Name

* Change User Name

* Startup Greeting

* Startup Sound On/Off

* Dark Mode (default)

* Light Mode (optional)

### Voice

Provide **4 selectable ElevenLabs voices**.

Each voice should include:

* Preview button

* Select button

The chosen voice should be remembered.

### Appearance

* Orb Color

* Accent Color

* Animation Speed

* UI Glow Intensity

### About

Display:

Created by

**ROSHAN**

Founder & CEO

**INDUS FORGE**

Version Number

---

# Startup Experience

When the application starts:

1. Fade in from black

2. Play futuristic boot animation

3. Orb powers on

4. Startup sound plays

5. Display "System Online"

6. ElevenLabs voice says:

> "Hello. I'm Jarvis. Systems online. How can I assist you today?"

The startup should feel cinematic and premium.

---

# Voice System

Use ElevenLabs.

Requirements:

* Streaming voice

* Low latency

* Natural speech

* Interruptible speech

* Voice interruption when user speaks

* Smooth playback

* No robotic delay

---

# AI Conversation

Primary Model:

* Grok API

Search:

* Search API

The assistant should automatically decide when internet search is required.

Never expose internal reasoning.

---

# Response Style

This is extremely important.

Every response should be:

* Short

* Precise

* Intelligent

* Professional

Default length:

* 1–3 sentences

* Maximum 60 words unless the user specifically asks for more detail

Always answer first.

Then provide only the most important highlights.

Example:

User:

Explain quantum computing.

Assistant:

Quantum computing uses qubits instead of bits to perform certain calculations much faster.

Highlights:

• Uses superposition

• Uses entanglement

• Faster for specific complex problems

Never use unnecessary conversational filler.

---

# Desktop Automation (MVP)

The assistant should be capable of performing simple desktop and browser actions from natural language commands.

Examples:

User:

"Open YouTube."

Assistant:

Launch the default browser and open YouTube.

---

User:

"Search YouTube for AI news."

Open:

https://www.youtube.com/results?search_query=AI+news

---

User:

"Open Google."

Launch Google.

---

User:

"Open ChatGPT."

Launch ChatGPT in the default browser.

---

User:

"Open GitHub."

Launch GitHub.

---

User:

"Open Spotify."

Open Spotify website or installed application if available.

---

User:

"Open Gmail."

Launch Gmail.

---

User:

"Search Google for latest AI tools."

Automatically perform the search.

---

Supported browser actions:

* Open websites

* Search Google

* Search YouTube

* Open multiple tabs

* Navigate to requested URLs

The assistant should intelligently recognize commands without requiring exact wording.

Examples:

* Open YouTube

* Go to YouTube

* Launch YouTube

* Search YouTube for React tutorials

* Open Netflix

* Open Amazon

* Open Discord

* Open Instagram

* Open LinkedIn

* Open X (Twitter)

Future automation should be easy to extend.

---

# Memory

Remember locally:

* User Name

* Assistant Name

* Selected Voice

* Previous Conversations

* Frequently Used Websites

* Basic User Preferences

Persist all settings locally.

---

# Chat Interface

Conversation appears below the orb.

Support:

* Voice input

* Text input

Messages animate smoothly.

---

# Keyboard Shortcuts

Space → Push to Talk

Esc → Stop Speaking

Ctrl + K → Focus Input

Ctrl + L → Clear Chat

M → Mute

---

# APIs

Conversation

* Grok API

Voice

* ElevenLabs

Search

* Search API

Weather

* OpenWeather API

Location

* Electron Geolocation

---

# Environment Variables

```env

GROK_API_KEY=

SEARCH_API_KEY=

ELEVENLABS_API_KEY=

OPENWEATHER_API_KEY=

```

---

# Folder Structure

```text

src/

│

├── components/

│   ├── Orb/

│   ├── Sidebar/

│   ├── Stats/

│   ├── Chat/

│   ├── Settings/

│   ├── Voice/

│   └── Header/

│

├── services/

│   ├── grok.ts

│   ├── elevenlabs.ts

│   ├── search.ts

│   ├── browser.ts

│   ├── automation.ts

│   └── weather.ts

│

├── hooks/

├── utils/

├── animations/

├── assets/

├── electron/

└── storage/

```

---

# Performance Goals

* Startup under 3 seconds

* Voice latency under 1 second

* Smooth 60 FPS animations

* Low CPU usage

* Responsive interface

* Real-time updates

* Stable Electron performance

---

# Future Ready Architecture

Even though this is an MVP, structure the code so future features such as screen understanding, file management, desktop automation, application control, AI agents, reminders, calendars, plugins, and smart workflows can be added without major refactoring.

---

# Final Goal

Create a beautiful, premium desktop AI assistant inspired by the futuristic experience of JARVIS while maintaining its own unique identity. The application should provide a cinematic startup, an animated AI orb, real-time voice conversations, concise intelligent responses, live performance statistics, customizable voices, basic desktop/browser automation, and a polished user experience. The emphasis should be on responsiveness, elegance, modular architecture, and scalability rather than feature overload. i want the same design which i attached also the functions in itr with including prompt and location as visakhapatnam with laptop stats and change th orb style

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://jarvizz-ai.vercel.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/7fa33da7-0c4b-47e2-b577-efaf6e835231).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
