# Diagram

An extension of Office: draw together, in a meeting, on a card or in a notebook page. Tab adds the next step of a process, and one button tidies it up. It ships with Office, and it is made as anybody's extension is: a panel, no service.

| File | Holds |
| --- | --- |
| `extension.json` | What the extension is |
| `panel/` | The panel, in Vue, on [`office-app-sdk`](https://www.npmjs.com/package/office-app-sdk) |
| `apps/whiteboard/` | The panel as Office takes it: `manifest.json`, and `index.html`, which `npm run build` writes |
| `test/made-with-*` | A board made with that version of the panel, and the picture it drew |
| `test/browser/` | Two people on one board, with a small stand-in for Office (`office.ts`) |

> Note: it was called Whiteboard. Its id, its prefix and the key of its app keep that name, because boards hold them.

## Work on it

1. Run `npm install`, then `npm test`.
   Check: the tests pass, and `apps/whiteboard/index.html` is written.
2. Run `npx playwright install chromium webkit`, once, then `npm run test:browser`.
   Check: every test passes, in both browsers.
3. In a test organization of an Office, remove **Diagram** in **Organization › Extensions**. Then run `npm run dev`, give the address of that Office, and select **Allow** in the browser.
   Check: Diagram is installed from your copy. Ctrl+C removes it.

> Note: `dev`, `check`, `pack` and `submit` need a version of `office-ext` after 0.1.0, which does not know what an app keeps for a team, and refuses the prefix `ctoup_` in `dev`, and the app key `whiteboard`, older than prefixes.

## Release a version

1. Raise `version` in `extension.json`, `package.json` and `apps/whiteboard/manifest.json`. The last one has a number of its own.
2. When a board holds something new, add `test/made-with-<version>.json`, its picture and its test. Never edit an older one.
3. Keep the starters `blank`, `retro`, `brainstorm` and `swot`: meetings name them.
4. Push. Check: the tests pass on GitHub.
5. Run `npm run submit`, with the provider's key in `OFFICE_PROVIDER_KEY`.
   Check: it prints `Submitted:`. Once published, each organization gets it as an update.

## What is drawn by others

| What | License |
| --- | --- |
| The ready-made shapes (`panel/src/shapes.ts`) | Drawn for this project: AGPLv3, as the rest |
| The icons of the buttons (`panel/src/icons.ts`) | [Lucide](https://lucide.dev/license), ISC |
| `vendor/office-app-sdk-0.1.0.tgz` | MIT. Newer than what npm has: `app.team()` keeps a team's shapes |

Nothing is loaded from the network. A shape of another set may be added here when its license allows use in a product, with a line above.

## License

AGPLv3: see [LICENSE](LICENSE). Copyright (C) 2026 CTO UP.
