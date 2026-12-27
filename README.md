# muse-ai-usage-widget · 0.1.5

See how much of your Muse, GPT and Claude limits is left, in one widget and one page. Light and dark, Korean and English. Muse alone is enough: no other app, agent or account is needed. [한국어](README.ko.md)

**Use a new Space.** The request contract and storage key changed since 0.1.3. Keep existing installations intact. Usage entry is manual by default. Official self-usage access is unverified.

<img src="docs/widget-light.png" width="235" alt="Light widgets"> <img src="docs/widget-dark.png" width="235" alt="Dark widgets">

<details><summary>Mobile screens</summary>

<img src="docs/page-mobile-light.png" width="225" alt="Light dashboard"> <img src="docs/page-mobile-dark.png" width="225" alt="Dark dashboard">

</details>

## Install in Muse

**1. Paste this into a chat with your own Muse**, together with this repository's link or its ZIP.

```text
Make me a new AI usage Space from this repository.
1) Create a new fullstack Space that includes the widget device target. Do not change any Space I already have.
2) Follow the file table in the README. Add only the project files and leave your template files unchanged.
3) Declare a glanceable, read-only widget in small, medium and large that renders UsageWidget. It must have no buttons.
4) Follow docs/DATA.md for owner-only actions and transactional storage per Space. Read getdashboard first. Use its scope and revision to run startdemo once on empty storage with shiftMock(demo/mock.json). Show the page and all three widgets in light and dark.
   Enable manual save and clear for all three services. Hide refresh without a source and automatic updates without a schedule. Read the latest dashboard for the read-only widget.
5) Use demo data only: no accounts, no background agents, no schedules. Connect real usage only when I ask.
6) Do not create a public share link.
If a step is blocked, do not guess. Tell me which step and why.
```

**2. Let Muse place the files.** File paths differ between Space templates, so this table goes by role.

| Role in the Space | Project files to add | Leave as the template has it |
|---|---|---|
| Page | `src/` (render `UsageMeter` from `src/react.js`, import `src/styles.css`) | App entry file, API client, build settings |
| Widget | `src/` (render `UsageWidget` with `fill`) | Widget UI kit and host setup |
| Server actions | `server/usage-core.js`, adapter per [server contract](docs/DATA.md) | Action framework |
| Data | The one table in `server/schema.sql` | Database setup |
| Demo data | `demo/mock.json`, `demo/mock.js` | |

**3. Check the demo.** You should see three services with made-up numbers.

**4. Add the widget** to your Home Screen from the Muse app's widget, then choose this Space.

**5. Use real numbers when you are ready.** First ask your Muse to run `enddemo`. It deletes only the demo data and turns off the DEMO label. Numbers typed during the demo count as demo data, so type real ones after this.

| Service | How its number gets in |
|---|---|
| Muse | Type it in under Settings. If official access becomes available, connect it as `readMuseUsage` and the refresh button works too. |
| GPT, Claude | Type them in under Settings. For automatic updates, send readings from a source you are allowed to use to `savegptusage` or `saveclaudeusage`. |

Anything you leave out shows `—`. This package does not collect usage: it has no sign-in, token or scraping code.

> A public share link to a Space may include its saved data. Share this repository instead.

**Verify installation** · After enddemo, reopen each view and confirm DEMO is gone. Test save, reopen and clear for each service using disposable entries. Enter reset times in the device time zone. On uncertain results, read again before retrying. Reopen after a mode change. Real rankings and candidates need an authorized data source. The local preview resets in memory on reload.

## Try it on a computer

```sh
python3 -m http.server 8080 --bind 127.0.0.1
```

Open <http://127.0.0.1:8080/demo/?lang=en>. Add `&view=widget`, `&theme=dark` or `&state=empty` to see the rest.

## Use it in your own app

Follow [docs/DATA.md](docs/DATA.md) for the server bridge and owner checks. Use a module script in the example below. The template supplies authenticated `call(name, input)` returning parsed JSON or throwing on failure. This example shows both views on one page. Keep only registered names in available. Refresh is omitted by default.

```html
<link rel="stylesheet" href="./src/styles.css">
<div id="page"></div><div id="widget"></div>
```

```js
import { createActions, fromDashboard, renderUsageMeter, renderUsageWidget } from "./src/index.js";

const available = ["updateusage", "clearusage", "savegptusage", "cleargptusage",
  "saveclaudeusage", "clearclaudeusage", "updatesettings",
  "requestscript", "completescript", "resetcandidate"];
const first = await call("getdashboard", {});
const actions = createActions(call, { scope: first.scope, revision: first.revision, available });
const widget = document.getElementById("widget");
const updateWidget = d => renderUsageWidget(widget, fromDashboard(d), { size: "medium", locale: "en" });
updateWidget(first);
const meter = renderUsageMeter(document.getElementById("page"), first,
  { actions, locale: "en", onDashboard: updateWidget });
```

Call `meter.destroy()` on unmount. Close old views and bind again from a fresh read after demo transitions. For a separate home widget, query getdashboard on each host refresh and set fill in a fixed-size parent. Pass only trusted project SVG as icons.

For React 18+, create first and actions once per scope as above. Mount `<Page key={first.scope} first={first} actions={actions} />` after each transition.

```jsx
import { useState } from "react";
import { UsageMeter, UsageWidget } from "./src/react.js";
import "./src/styles.css";

function Page({ first, actions }) {
  const [data, setData] = useState(first);
  return <>
    <UsageMeter dashboard={data} actions={actions} onDashboard={setData} locale="en" />
    <UsageWidget dashboard={data} size="medium" theme="light" locale="en" />
  </>;
}
```

## Verification and safe use

Version 0.1.5 was installed in a new Muse Space with synthetic data. Demo transitions, manual entry and clearing, and widget renders were checked. Independent end-to-end verification of the Muse host's owner authorization and rollback on an interrupted transaction was not possible. If those requirements cannot be verified in your own installation, keep it in demo or read-only mode; do not connect real readings. Scope and revision are stale-view guards, not credentials.

Home Screen widgets update only when the host renders them again using the latest dashboard. An earlier snapshot may remain visible after a reset. Native iOS refresh timing has not been verified, and no fixed refresh interval is promised.

## Good to know

- An unknown value shows `—`, never a guess. A reading older than 90 minutes is marked stale.
- A widget is a picture taken when it refreshes, so its reset times can lag behind the page.
- Colours are at the top of `src/styles.css`.

## Use your own icons

The letter icons are placeholders. No service logos are included, because their owners set the terms. For example, [OpenAI requires permission](https://openai.com/brand/). If you have the right to use a logo, keep its SVG in your own Space, outside this package, and give the page and the widget the same object:

```jsx
// my-icons.js, in your Space only. Keys: muse, gpt, claude. A missing key keeps its letter.
export const icons = { muse: `<svg aria-hidden="true" viewBox="0 0 24 24">…</svg>` };

<UsageMeter dashboard={data} actions={actions} onDashboard={setData} icons={icons} />
<UsageWidget dashboard={data} size="medium" icons={icons} />
```

`renderUsageMeter` and `renderUsageWidget` take the same `icons` option. The SVG is inserted into the page as is, so use only files you trust, never text from users or the network. Do not let the installer download logos on its own. `currentColor` follows the text colour in light and dark.

## Test

The core tests use built-in Node modules. Browser checks require the development tools and Chromium.

```sh
npm install   # Node 22.13 or later
npx playwright install chromium
npm test
npm run test:browser
```

`npm test` covers the state rules and the server code, including the SQL table. The browser test clicks through the demo, checks layout and accessibility (axe, WCAG 2.2 AA rules) and leaves the package unchanged. Set `CAPTURE_DIR` to a separate directory to save screenshots.

MIT licensed. See [LICENSE](LICENSE) and [NOTICE.md](NOTICE.md).
