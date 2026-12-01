# Aether Studio

Self-hosted AI image & video generation studio powered by **Next.js 16**, **MongoDB**, **local disk media storage**, **ComfyUI / Local GPU servers**, and **BYOK cloud APIs**.

## Features

- **Own Branding:** Customize app name, accent color, and tagline in `src/config/brand.ts`.
- **MongoDB Persistence:** Accounts (`users`, `sessions`), AES-256-GCM encrypted API keys (`providerKeys`), local file metadata (`mediaAssets`), and run history (`generations`) are stored in MongoDB (`AetherStudioDB`). Collections & indexes auto-initialize on first request.
- **Local Disk Storage:** Uploaded inputs and downloaded generation outputs are saved locally under `./storage/` and served securely per user via `/api/media/[...path]`.
- **Supported Backends:**
  - **Local GPU:** ComfyUI (`/prompt` + `/history` + `/view`, built-in txt2img/img2img or custom API workflow JSON) and Local REST GPU servers (`/v1/images/generations` or `/generate`).
  - **Third-Party BYOK APIs:** fal.ai, Replicate, Google (Imagen 3, Gemini Image, Veo 2), Runware, and OpenAI (GPT Image 1, Sora 2).

## Getting Started

1. Configure `.env.local` (defaults to `MONGODB_URI=mongodb://127.0.0.1:27017` and `MONGODB_DB=AetherStudioDB`).
2. Install & start:

```bash
npm install
npm run dev
```

3. Open http://localhost:3000, register an account, click **Add Providers**, and add your ComfyUI URL or API keys.
