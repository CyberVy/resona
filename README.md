# Resona

A karaoke and pitch tracking app. Built with React 19, Vite and Tauri 2, it runs as a web app, a PWA, or a native desktop/mobile app from a single codebase.

## Features

- **Karaoke lyrics view**: lyrics parsing and display, with song search and playback controls.
- **Pitch tracking**: pitch extraction and real-time pitch visualization.
- **Cross-platform**: Web, PWA, and native shells via Tauri (macOS, iOS, Windows, Linux).
- **Offline ready**: Service Worker for static asset caching and installation.

## Tech Stack

- **Frontend**: [React 19](https://react.dev/) + [Vite](https://vite.dev/)
- **Styling**: [Tailwind CSS 4](https://tailwindcss.com/)
- **Native shell**: [Tauri 2](https://tauri.app/) (Rust)
- **Service Worker**: bundled with [esbuild](https://esbuild.github.io/)
- **Tooling**: TypeScript, Oxlint, Oxfmt

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/)
- Native builds only: [Rust](https://www.rust-lang.org/), [Tauri CLI](https://crates.io/crates/tauri-cli) (`cargo install tauri-cli`) and the [Tauri system dependencies](https://tauri.app/start/prerequisites/)

### Install and run

```bash
npm install
npm run dev
```

### Native app

```bash
npm run tauri dev
npm run tauri build

# Mobile
npm run tauri ios dev
npm run tauri ios build
```

## Scripts

```bash
npm run dev        # Start the dev server
npm run build      # Build for production
npm run lint       # Run Oxlint
npm run format     # Format sources with Oxfmt
npm run typecheck  # Type-check core and frontend
npm run check      # Lint and typecheck
```

See [AGENTS.md](AGENTS.md) for architecture and coding conventions.

## License

MIT. See [LICENSE](LICENSE).
