# Diagram

An extension of Office: draw together, in a meeting, on a card or in a notebook page. Tab adds the next step of a process, and one button tidies it up. It ships with Office, and it is made as anybody's extension is: a panel, no service.

| File | Holds |
| --- | --- |
| `extension.json` | What the extension is, and what a board holds |
| `panel/` | The panel, in Vue, on [`office-ext-sdk`](https://www.npmjs.com/package/office-ext-sdk): Undo, faces, pointers and the text written on the board are its own |
| `panel/src/images.ts` | The images of a board, read when they come into view. Office keeps them; the board has their ids |
| `apps/whiteboard/index.html` | The panel as Office takes it, which `npm run build` writes |
| `test/made-with-*` | A board made with that version of the panel, and the picture it drew |
| `test/browser/` | Two people on one board, with a small stand-in for Office (`office.ts`) |

> Note: it was called Whiteboard. Its id, its prefix and the key of its app keep that name, because boards hold them.

## Work on it

1. Run `make install`, then `make test`. `make` alone lists every command.
   Check: the tests pass, and `apps/whiteboard/index.html` is written.
2. Run `make test-browser`.
   Check: every test passes, in both browsers.
3. In a test organization of an Office, remove **Diagram** in **Organization › Extensions**. Then run `make dev OFFICE=<address>`, with the address of that Office, and select **Allow** in the browser.
   Check: Diagram is installed from your copy. Ctrl+C removes it.

> Note: `dev`, `check`, `pack` and `submit` need `office-ext` 0.1.2 or later, for a panel in `extension.json`.

> Note: it needs `office-ext-sdk` 0.5.0, and an Office that keeps images. When npm does not have a version yet: `make install PACKAGES=<folder of its .tgz>`.

> Note: to give the address once for all: `git config office.address <address>`. Without `make`, as on Windows, `package.json` has the same commands: `npm run dev`.

## Images

| What | Limit | Where |
| --- | --- | --- |
| An image given | 25 MB; Office keeps it at 1,600 pixels a side and 500 KB at most | Office |
| Images of a board | 100 | Office |
| Images added at once | 10 | `MAX_ADDED` |
| What an image shows | 200 characters | `maxText`, and Office by `extension.json` |

> Note: Office keeps none for a guest of a meeting, nor for a shape of the team: those are in the board itself, as `src`, in its 2 MB. So are those added before 1.15.0.

## Two people at once

| What | How |
| --- | --- |
| Text on the board | Written together, kept as it is typed; 500 characters, 2,000 for a text (`maxText`). Too long, it stays open and says it |
| Text in the outline | Kept when the person leaves the field: the last one wins |
| Undo | One's own changes only, and it leaves what somebody else changed since. A new element and its first words on the board are one step |
| More than 1,000 changes at once | One Undo for each 1,000 (`MAX_CHANGE_OPS`) |

## Release a version

1. Raise `version` in `extension.json` and `package.json`.
2. When a board holds something new, add `test/made-with-<version>.json`, its picture and its test. Never edit an older one.
3. Keep the starters `blank`, `retro`, `brainstorm` and `swot`: meetings name them.
4. Push. Check: the tests pass on GitHub.
5. Run `make submit OFFICE=<address of your Office>`, and paste the provider's key, or have it in `OFFICE_PROVIDER_KEY`.
   Check: it prints `Submitted:`. Once published, each organization gets it as an update.

## What is drawn by others

| What | License |
| --- | --- |
| The ready-made shapes (`panel/src/shapes.ts`) | Drawn for this project: AGPLv3, as the rest |
| The icons of the buttons (`panel/src/icons.ts`) | [Lucide](https://lucide.dev/license), ISC |

Nothing is loaded from the network. A shape of another set may be added here when its license allows use in a product, with a line above.

## License

AGPLv3: see [LICENSE](LICENSE). Copyright (C) 2026 CTO UP.
