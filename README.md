# LinkedIn Reply Guy 🗨️

A Chrome extension that generates smart, human-sounding comment suggestions for LinkedIn posts — helping you build genuine connections and establish your presence as a backend/AI engineering professional.

## Features

- **AI-Powered Replies** — Click the "AI Reply" button on any LinkedIn post to get 5 unique comment suggestions
- **Human-Sounding** — Comments are crafted to sound natural, not AI-generated. No "Great post!" or emoji spam
- **Multiple Angles** — Each batch gives you different styles: questions, hot takes, personal experience, technical nuance
- **Safe by Design** — Comments are placed in the editor for you to review. YOU click Post. No automation.
- **NVIDIA NIM** — Uses NVIDIA's free API tier with models like Llama 3.3 70B

## Setup

### 1. Get an API Key

1. Go to [build.nvidia.com](https://build.nvidia.com)
2. Sign up for a free NVIDIA Developer account
3. Generate an API key (starts with `nvapi-`)

### 2. Install the Extension

1. Open Chrome and go to `chrome://extensions`
2. Enable **Developer mode** (toggle in top-right)
3. Click **Load unpacked**
4. Select the `linkedIn-reply-guy` folder

### 3. Configure

1. Click the extension icon in Chrome's toolbar
2. Paste your NVIDIA NIM API key
3. (Optional) Select a different model
4. Click **Save Settings**
5. Click **Test Connection** to verify it works

## Usage

1. Open LinkedIn and scroll your feed
2. You'll see a purple **AI Reply** button on each post
3. Click it — wait a few seconds for replies to generate
4. Pick the comment you like best by clicking **Use this**
5. The comment appears in LinkedIn's comment box
6. Review, edit if needed, and click **Post** yourself

## Models

| Model | Best For |
|-------|----------|
| Llama 3.3 70B Instruct | All-around best quality (default) |
| Llama 3.3 Nemotron Super 49B | Good balance of speed and quality |
| DeepSeek R1 Distill 70B | Stronger reasoning, slightly slower |
| Llama 3.1 8B Instruct | Fastest responses, lower quality |

## Project Structure

```
linkedIn-reply-guy/
├── manifest.json              # Chrome extension config
├── background/
│   └── service-worker.js      # NVIDIA NIM API calls + prompt
├── content/
│   ├── content.js             # DOM injection + UI logic
│   └── content.css            # Styles for injected elements
├── popup/
│   ├── popup.html             # Settings page
│   ├── popup.css              # Settings styles
│   └── popup.js               # Settings logic
└── icons/
    ├── icon16.png
    ├── icon48.png
    └── icon128.png
```

## Notes

- LinkedIn frequently changes its DOM structure. If the Reply button stops appearing, the content script selectors may need updating.
- The free NVIDIA NIM tier has rate limits (~40 req/min). Normal usage should be well within this.
- Never auto-post at high volume. LinkedIn detects automation and may restrict your account.

<!-- Updated: 2026-12-02 18:40:59 -->
<!-- Updated: 2026-12-02 18:41:00 -->
<!-- Updated: 2026-12-02 18:41:02 -->
<!-- Updated: 2026-12-02 18:41:02 -->
<!-- Updated: 2026-12-02 18:41:04 -->
<!-- Updated: 2026-12-02 18:41:09 -->
<!-- Updated: 2026-12-02 18:41:10 -->
<!-- Updated: 2026-12-02 18:41:12 -->
<!-- Updated: 2026-12-02 18:41:14 -->
<!-- Updated: 2026-12-02 18:41:14 -->
<!-- Updated: 2026-12-02 18:41:14 -->
<!-- Updated: 2026-12-02 18:41:18 -->
<!-- Updated: 2026-12-02 18:41:19 -->
<!-- Updated: 2026-12-02 18:41:20 -->
<!-- Updated: 2026-12-02 18:41:22 -->
<!-- Updated: 2026-12-02 18:41:22 -->
<!-- Updated: 2026-12-02 18:41:23 -->
<!-- Updated: 2026-12-02 18:41:24 -->
<!-- Updated: 2026-12-02 18:41:24 -->
<!-- Updated: 2026-12-02 18:41:25 -->
<!-- Updated: 2026-12-02 18:41:26 -->
<!-- Updated: 2026-12-02 18:57:36 -->
<!-- Updated: 2026-12-02 18:57:36 -->
<!-- Updated: 2026-12-02 18:57:37 -->
<!-- Updated: 2026-12-02 18:57:38 -->
<!-- Updated: 2026-12-02 18:57:39 -->
<!-- Updated: 2026-12-02 18:57:41 -->
<!-- Updated: 2026-12-02 18:57:41 -->
<!-- Updated: 2026-12-02 18:57:44 -->
<!-- Updated: 2026-12-02 18:57:45 -->
<!-- Updated: 2026-12-02 18:57:46 -->
<!-- Updated: 2026-12-02 18:57:47 -->
<!-- Updated: 2026-12-02 18:57:48 -->
<!-- Updated: 2026-12-02 18:57:50 -->
<!-- Updated: 2026-12-02 18:57:51 -->
<!-- Updated: 2026-12-02 18:57:52 -->
<!-- Updated: 2026-12-02 18:57:52 -->
<!-- Updated: 2026-12-02 18:57:56 -->
<!-- Updated: 2026-12-02 18:57:57 -->
<!-- Updated: 2026-12-02 18:57:57 -->
<!-- Updated: 2026-12-02 18:57:57 -->
<!-- Updated: 2026-12-02 18:57:59 -->
<!-- Updated: 2026-12-02 18:58:00 -->
<!-- Updated: 2026-12-02 18:58:01 -->
<!-- Updated: 2026-12-02 18:58:06 -->
<!-- Updated: 2026-12-02 18:58:07 -->
<!-- Updated: 2026-12-02 18:58:09 -->
<!-- Updated: 2026-12-02 18:58:11 -->
<!-- Updated: 2026-12-02 18:58:12 -->
<!-- Updated: 2026-12-02 18:58:15 -->
<!-- Updated: 2026-12-02 18:58:15 -->
<!-- Updated: 2026-12-02 18:58:16 -->
<!-- Updated: 2026-12-02 18:58:17 -->
<!-- Updated: 2026-12-02 18:58:22 -->
<!-- Updated: 2026-12-02 18:58:23 -->