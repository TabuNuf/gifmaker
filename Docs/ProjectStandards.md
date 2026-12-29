# Project standards

This project's own rules. `Docs/Standard/` is a copy of ClaudeStandards and is never edited here. What this project adds to it, or does differently, is written in this file. Where the two differ, this file wins for this project, and the rule it replaces has a row in `Docs/Standard/Deviations.md`.
Why: a standard changed from inside each project slides, because every project sees it from its own context.

- Every rule has its why on the next line, under a heading for its subject.
- Nothing here is pushed to ClaudeStandards. A rule another project would need too is named to the designer, who decides whether it is written into the standard there. A rule that was is deleted here at the pull that brings it.
- A new rule gets a line in the Changelog at the end.

## Stack

- Plain JavaScript with ES modules, no interface framework and no build step. Electron is the only npm package; another needs Tabu's yes.
  Why: two windows and one user do not need a framework, and every package is one more thing to update.
- `ffmpeg` and `gifski` come from Homebrew and are found at start. They are not copied into the app.
  Why: GifMaker runs only on Tabu's Mac. `gifski` is AGPL, so sharing the app with others means reading its licence first.

## Boundaries

- One folder per tier under `src/`, held by `test/boundaries.test.js` as `Docs/Architecture.md` describes. The composition root is `src/main.js`.
  Why: a test needs no linter set-up and runs in milliseconds.
- The main process holds all state. A window keeps only what a drag in progress needs.
  Why: the main and preview windows show the same clip, and two owners would drift apart.

## Tests

- The runner is Node's own (`node --test`), with no packages. The scripts are named in `package.json`:

  | Category | Command | What runs |
  |---|---|---|
  | Build | `npm run check` | A syntax check of every file under `src/` and `test/` |
  | Development | `npm test` | Domain, adapters against a fake process, boundaries, styles |
  | Audit | `npm run test:audit` | Development, then whole flows with the real tools on a short made-up video |
  | Performance | `npm run test:performance` | Encode times, quality ladder sizes |

  Why: Development has to stay under 2 minutes, and real encodes would fill it.
- Test videos are made by `ffmpeg` when the test runs. No recording is committed.
  Why: recordings are large, and git keeps them forever.
- The data, cache and Downloads folders can be pointed elsewhere with one setting, `GIFMAKER_HOME`. Tests and hand checks always set it.
  Why: a check must never touch Tabu's real projects or fill Downloads.

- A change to a screen is checked by driving the real app with `test/support/runningApp.js`, on a scratch home, with a screenshot at the smallest and a large size.
  Why: it drops files, draws and types as a person does, and it needs no test code inside the app.

## Saved files

- A saved file is written whole under a temporary name and then renamed. One that cannot be read, or that a newer version wrote, is left where it is and never replaced or deleted.
  Why: the clips are Tabu's work, and a half-written file or an older app would lose them without a word.
- What is read from a saved file goes through the same rules as new input before it is used. A bad clip is dropped, never the whole project.
  Why: a file can be edited, cut short or come from an earlier version.

## Encoding

- Every encode starts from the recording, never from an earlier result.
  Why: each lossy pass over a compressed GIF adds damage that the next one cannot remove.
- A site's limits live only in the `destinations` table, each row with its source and the date it was checked.
  Why: sites change their limits, and a number repeated in code would be missed.
- A new compression stage or setting goes in only after a measurement of size against picture similarity (`ssim`).
  Why: `gifsicle` after `gifski` looked like an obvious win on paper and made files larger.
- A size is shown only when it was measured on the real file, never guessed from samples.
  Why: on six clips of Tabu's gameplay, estimates from short samples missed by up to several times, while the whole file took seconds.
- A recording's frame rate is the grid its frames stand on (`r_frame_rate`), not their average.
  Why: Bandicam leaves out still frames, and a 60 frames per second recording read as 14 made uneven MP4s.
- A change to the quality ladder is judged on real gameplay, by looking at the result and its size.
  Why: made-up test videos compress very differently from a game.

## Screens and gallery

- The main window is checked at 1000×650, 1280×800, 1920×1080 and 2560×1440.
  Why: these are the smallest size and the usual desktop sizes named in the design doc.
- The component gallery is a page of the app, opened with `npm run gallery`.
  Why: components are seen in the same browser engine and styles the app uses.

## Release

- `npm run app` builds `dist/GifMaker.app` from the code as it is. It is run again when an epic closes.
  Why: the app holds a copy of the code, so an old build goes on without the changes.
- GifMaker is not marketed, so it has no `Docs/Marketing/` and no release kit.
  Why: Tabu is its only user.

## Changelog

- 2026-12-29: measured sizes, the frame rate of recordings with skipped frames, and building the app, from EPIC-004.
- 2026-12-29: file created.
- 2026-12-29: saved files, from EPIC-003.
- 2026-12-29: screens checked by driving the real app; compression measured before it goes in, from EPIC-002.
- 2026-12-29: `gifsicle` dropped, since it lost more picture than `gifski`'s own quality setting for the same size.
- 2026-12-29: stack, boundaries, tests, encoding, screens and release, from the interview and the first architecture.
