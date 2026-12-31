# BTicino Intercom Card

[![HACS Custom](https://img.shields.io/badge/HACS-Custom-41BDF5.svg)](https://github.com/hacs/integration)
[![GitHub Release](https://img.shields.io/github/v/release/k-the-hidden-hero/bticino_ha_extras)](https://github.com/k-the-hidden-hero/bticino_ha_extras/releases/latest)
[![CI](https://github.com/k-the-hidden-hero/bticino_ha_extras/actions/workflows/lint.yaml/badge.svg)](https://github.com/k-the-hidden-hero/bticino_ha_extras/actions/workflows/lint.yaml)
[![GitHub Issues](https://img.shields.io/github/issues/k-the-hidden-hero/bticino_intercom)](https://github.com/k-the-hidden-hero/bticino_intercom/issues)
[![License](https://img.shields.io/github/license/k-the-hidden-hero/bticino_ha_extras)](LICENSE)

Custom Lovelace card and companion resources for the [BTicino Intercom](https://github.com/k-the-hidden-hero/bticino_intercom) Home Assistant integration. Live WebRTC video with two-way audio, call history, multi-intercom support, and incoming call notifications.

## What's Included

### Blueprints

| Blueprint | Description |
|-----------|-------------|
| **Intercom Notification** | Urgent push notification when the doorbell rings, with live snapshot preview and actionable buttons: *Answer*, *Open Door*, *Reject* |
| **Intercom on View Assist** | Opens a full-screen intercom view on [View Assist](https://dinki.github.io/View-Assist/) screens when an entrance rings, and gives the screen back once the call is over. See [the guide](docs/view-assist.md) |

### Lovelace Cards

| Card | Description |
|------|-------------|
| **BTicino Intercom Card** | Compact intercom card with live WebRTC video, two-way audio, multi-intercom tabs, call history, and incoming call notifications with ringtone. |
| **BTicino Classe 100X Card** | The same intercom in Home Assistant's own design language, to sit on a normal dashboard: a drawing of the monitor, the call log with outcomes, and the call with video and two-way audio. |

![Idle State](docs/images/card-idle.png)
![Live State](docs/images/card-live.png)
![Call History](docs/images/card-history.png)

## Installation

### HACS (Recommended)

> **Prerequisites:** You need [HACS](https://hacs.xyz/) installed in your Home Assistant. If you don't have it yet, follow the [HACS installation guide](https://hacs.xyz/docs/use/download/download/) first.

**Step 1 — Add the repository to HACS:**

[![Add Repository](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=k-the-hidden-hero&repository=bticino_ha_extras&category=plugin)

Click the button above to add the repository. If the button doesn't work, add it manually:

1. Open **HACS** > **Frontend** > click the **three-dot menu** (top right) > **Custom repositories**
2. Paste `https://github.com/k-the-hidden-hero/bticino_ha_extras` as the URL
3. Select **Dashboard** as the category and click **Add**

**Step 2 — Download the card:**

1. In HACS, find **BTicino Intercom Card** in the Frontend list (search if needed)
2. Click on it, then click **Download** (bottom right)
3. Select the latest version and confirm
4. **Restart Home Assistant**

HACS registers the card resource automatically — no manual resource setup needed. New
versions are offered straight from HACS: just **Update** and hard-refresh the browser.

### Manual (without HACS)

> Only needed if you don't use HACS. HACS is the recommended path and handles updates for you.

Copy `dist/bticino-intercom-card.js` to your `config/www/` directory, then add it as a dashboard
resource. One file carries both cards, so this is done once:

1. Go to **Settings > Dashboards > Resources**
2. Click **Add Resource**
3. URL: `/local/bticino-intercom-card.js`
4. Type: **JavaScript Module**
5. Click **Create**
6. Hard-refresh the browser (`Ctrl+Shift+R`)

## Requirements

- [BTicino Intercom](https://github.com/k-the-hidden-hero/bticino_intercom) integration (v1.9.6+ for notifications, v2.0+ for WebRTC video)
- Home Assistant Companion App (for push notifications)

## Usage

### BTicino Intercom Card

Incoming-call controls are restored when the card opens during a ring. The card
pairs each configured camera with its call sensor by bridge device and `module_id`,
then reads ringing from normal HA state updates, including for non-admin users.
The companion integration supplies current session/snapshot metadata separately
from call history. Update both components, restart HA, and refresh the dashboard.

Add the card to any dashboard:

```yaml
type: custom:bticino-intercom-card
intercoms:
  - name: Front Door
    camera: camera.bticino_intercom_front_door
    call_home: camera.bticino_intercom_call_home
    actions:
      - entity: lock.front_gate
        service: lock.unlock
      - entity: lock.main_door
        service: lock.unlock
  - name: Side Entrance
    camera: camera.bticino_intercom_side_entrance
    actions:
      - entity: lock.side_gate
        service: lock.unlock
```

**Configuration options:**

| Option | Required | Description |
|--------|----------|-------------|
| `intercoms` | Yes | Array of intercom configurations |
| `intercoms[].name` | Yes | Display name for the intercom tab |
| `intercoms[].camera` | Yes | Camera entity from the BTicino Intercom integration |
| `intercoms[].call_home` | No | Voice-only camera that rings the indoor monitor. When set, the single **Call** button becomes **Entrance** (audio + video) and **Home** (audio only) |
| `intercoms[].actions` | No | Quick action buttons (entity + service) |
| `max_actions` | No | Max visible actions before overflow menu (default: 4) |
| `auto_mic` | No | Auto-enable microphone on call start (default: true) |
| `hang_up_in_background` | No | On a phone or a tablet, hang up two seconds after another app or the lock screen covers Home Assistant (default: true). Turn it off for a wall tablet that has to keep the call |

**Features:**

- **Compact idle** -- minimal footprint with intercom name and "Chiama" button
- **Call Home** -- with `call_home` set, a second button dials the indoor monitor instead of the entrance panel. That target has no camera, so the call is negotiated audio-only (no video transceiver is offered)
- **Multi-intercom tabs** -- switch between intercoms via tabs or swipe
- **Live video** -- WebRTC with real audio (Chrome/Chromium only)
- **Two-way audio** -- microphone toggle for talking to visitors
- **Call history** -- browse past calls with snapshots
- **Incoming call** -- ringtone, snapshot preview, Answer/Open/Reject actions
- **Quick actions** -- open doors, toggle lights while on a call

### BTicino Classe 100X Card

A second card, `custom:bticino-100x-card`. It is not a replacement for the one above: that card is
built around the call, full bleed. This one is built to sit on a normal dashboard among native
cards, so every colour, radius, font and spacing comes from Home Assistant's own tokens and it
follows light, dark and custom themes, the user's language and the sections grid without
configuration - and `layout: kiosk` gives it a full-screen call screen of its own for a wall
tablet.

<img src="docs/images/card-100x-idle.png" width="420" alt="The card at rest"> <img src="docs/images/card-100x-ringing.png" width="420" alt="The card while the intercom rings">

The default layout carries no drawing, so it suits a 300X or an EOS as well; `panel` and `device`
add the Classe 100X for whoever has one.

<img src="docs/images/card-100x-panel.png" width="420" alt="The panel layout, with a small drawing"> <img src="docs/images/card-100x-device.png" width="420" alt="The device layout">

```yaml
type: custom:bticino-100x-card
device_id: 1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d
```

Entities are found from the device by domain and device class, so renaming them in the UI keeps
the card working. Hiding an entity in Home Assistant (the **Visible** switch in its settings)
removes it from the card, for example the stair light when nobody uses it. Everything else is optional:

| Option | Default | Description |
|---|---|---|
| `device_id` | - | The BTicino device, picked in the visual editor |
| `layout` | `compact` | `compact` (no drawing), `panel` (a small Classe 100X above the card), `device` (the drawing leads and its own keys are the controls) or `kiosk` (a full-screen call screen for a wall tablet). The drawing is a 100X, and the device registry reports the bridge for the 100X and the 300X alike, so it is opt-in |
| `device_size` | 140 / 260 | Width of the drawing in pixels, 80 to 320 |
| `name`, `icon` | from the device | Title and header icon |
| `color` | `blue` | Accent while ringing or in a call |
| `show_badges`, `show_controls`, `show_history` | `true` | Sections of the card |
| `show_tabs` | `true` | One tab per entrance, shown only when the home has more than one |
| `actions` | - | Extra buttons for anything the integration does not own: a list of `{ entity, name?, icon?, service? }`. When no lock opens your street door, this is where the integration's **Open calling entrance** button goes |
| `hang_up_in_background` | `true` | On a phone or a tablet, hang up two seconds after another app or the lock screen covers Home Assistant. Turn it off for a wall tablet that has to keep the call |
| `auto_answer` | `true` | Pick the call up when a notification links to the dashboard with `?answer=` |

With more than one external unit, the card pairs each doorbell with the camera of the same module
and shows a tab per entrance. A call takes over the view while it lasts - the tab of the entrance
that is ringing is marked with a dot and selected on its own - and the choice made by hand comes
back once the call is over. **Answer** always opens the one that rang, and the header says which
entrance it is.

**On a wall tablet.** `layout: kiosk` turns the card into the screen a phone shows while it rings:
the entrance fills it, the name and what it is doing sit over the top, and the actions are round
buttons along the bottom - green to answer, red to hang up, and once the call is up the microphone
and the sound join them there, turning solid while muted the way a phone shows it. It takes the height it is given, so in
a panel view or on a View Assist screen it fills the display, landscape or upright; the picture
becomes live video as soon as the call is answered, the whole screen is ringed in the accent
colour while it rings, and the tabs float over the top so the entrance that rings selects itself.

<img src="docs/images/card-100x-kiosk.png" width="860" alt="The kiosk layout: a full-screen call from the gate on a wall tablet">

The name is the use, not a mode Home Assistant has to be in: what the layout needs is a view that
hands it a height. A **Panel (1 card)** view gives it the whole display, which is what a tablet on
the wall wants; in a sections view it asks for a full-width slot six rows tall and can be resized
like any other card. Hiding the header and the sidebar - `kiosk-mode`, Fully Kiosk Browser, View
Assist - is a separate decision about the page around the card, and the layout does not depend on
it. Every control stays where it is in the other layouts, free `actions` included.

For a View Assist screen there is a ready view, and a blueprint that opens it when an entrance
rings: see [The intercom on View Assist](docs/view-assist.md).

Buttons for things the integration does not own - a gate on another system, a scene, a script -
go in `actions`, and appear after the built-in ones:

```yaml
actions:
  - entity: lock.driveway_gate
    name: Driveway
    icon: mdi:gate
```

<img src="docs/images/card-100x-actions.png" width="420" alt="The card with an extra button for a gate outside the integration">

Without a `service` the card picks the obvious one for the domain - `lock.open` where the lock has
a latch, `toggle` for a light or a switch, `press` for a button - and `service` overrides it. While it rings the
snapshot takes the drawing's place at full width, because that is the moment it is worth reading.
| `camera_entity`, `lock_entity`, `light_entity` | automatic | Override which entity each control uses |

**Which door opens.** While an entrance rings, talks or shows its video, **Open** opens the door of that entrance,
through the integration's **Open calling entrance** button (2.0.5 or newer). It also works for an
inner door that rings but has no lock in Home Assistant. The rest of the time, and with an older
integration, it opens the lock. With more than one lock each button carries the name of its door
and always opens that one. With `lock_entity` set, **Open** always opens that lock. Hide the
**Open calling entrance** button in Home Assistant to have **Open** always use the lock.

**The call.** **Live** opens a WebRTC call to the entrance panel in place of the drawing: video,
the visitor's voice unmuted, and a microphone button to answer back. While the intercom is ringing
that button becomes **Answer** and takes the lead, green next to the red **Reject**. **Call home**
rings the indoor monitor, which has no camera, so the session is negotiated without a video track
and the panel reads *audio only*.

<img src="docs/images/card-100x-live.png" width="420" alt="A call in progress"> <img src="docs/images/card-100x-history.png" width="420" alt="The call log">

The exchange follows the one this repository already proves against the BNC1 firmware: the audio
transceiver always sends real RTP, silence while the microphone is off, because the device opens
its own microphone only once packets arrive; video is offered only to units that have a camera;
and signalling runs over its own WebSocket, because `camera/webrtc/offer` answers with a stream of
events. Same Chromium-only limitation, and the microphone needs a secure context.

**The call log** sits behind a row that expands the card: answered or missed, with the time and
the snapshot, and **Show all** opens the complete list in a dialog. It reads
`bticino_intercom/history`, proposed in
[bticino_intercom#108](https://github.com/k-the-hidden-hero/bticino_intercom/pull/108); without it
the card works in full except that list, which stays empty.

**Answering from a notification.** A notification action can link to the dashboard with
`?answer=<camera entity>` - the actionable doorbell blueprint builds exactly that link - and the
card picks the call up on its own, then removes the parameter. Only the first card on the page
acts, and only on a camera of its own device, so the card above can still take a link meant for it.

<img src="docs/images/card-100x-dark.png" width="420" alt="The card in the dark theme">

### Intercom Notification Blueprint

1. Go to **Settings → Automations & Scenes → Blueprints**
2. Find "BTicino Intercom Notification"
3. Click **Create Automation**
4. Configure:
   - **Notify targets**: Select your mobile devices
   - **Door lock**: Choose which lock to open (porta esterna / interna)
   - **Camera**: Select the live video camera entity (optional, for "Answer" action)
5. Save

When the doorbell rings:
- You'll receive an urgent notification (bypasses Do Not Disturb)
- If a snapshot is available, the notification updates with a preview image
- Tap **Answer** to open the live video stream
- Tap **Open Door** to unlock without answering
- Tap **Reject** to stop the ring, on the intercom and on every phone

## Browser Compatibility

| Browser | Status | Notes |
|---|---|---|
| Chrome / Chromium | Supported | Full video + two-way audio |
| Edge (Chromium) | Supported | Full video + two-way audio |
| HA Companion (Android) | Supported | Uses Chromium WebView |
| Safari / iOS | Not supported | Device firmware limitation (hardcoded Chrome RTP payload types) |
| Firefox | Not supported | Same device firmware limitation |
| HA Companion (iOS) | Not supported | Uses WebKit (same as Safari) |

> [!IMPORTANT]
> **Do NOT use AlexxIT's WebRTC integration** or other third-party WebRTC players to display the BTicino camera. They are not compatible with the BTicino signaling protocol and cause `InvalidStateError` crashes, especially on iOS/WebKit. This card is specifically designed for the BTicino intercom's WebRTC implementation.

> [!NOTE]
> The browser limitation is a BTicino device firmware issue (BNC1 hardcodes Chrome/libwebrtc RTP payload types regardless of SDP negotiation). The official Netatmo app works on all platforms because it bundles the same `libwebrtc` engine as Chrome. See the [Firefox investigation](https://github.com/k-the-hidden-hero/bticino_intercom/blob/main/docs/firefox-webrtc-investigation.md) for the full analysis.

## Updating

When a new version is released, open **HACS**, find **BTicino Intercom Card**, click
**Update**, then hard-refresh the browser (`Ctrl+Shift+R`) to clear the cached version.
(Manual installs: replace `bticino-intercom-card.js` in `config/www/` and hard-refresh.)

## Reporting Issues

Please open issues on the [bticino_intercom](https://github.com/k-the-hidden-hero/bticino_intercom/issues) repository (not here) with:
- Your HA version, browser, integration version
- The browser console log (F12 > Console) if applicable
- Steps to reproduce

## Development

The cards live in `src/`, one file each, with the WebRTC call they share in `src/shared/webrtc.js`.
HACS installs a single file per plugin, so `npm run build` bundles both into
`dist/bticino-intercom-card.js` with esbuild, and that file is committed: it is what HACS reads for
users who track the default branch rather than a release. CI builds it again and fails if it
differs, so it can never drift from the source.

`tools/card-demo/` runs both cards straight from `src/` against a fake intercom, so the doorbell,
the door, the light, the notification link and a call can be driven without a device - and without
a build, since the browser follows the imports itself. The call is the real one: only the far end
is simulated, a bridge with two peer slots played by a second peer connection in the page, so a busy
or silent device, a dropped call and an older integration can all be tried. A small regression suite drives the real
editor element in a headless DOM (happy-dom) to guard against config-editor regressions:

```bash
npm install
npm run build
npm test
```

Versioning follows Home Assistant-style CalVer (`YYYY.M.MICRO`). Releases are cut by
pushing a `v*` tag, which the release workflow validates (ESLint, Prettier, HACS) and
publishes with the card asset attached.

## Related Projects

- [bticino_intercom](https://github.com/k-the-hidden-hero/bticino_intercom) — Home Assistant custom integration for BTicino Classe 100X/300X
- [pybticino](https://github.com/k-the-hidden-hero/pybticino) — Python library for the BTicino/Netatmo API

## License

MIT
