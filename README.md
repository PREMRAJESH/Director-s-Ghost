<!-- ═══════════════════════════════════════════════════════════════════════ -->
<!--                        DIRECTOR'S GHOST                              -->
<!--              Every shot, before you shoot.                           -->
<!-- ═══════════════════════════════════════════════════════════════════════ -->

<div align="center">

<a href="https://github.com/IBM-SkillsBuild-AI-Builders-Challenge/Director-s-Ghost">
  <img src=".github/assets/header.svg" alt="Director's Ghost — Every shot, before you shoot." width="100%" />
</a>

<br/>

[![MIT License](https://img.shields.io/badge/License-MIT-863bff?style=for-the-badge&logo=opensourceinitiative&logoColor=white)](LICENSE)
[![React 19](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=white)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vitejs.dev)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![Three.js](https://img.shields.io/badge/Three.js-r185-000000?style=for-the-badge&logo=three.js&logoColor=white)](https://threejs.org)

<br/>

**A browser-based pre-visualization studio for filmmakers.**
<br/>
Paste a screenplay scene and walk away with a complete storyboard, shot list, animatic, mood board,
<br/>
and export-ready production packet — **in under a minute.**

<br/>

</div>

---

## 🎬 Trailer

<div align="center">

<img src="public/DirectorsGhost.gif" alt="Director's Ghost trailer" width="100%" />

<br/>

**▶ [Watch on YouTube](https://youtu.be/zOSu5D0_HTI) — Full project video**

</div>

---

## ⚡ How It Works

<div align="center">
  <img src=".github/assets/pipeline.svg" alt="AI Pipeline — 4-step processing flow" width="100%" />
</div>

<br/>

Director's Ghost runs a **4-step AI pipeline** on any screenplay scene you paste:

| Step | What Happens | Output |
|:---:|:---|:---|
| **1** | **Scene Parsing** — LLM decomposes the script | Structured shots with type, lens, duration, camera notes, dialogue, pacing score |
| **2** | **Image Generation** — Multi-provider fallback chain | Cinematic stills via Pollinations → HuggingFace → Puter → Gemini |
| **3** | **Pacing Analysis** — Duration & dialogue scoring | Heatmap visualization (cool/lingering → hot/dense) |
| **4** | **Mood Extraction** — Color & atmosphere analysis | Dominant palette, lighting tags, mood keywords |

---

## ✨ Features

<table>
<tr>
<td width="50%">

### 🎞️ Storyboard Canvas
Browse shots with **Ken Burns animatic playback**, editable camera notes and dialogue, per-shot image regeneration.

### 📋 Shot List
Reorderable side panel with full technical details — shot type, lens, movement, duration.

### ⏱️ Timeline
Proportional shot thumbnails with scrubbing, **heatmap pacing bar**, and transport controls.

### 🎬 Animatic
Timed full-scene playback with smooth progress indicator.

</td>
<td width="50%">

### 🎥 3D Pre-Viz Camera
Three.js view with shots as textured planes and smooth **dolly transitions** between frames.

### 🎨 Mood Board
Slide-out panel with extracted color palette (click-to-copy), lighting reference, shot composition breakdown, mood keywords, and visual references.

### 📄 Export
**PDF generation** for shot list (table with metadata) and storyboard (one panel per page with image, notes, pacing).

### ⌨️ Keyboard Shortcuts
`←` `→` Navigate shots • `Space` Toggle playback

</td>
</tr>
</table>

---

## 🛠️ Tech Stack

<div align="center">
  <img src=".github/assets/tech-stack.svg" alt="Built With — React, TypeScript, Vite, Tailwind, Three.js, Framer Motion, Puter.js, jsPDF" width="100%" />
</div>

<br/>

<details>
<summary><b>📦 Full Dependency Breakdown</b></summary>
<br/>

| Layer | Technology | Purpose |
|:---|:---|:---|
| **Framework** | React 19 + TypeScript 6 | UI components & type safety |
| **Build** | Vite 8 | Lightning-fast HMR & bundling |
| **Styling** | Tailwind CSS 4 + Custom CSS | Cinematic dark theme, glassmorphism, 6-level elevation system |
| **Animation** | Framer Motion | Smooth transitions & micro-interactions |
| **3D Engine** | Three.js via @react-three/fiber + drei | 3D camera pre-visualization |
| **AI SDK** | Puter.js (primary) + custom fallback chain | Multi-provider AI orchestration |
| **PDF** | jsPDF | Export-ready production documents |
| **Icons** | Lucide React | Consistent iconography |
| **Linter** | Oxlint | Fast, opinionated linting |

</details>

---

## 🏗️ Project Architecture

<div align="center">
  <img src=".github/assets/architecture.svg" alt="Project Architecture — Components, Hooks, Core Logic, AI Pipeline" width="100%" />
</div>

<br/>

<details>
<summary><b>📁 Directory Structure</b></summary>
<br/>

<div align="center">
  <img src=".github/assets/directory-structure.svg" alt="Project Directory Structure" width="100%" />
</div>

</details>

---

<div align="center">
  <img src=".github/assets/providers.svg" alt="Image Generation — Provider Fallback Chain" width="100%" />
</div>

---

## 🚀 Getting Started

### Prerequisites

- **Node.js** 20+ &nbsp;·&nbsp; **npm** 10+

### Installation

```bash
# Clone the repository
git clone https://github.com/IBM-SkillsBuild-AI-Builders-Challenge/Director-s-Ghost.git
cd Director-s-Ghost

# Install dependencies
npm install
```

### Environment Setup

Copy `.env.local.example` to `.env.local` and configure:

```env
# ── Required ──────────────────────────────────────────────────
# Groq text fallback (free tier at groq.com)
GROQ_API_KEY=gsk_your_key_here

# ── Optional ──────────────────────────────────────────────────
# HuggingFace Inference API (huggingface.co/settings/tokens)
# Enables FLUX.1-schnell as a higher-quality image fallback
VITE_HUGGINGFACE_API_KEY=hf_your_token_here
```

### Development

```bash
npm run dev
```

### Production Build

```bash
npm run build
npm run preview
```

---

## 🤝 Contributing

Contributions are welcome! Whether it's bug fixes, new features, or improvements to documentation — every contribution helps make Director's Ghost better for filmmakers everywhere.

1. **Fork** the repository
2. **Create** your feature branch (`git checkout -b feature/amazing-feature`)
3. **Commit** your changes (`git commit -m 'Add amazing feature'`)
4. **Push** to the branch (`git push origin feature/amazing-feature`)
5. **Open** a Pull Request

---

## 📄 License

Distributed under the **MIT License**. See [`LICENSE`](LICENSE) for more information.

---

<div align="center">
  <img src=".github/assets/footer.svg" alt="Made with 🎬 for filmmakers everywhere" width="100%" />
</div>
