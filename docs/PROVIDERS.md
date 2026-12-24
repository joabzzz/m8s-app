# Connect a GPU provider

A **provider** supplies the GPU and bills your account. **m8s** finds a machine, starts the worker and asks the provider to remove it when you finish. **Mesh** connects your Mac to the worker. **Goose** sends chat requests to the model through Mesh.

**Vast.ai is the only cloud provider you can rent from in this build.** Nebius is a preview of a future option. There is no custom provider URL field.

| What you opened | Where the account comes from | What starts a paid rental |
| --- | --- | --- |
| Regular console | **Settings → Manage compute providers** | **Confirm rental** after you review a quote |
| Console with the m8s plugin | The account and key file in the selected rental plan | **Confirm rental** after you review a quote |
| [Open Glimmer.command](#try-glimmer) | The separate file selected by the launcher | **Try Muse Glimmer 30B** starts a paid attempt immediately |
| [Offline preview](../GLIMMER.md#rehearse-without-a-rental) | No account required | Nothing. All replies are scripted. |

The screenshots below use the app’s light theme and a simulated provider. Account 42, hardware, prices and budgets are examples.

## 1. Choose a provider

Open **Settings → Manage compute providers**. You can do this before joining a mesh. If you’re already connected to a mesh, open **Compute → Providers** instead.

<details>
<summary>Where is the button in Settings?</summary>

![Manage compute providers below the Settings heading](assets/providers/settings.png)

</details>

Choose **Connect Vast**. If you see **Refresh status** instead, [the plugin manages your account](#plugin-managed-accounts).

![The provider list shows Connect Vast and Nebius marked Coming soon](assets/providers/providers.png)

## 2. Verify your account

1. Select **Get a Vast API key** to open Vast in your browser. Sign in to the account you intend to use. Create a key with account and instance management access.
2. Paste it into **Vast API key** in m8s. Select **Verify & connect**.
3. Check that the account number matches your Vast account. You can stop here without starting a rental.

![Vast key form with a link to get a key and a Verify and connect button](assets/providers/key.png)

m8s checks the account with Vast and writes the verified key to a private file on your Mac. Anyone with access to that file can use the key. Keep it out of chat, screenshots and source control.

![Connected account with Verify connection, Replace key and Disconnect actions](assets/providers/connected.png)

**Connected** means m8s has a key. **Verify connection** checks it again. A valid key alone does not guarantee enough credit, a compatible GPU or a working rental controller.

### If setup gets stuck

| What you see | What to do |
| --- | --- |
| Key rejected | Check the account and key permissions. Re-enter the key. The form clears it after each attempt. |
| Wrong account | Use the account selected in the existing rental plan. Changing keys preserves the plan’s spending history. |
| Controller missing | This experimental build needs the [m8s controller](M8S_DEMO.md#current-mesh-rentals-experimental) to rent. You can still try the offline preview. |
| A previous attempt was used | The regular console currently supports one attempt per reconciled plan. Reconnecting does not reset that limit. |

## 3. Review the cost and rent

In the regular console, start or join a mesh. Choose **Compute → Add compute → Review instance → Check availability & budget**. Check the target mesh, model, hourly price, storage, transfer and maximum budget. If anything looks wrong, choose **Back to offers**.

**Confirm rental** authorizes a paid attempt. Setup and model download can incur charges before the first reply. This example uses the regular console’s Qwen profile. [Glimmer has a different launch screen](#try-glimmer).

![Review of a sample Qwen rental showing the budget and Confirm rental button](assets/providers/review.png)

## 4. Finish the rental

Open **Compute → Fleet** and choose **Remove compute → Confirm removal** for the machine you rented. Wait for **Removal confirmed**. If confirmation is missing, choose **Open Vast console** and check that exact instance before trying again.

![Remove compute asks for confirmation and leaves other mesh peers connected](assets/providers/removal.png)

Closing the window or disconnecting your key does not remove a GPU. Wait for cleanup before using **Replace key** or **Disconnect**. To revoke the key itself, use Vast’s key management page.

## Plugin-managed accounts

![A plugin-managed provider has a Refresh status button and no key form](assets/providers/plugin.png)

The plugin reads the account and credential file from the selected plan. **Configured** means the plugin reports a configuration. **Refresh status** reads it again. If you see **Not configured**, check the plan’s account and key file. If a status check fails, retry it before changing credentials.

## Try Glimmer

**The Glimmer shortcut does not reuse the key saved in Settings.** It currently needs the [companion plugin and launcher setup](../GLIMMER.md#set-up-another-apple-silicon-checkout). For a walkthrough without credentials, use the [offline preview](../GLIMMER.md#rehearse-without-a-rental).

For the live shortcut, keep a private file named `.env` beside the two checkout folders with a single `VAST_API_KEY` entry. To select another file, run `scripts/glimmer /absolute/path/to/selected.env` from the app checkout. Pass only the file path.

**Open Glimmer.command** checks the account and prepares a private mesh. **Try Muse Glimmer 30B** selects a 3090 and starts the paid attempt with no second confirmation. The displayed hourly rate is an estimate. The $1.50 allowance is checked locally and the 25 minutes include startup. The provider can read the chat.

![Glimmer launch screen showing the paid action and automatic stop time](assets/glimmer/launch.png)

The worker downloads the model after boot. Chat opens after a test reply. Choose **End session** and wait for **GPU removed · provider confirmed**. The updated [chat](assets/glimmer/chat-replay.png) and [removal](assets/glimmer/removed-replay.png) screenshots replay the earlier RTX 3090 session. [View the original recording](assets/glimmer-demo.mp4).

## Adding another provider

**Proposed experience.** Pick a provider once, sign in the way that provider requires, and see the verified account. Both the console and the shortcut should show that same account before any paid action. Switching accounts should require an explicit choice after cleanup.

```mermaid
flowchart LR
  A[Choose provider] --> B[Sign in or paste key]
  B --> C[Verify account]
  C --> D[Review cost and time limit]
  D --> E[Start paid session]
  E --> F[Chat]
  F --> G[End and verify removal]
```

A new provider needs an adapter. The shared key form covers only providers that use a compatible API key. For an integration like Nebius, the following pieces need to work together.

- **Account.** Expose supported sign-in methods and required project or region fields. Verify the account and keep credentials local. Pass an account reference to the launcher with explicit consent.
- **Offers.** Return compatible hardware, availability and itemized costs. Keep unsupported actions disabled. The current catalog and account endpoints are Vast-specific.
- **Rental.** Connect the adapter to the plugin’s `offers`, `quote`, `launch`, `status` and `remove` operations. Bind the quote to the provider, account and target mesh. Keep the budget check and automatic cleanup in place before launch.
- **Recovery.** Test rejected credentials, stale quotes, ambiguous launches, retries and removal. Verify absence of the exact instance and any billable storage before declaring cleanup complete.

See the [provider design notes](decisions/003-provider-onboarding.md) for key storage and recovery rules. Implementation references include the [provider UI](../ui/src/components/Providers.tsx), [account handling](../src-tauri/src/providers.rs), [rental controls](../src-tauri/src/rentals.rs), [plugin bridge](../src-tauri/src/plugin_compute.rs) and [Glimmer launcher](../scripts/glimmer).
