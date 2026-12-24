# Muse Glimmer 30B

[Watch the live demo](docs/assets/glimmer-demo.mp4). The December 23 test used
one RTX 3090 at $0.217/hour including disk, plus transfer. Cold setup took
8 min 44 s. The Goose replies took 7.35 s and 2.62 s. Two additional timed
requests measured 18.1 and 17.8 tokens/s. The Mac measured about 12.9 tokens/s.
The recording shortens setup and idle waits. Its response times are real.
The recording predates the current jellyfish logo and launch screen.

![Run AI on demand, with a button to try Muse Glimmer 30B](docs/assets/glimmer/launch.png)

[Mobile layout](docs/assets/glimmer/launch-mobile.png) · [Loading](docs/assets/glimmer/loading.png) · [Chat](docs/assets/glimmer/chat-replay.png) · [Session ended](docs/assets/glimmer/removed-replay.png)

These views use a simulated provider and replay the earlier RTX 3090 conversation.
The original captures show the [live chat](docs/assets/glimmer/chat.png) and
[confirmed removal](docs/assets/glimmer/removed.png).

## Start on this Mac

The shortcut uses a separate key file. Saving a key in Settings only sets up
the regular console. See [the provider setup guide](docs/PROVIDERS.md).

Double-click **Open Glimmer.command** in Finder. It uses the selected Vast
credential file beside the two checkouts. From a terminal you can select
a different file with `scripts/glimmer /absolute/path/to/selected.env`.
The file must contain a Vast API key named `VAST_API_KEY`. Do not paste
the key into the terminal, chat, or a recording.

1. Opening the app checks the funded account and starts a dedicated, passive
   Mesh client on this Mac. It does not book anything.
2. **Try Muse Glimmer 30B** authorizes one attempt with a $1.50 all-in allowance. The app
   compares eligible single RTX 3090 offers including disk and a conservative
   traffic reserve. The plugin gets a fresh quote for that machine. The
   controller checks the full allowance against available credit, requires
   empty instance and volume inventories, and arms an independent cleanup
   process before creating the instance.
3. Keep the window and Mac running. The worker downloads the 16.76 GB text
   model after boot. Setup time counts toward the 25-minute session. The
   $1.50 includes a $1 contingency and covers a separate four-minute cleanup
   allowance. Actual billing depends on the provider and traffic. The
   allowance is an admission check, not a provider-enforced billing guarantee.
4. Chat opens only after a successful test reply through your mesh. Try
   “Explain a mesh network in two sentences.” Then ask “How would a remote
   GPU help my Mac on that network?” This mode uses the AAIF Goose provider
   SDK for text messages, with no tools. The model has a 4,096-token window.
5. Click **End session** and wait for **GPU removed · provider confirmed**.
   Then close the launcher with Control-C. Closing a browser tab alone
   does not stop the GPU. If removal is uncertain, check Vast before
   opening a new session. Keep the private records under
   `~/.m8s/glimmer/session-*` for recovery and reconciliation.

The provider can read the invite, prompts and responses. Use a dedicated
mesh and non-sensitive text. Token-only admission does not verify a worker
owner certificate. The launcher keeps the provider credential on your Mac.
The application cannot add funds. Only use prepaid credit with no unaccounted
liabilities or concurrent account activity.

## Rehearse without a rental

Build the preview from the repository root and open it on your Mac.

```sh
npm --prefix ui ci
npm --prefix ui run preview:glimmer
open ui/glimmer.html
```

The simulation runs offline and uses scripted replies. It needs no provider
credentials or plugin. The paid app never imports the simulated backend.

## Set up another Apple Silicon checkout

Use sibling checkouts of m8s-app and m8s-plugin with the Glimmer changes.
Install their normal Rust, Node, Xcode command-line and GitHub CLI prerequisites.
Run `scripts/setup-glimmer` once. It checks the Mesh 0.81.0 macOS archive,
builds both Rust workspaces separately and prepares the webview. No provider
is contacted by setup. For custom builds, override the canonical executable
paths with `M8S_APP`, `M8S_STOCK_MESH`, `M8S_PLUGIN`, and `M8S_CLI`.

The launcher opts into the Glimmer view with `M8S_GLIMMER=1` and a fresh
private `M8S_V0_PLAN`. The existing general console, stock fleet, and
certified Qwen workflows remain available without that flag.
