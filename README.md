# m8s-app — experimental compute console

[Connect a GPU provider](docs/PROVIDERS.md) · [Watch the Glimmer 30B demo](docs/assets/glimmer-demo.mp4) · [Run it on Vast](GLIMMER.md)

<a href="docs/assets/qwen27-demo.mp4"><img src="docs/assets/qwen27-demo.gif" width="640" alt="Live demo: book a GPU, inspect the mesh, chat with Qwen 27B, and release compute"></a>

[Watch the one-minute demo](docs/assets/qwen27-demo.mp4) · [30-second GIF](docs/assets/qwen27-demo.gif) · [Acceptance evidence](docs/V0_ACCEPTANCE.md)

Fork of Mesh-LLM/desktop-app for rented hardware, providers and inference.

**The pinned stock-Mesh v0 workflow passed live verification.** The app booked
one Vast GPU into its selected private mesh, completed a Qwen 27B canary and two
chat turns, then removed the rental. A separate provider query confirmed no
instances or volumes remained. The opt-in `M8S_PLUGIN` adapter uses the same
`m8s.operator/v0` operations as the Mesh plugin. Token-only admission is weaker
than owner certification and is labeled separately. The demo includes one bounded
download-recovery restart; its waits are shortened and operational IDs redacted.
Use explicit `M8S_STOCK_MESH` alongside the plugin for the app-owned stock-main
passive client; the default embedded runtime remains separate.
Home is the landing page, with active local meshes and recent connections.
Chat and Compute appear as top tabs only while attached to a mesh. A private mesh
can start as a passive client without downloading a model; local model sharing is
an explicit alternative. Recent private meshes retain their invite for reconnecting.

Connect Vast from Compute → Providers or Settings → Manage compute providers.
Paste an API key, verify the account, and browse hardware. Keys stay in private
local files; no rental is created during setup. In opt-in plugin mode, credentials
come from the selected plugin plan and the Providers tab shows their configuration
status. Key changes happen outside the app. The Glimmer shortcut uses a separate
credential file. Vast.ai is the only supported cloud provider today.

The Compute tab shows discovered hardware, VRAM capacity, running models and node
details. Add compute browses Vast offers with per-GPU model-size estimates,
rechecks availability and budget, and provides experimental selected-mesh
provisioning through either the app-owned signing bridge or the opt-in token
plugin. The pinned token-only selected-mesh flow is live-verified. Owned rentals
have explicit removal and provider-confirmed cleanup. See [setup and limits](docs/M8S_DEMO.md) and the
[current-mesh decision](docs/decisions/002-current-mesh-compute.md).

The saved legacy dedicated-mesh demo served Qwen 3.8 27B on Blackwell hardware;
the new recording above uses the qualified stock-main worker. Booking
is one attempt per explicitly reconciled plan; general repeat booking, multiple
rentals and live GPU utilization remain unfinished. The older dedicated managed
session is still available for reproducing the saved demo.

Desktop builds are for local testing and demo capture. The native bundle is
`m8s.app`, with a separate bundle identifier, `m8s://` link registration and
`m8s-app` settings/Goose directory. Rust crate and executable names retain their
upstream names for now. Shared Mesh model caches remain shared.

## Upstream desktop experience

A macOS desktop app (proof of concept) that makes sovereign, peer-to-peer AI —
powered by the open-source [mesh-llm](../mesh-llm) project — usable by complete
non-technical people. (Sibling project:
[michaelneale/mesh-app](https://github.com/michaelneale/mesh-app), an
alternative implementation we are WIP consolidating with.)

- **Start your own mesh**: a built-in hardware check ("Checking your Mac…")
  detects your chip and AI memory and recommends a model that fits, downloads
  it with progress, and serves it — no terminal, ever.
- **Invite anyone**: your invite code renders as a QR code; friends paste it
  (or scan it, someday) and join in one step.
- **Join a mesh**: paste an invite code, choose "just chat" or "share this
  Mac's power", done.
- **Chat with an actual agent**: chat turns run through an embedded
  [goose](https://github.com/aaif-goose/goose) agent (default toolset: shell +
  file tools, web fetch, documents) against models on your mesh, with a model
  picker across every model. Tool activity shows live in the chat. All
  traffic tunnels over encrypted iroh QUIC — no cloud in between.

## Architecture

```
┌────────────────────────── Mesh.app (Tauri v2) ──────────────────────────┐
│  WebView → http://127.0.0.1:4640  (no Tauri IPC — plain HTTP only)      │
│                                                                         │
│  mesh-console backend (axum, src-tauri/src/)                            │
│  ├── /app/*     lifecycle API: diagnose, host, join, invite, events SSE │
│  ├── /app/chat  the embedded goose agent, streamed as SSE               │
│  ├── /api/*  ┐  streaming reverse proxy to the embedded node            │
│  ├── /v1/*   ┘  (management :3131 / OpenAI :9337)                       │
│  └── /          the React UI (ui/dist via rust-embed)                   │
│                                                                         │
│  embedded goose agent (Agent + developer/computercontroller tools)      │
│  └── OpenAI provider → the node's /v1 on loopback                       │
│                                                                         │
│  embedded mesh-llm node (mesh-llm-sdk MeshNode, host-runtime daemon)    │
│  └── iroh QUIC mesh ⇄ peers                                             │
└─────────────────────────────────────────────────────────────────────────┘
```

Everything the frontend does goes over localhost HTTP, so the **identical**
frontend + backend pair is driven by Playwright in a real browser — including
a genuine end-to-end test that hosts a real mesh, decodes the real QR invite
token, spawns a second backend instance that joins it, and asserts streamed
chat across the iroh tunnel.

The backend reuses mesh-llm directly (git deps on
github.com/Mesh-LLM/mesh-llm, pinned via Cargo.lock — `cargo update -p
mesh-llm-sdk` to track main): `hardware::survey()` +
`auto_model_pack()` for the diagnosis, the curated model catalog with
comfortable/snug/too-big fit labels, `download_model_ref_with_progress_details`
for downloads, and the embedded `MeshNode` daemon for serve/join/publish.

## Try it (devs)

Tools are pinned via [hermit](./bin) — `node` and `just` come from `./bin`, so
either put `./bin` on your PATH or prefix commands with `bin/`. Rust ≥1.91.1
via rustup (the goose crates set the floor).

```bash
bin/just setup      # one-time: UI deps + Playwright browser
bin/just run        # build the UI and open the native app  ← start here
```

Everything else (`bin/just` lists all recipes):

```bash
just diagnose       # what can this machine run? (hardware scan JSON)
just backend        # backend daemon on :4640 (app API + embedded node)
just ui-dev         # Vite dev server with HMR → :5173 (backend in 2nd terminal)
just fmt            # rustfmt + prettier
just lint           # clippy -D warnings + eslint + tsc
just test           # Rust unit tests
just test-e2e       # mocked Playwright suite (fast)
just test-e2e-real  # real end-to-end: real node, real model, real agent + tool use
just check          # the full pre-PR gate (fmt-check + lint + test + test-e2e)
just bundle         # package m8s.app (ad-hoc signed)
```

First real run downloads the tiny test model (Qwen3-0.6B, ~400MB) and the
Metal native runtime into the shared HF/mesh-llm caches.

For local-development signing, stale-helper, and `/Applications/Mesh.app` vs
source-run pitfalls, see [docs/development.md](docs/development.md).

### Gotchas

- **Model downloads skip xet by default** (`HF_HUB_DISABLE_XET=1` set in
  `init_process_defaults`): xet's chunked CAS protocol stalls on some networks
  (~150KB/s frozen vs ~14MB/s plain GET). Honored by our hf-hub fork branch —
  now a **git `[patch.crates-io]`** (`Mesh-LLM/hf-hub`,
  `mesh-console/disable-xet-env`), so the repo builds anywhere; no sibling
  checkout needed.
- Byte-level download progress only flows through the `OutputSink` when the
  sink reports `ConsoleSessionMode::InteractiveDashboard` (otherwise the
  host-runtime draws ANSI bars on stderr) — see `ConsoleSink` in
  `src-tauri/src/events.rs`.
- `mesh-llm-host-runtime` is used with `default-features = false` +
  `dynamic-native-runtime`: no llama.cpp is ever compiled; Metal dylibs are
  downloaded at runtime (`install_native_runtime`) and loaded via
  `initialize_host_runtime()` — the embedded SDK path does not load them by
  itself.
- The `mesh-client` directory is package `mesh-llm-client` with lib name
  `mesh_client`.
- **goose's builtin-MCP registry starts empty for embedders.** Builtin
  extensions like `computercontroller` resolve via a global registry the
  *host app* must seed with
  `register_builtin_extensions(goose_mcp::BUILTIN_EXTENSIONS.clone())` (the
  goose CLI does the same at startup) — otherwise `add_extension` fails with
  "Unknown extension". Platform extensions (`developer`) don't need this. See
  `src-tauri/src/agent.rs`.
- **rmcp and rmcp-macros are Cargo.lock-pinned at 1.7.0.** goose rev
  `31bc265a` doesn't compile against rmcp 1.8 (`peer_info()` signature
  change), and rmcp-macros must match rmcp exactly — 1.8 macros expand to
  calls that don't exist in 1.7 (`schema_for_input`). A plain `cargo update`
  will break the build; re-pin with `cargo update -p rmcp -p rmcp-macros
  --precise 1.7.0`. Likewise `idna_adapter` is pinned at 1.2.1: goose pins
  `icu_locale =2.1.1`, which conflicts with the icu 2.2 stack that
  idna_adapter 1.2.2 drags in.
- **Don't name the goose provider "openai".** goose keys provider-default
  behavior on the provider *name*: with `"openai"` it routes lightweight aux
  calls (session naming, compaction) to a default "fast model" —
  `gpt-4o-mini` — which doesn't exist on the mesh, so every aux call burned
  3 retries with multi-second backoffs on 404 before falling back (visible
  as slow responses). With an unknown name (`"mesh"`), the fast model
  resolves to the main model directly. `GOOSE_FAST_MODEL` would also
  override it, but the name fix tracks live model switches for free.
- **The agent's state is rooted at `GOOSE_PATH_ROOT`** (defaults to
  `~/Library/Application Support/mesh-console/goose` via
  `init_process_defaults()`), so the embedded agent never touches a real
  goose install. Test harnesses point it at temp dirs. The goose session
  (conversation history) lives for one mesh run: `agent::teardown` on
  shutdown/reset gives the next launch a fresh session.
