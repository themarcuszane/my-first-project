# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run setup          # First-time setup: install deps, generate Prisma client, run migrations
npm run dev            # Start dev server (Next.js + Turbopack) at http://localhost:3000
npm run build          # Production build
npm run lint           # ESLint
npm test               # Run all tests (Vitest)
npm test -- MessageList  # Run a single test file by name
npm test -- --watch    # Watch mode
npm run db:reset       # Reset database
```

## Environment Variables

- `ANTHROPIC_API_KEY` — If not set, a mock provider generates static placeholder code instead of calling Claude.
- `JWT_SECRET` — Defaults to `"development-secret-key"` if not set.

## Architecture

**UIGen** is an AI-powered React component generator. Users describe components in a chat interface; Claude generates and edits code inside a virtual in-memory file system that drives a live preview.

### Request Flow

1. User submits a message in `ChatInterface`
2. `ChatProvider` (wrapping `@ai-sdk/react`'s `useChat`) sends the message + serialized file system to `POST /api/chat` via `DefaultChatTransport`
3. The route converts `UIMessage[]` → `ModelMessage[]` with `convertToModelMessages`, then calls `streamText` with Claude via `@ai-sdk/anthropic`
4. Claude calls tools (`str_replace_editor`, `file_manager`) to create/edit files in a server-side `VirtualFileSystem`
5. Results stream back as `UIMessageChunks` via `toUIMessageStreamResponse`
6. `handleToolCall` in `FileSystemContext` mirrors file changes on the client-side `VirtualFileSystem`
7. The preview iframe re-renders as files change

### Virtual File System

`VirtualFileSystem` (`src/lib/file-system.ts`) is purely in-memory. It serializes to/from a flat JSON object (`Record<string, FileNode>`) for transport in API request bodies and for persistence in the database (`Project.data`).

### Tools

Both tools are built with the `tool()` helper from `ai` and executed server-side:

- `str_replace_editor` — view, create, str_replace, insert into files
- `file_manager` — rename, delete, list files

### Authentication & Projects

- JWT sessions stored in httpOnly cookies, managed via `jose` (`src/lib/auth.ts`)
- Server actions in `src/actions/` handle sign-up, sign-in, and project CRUD
- Prisma + SQLite (`prisma/dev.db`); generated client outputs to `src/generated/prisma`
- `Project.messages` and `Project.data` are stored as JSON strings
- Anonymous users can work without an account; work is tracked in localStorage via `src/lib/anon-work-tracker.ts`

### AI Provider

`src/lib/provider.ts` exports `getLanguageModel()`. When `ANTHROPIC_API_KEY` is absent, it returns a `MockLanguageModel` that streams a static code snippet — useful for UI development without API costs.

This project uses **Vercel AI SDK** npm package `ai@^6` / `@ai-sdk/react@^3`. Note: the npm version `6.x` is internally branded "AI SDK 5" and uses `LanguageModelV2`/`V3` — not V1. Key API differences from older versions:
- `useChat` no longer returns `input`/`handleInputChange`/`handleSubmit` — input state is managed manually; submission uses `sendMessage`
- API endpoint and body are configured via `DefaultChatTransport`, not options passed directly to `useChat`
- Server routes use `toUIMessageStreamResponse` (not `toDataStreamResponse`) and `convertToModelMessages` (not passing `UIMessage[]` directly to `streamText`)
- `Message` type is now `UIMessage`; tool parts use `type: \`tool-${name}\`` not `type: "tool-invocation"`
- Tool definitions use `inputSchema` (not `parameters`) for the Zod schema
- `maxSteps` is gone — use `stopWhen: stepCountIs(n)` imported from `ai`
- `maxTokens` is now `maxOutputTokens`
- Custom `LanguageModel` implementations must use `specificationVersion: "v2"` (or `"v3"`) — `"v1"` throws at runtime
- `useChat` `onToolCall` is only invoked for client-side tools (no `execute`); server-side tool results appear in the `onFinish` message parts with `state: "output-available"`

### node-compat.cjs

Required by `NODE_OPTIONS='--require ./node-compat.cjs'` in dev/build scripts. Node 24+ exposes `localStorage`/`sessionStorage` globals via the experimental Web Storage API, which breaks SSR guards in dependencies that check `typeof localStorage`. This shim removes those globals on the server side.

### Key Contexts

- `FileSystemContext` — owns the client-side `VirtualFileSystem`, `selectedFile`, and `handleToolCall`
- `ChatContext` — owns `input` state and wraps `useChat` from `@ai-sdk/react`; manages `DefaultChatTransport` with a dynamic `body` (serialized file system sent on every message). Uses `onFinish` to mirror completed server-side tool calls into the client FS — this is necessary because `onToolCall` is only invoked for client-side tools, while `str_replace_editor` and `file_manager` have `execute` and run server-side.

### Preview System

`src/lib/transform/jsx-transformer.ts` drives the live preview:

- `transformJSX()` — Babel-transforms JSX/TSX with React + TypeScript presets (`@babel/standalone`)
- `createImportMap()` — Builds a browser importmap: `@/` aliases map to root, files become blob URLs, third-party packages resolve via `esm.sh`; missing imports get placeholder modules
- `createPreviewHTML()` — Produces full HTML with a React 19 error boundary and styled error display

**Entry point detection** (`src/components/preview/PreviewFrame.tsx`): looks for `/App.jsx`, `/App.tsx`, `/index.jsx`, `/index.tsx`, `/src/App.jsx`, `/src/App.tsx`; falls back to first `.jsx`/`.tsx` file.

CSS imports are stripped from the Babel transform and all `.css` files are injected as inline styles.

### System Prompt

`src/lib/prompts/generation.tsx` — key constraints passed to Claude:
- Keep responses brief; no summarizing unless asked
- Style with Tailwind only (no hardcoded styles)
- No HTML files; `App.jsx` is the only entrypoint
- Virtual FS root is `/`; use `@/` alias for non-library imports

### API Route Details

`src/app/api/chat/route.ts` — `maxDuration: 120`

Request body: `{ messages: UIMessage[], files: Record<string, FileNode>, projectId?: string }`

System message uses `cacheControl: { type: "ephemeral" }` for Anthropic prompt caching. Uses `stopWhen: stepCountIs(4)` for mock, `stepCountIs(40)` for real provider. `onFinish` callback saves messages + file system to the database.

### Middleware

`src/middleware.ts` protects `/api/projects` and `/api/filesystem` — returns 401 if no valid session. Static files, images, and favicon are excluded from the matcher.

### Database Schema

The active schema is `prisma/schema.prisma`; the reference copy is `uigen/prisma/schema.prisma`. Reference the schema file anytime you need to understand the structure of data stored in the database.

- `User`: id (cuid), email (unique), password (bcrypt), timestamps
- `Project`: id, name, userId (optional — null for anonymous), messages (JSON string of `UIMessage[]`), data (JSON string of serialized `VirtualFileSystem`), timestamps

`get-project.ts` parses both fields back with `JSON.parse` on retrieval.

### Anonymous Work Tracking

`src/lib/anon-work-tracker.ts` uses **sessionStorage** (not localStorage) — work is intentionally not persisted across sessions. Keys: `uigen_has_anon_work`, `uigen_anon_data`. `setHasAnonWork()` only sets the flag if there are messages or files beyond the root directory. `useAuth` hook (`src/hooks/use-auth.ts`) creates a project from this data on sign-in/sign-up.

### Test Structure

Tests live alongside source files under `__tests__/` subdirectories:

- `src/lib/__tests__/` — VirtualFileSystem
- `src/lib/contexts/__tests__/` — FileSystemContext, ChatContext
- `src/lib/transform/__tests__/` — JSX transformer
- `src/components/chat/__tests__/` — MessageList, MessageInput, ChatInterface, MarkdownRenderer
- `src/components/editor/__tests__/` — FileTree

Vitest + jsdom + `@testing-library/react`. Config: `vitest.config.mts`.

### Key Dependencies

- `@monaco-editor/react` — code editor panel
- `@babel/standalone` — client-side JSX/TSX transformation for preview
- `react-resizable-panels` — split-pane layout in `src/app/main-content.tsx`
- `shadcn/ui` (new-york style, neutral base) with Radix UI primitives
- `zod` — tool parameter schema validation
- `react 19`, `next 15` with Turbopack

### uigen/ Directory

A reference copy of the project at an earlier stage. It is not part of the active application — the live code is under `src/`.
