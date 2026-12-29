# Architecture

GifMaker is built from modules wired in one composition root. The general rules are in `Docs/Standard/Core/03-Design.md`; this file holds this project's instance of them.

Built so far: EPIC-002, EPIC-003 and EPIC-004, which together are version one.

## The stack

- Electron and plain JavaScript (ES modules), with no interface framework and no build step. Electron is the only npm package.
- Two command-line tools do the video work, installed with Homebrew: `ffmpeg` (with `ffprobe`) cuts, crops, scales and makes MP4; `gifski` builds the GIF.
- The app looks for the tools at start. When one is missing it names it and shows the install command.

## Processes

Electron runs one main process and one page process per window.

- **The main process holds all state.** Both windows show the same project, so one owner keeps them in step.
- **Windows** draw what they are sent and send back what the user did. They have no file access.
- A window sends an **intent** (`trimClip`, `selectClip`). The main process applies it and sends a new **sheet**, plain data ready to draw, to each window it concerns.
- While a square or bar is dragged, the window draws it at once and sends intents at most once per frame.

```mermaid
flowchart LR
  Main[Main window] -- intent --> Bridge
  Preview[Preview window] -- intent --> Bridge
  Bridge --> Workspace
  Workspace -- sheet --> Bridge
  Bridge --> Main
  Bridge --> Preview
  Workspace -- through ports --> Adapters
  Adapters --> Tools[ffmpeg, gifski]
  Adapters --> Disk[(Data, cache, Downloads)]
```

## Layers

| Tier | Folder | Modules | May reference | Never references |
|---|---|---|---|---|
| Domain | `src/domain/` | `geometry`, `recording`, `destinations`, `clips`, `squares`, `fit`, `export`, `results`, `projects`, `workspace` | Lower domain modules only | Electron, `node:` built-ins, the interface, adapters |
| Adapters | `src/adapters/` | `media`, `store`, `output` | The domain's public entries, `node:` built-ins | Electron, the interface, the shell, each other |
| Shell | `src/shell/` | `bridge`, `windows`, `recordingProtocol`, `folders` | Electron, `node:` built-ins, the workspace's public entry | Adapters, the interface's internals |
| Interface | `src/ui/` | `main`, `preview`, `components`, `gallery`, `styles`, `words.js` | Its own folder, browser APIs, the domain's `geometry` | Everything else in `src/`: it reaches the app only through the bridge the preload script gives it |
| Composition root | `src/main.js` | | Everything except `src/ui/` | |

Domain order, low to high: geometry → recording → destinations → clips → squares → fit → export → results → projects → workspace. A module may use any module before it.

## How the boundaries are enforced

`test/boundaries.test.js` reads every `import` under `src/` and fails on:

- a tier or domain module the tables above forbid, `node:` built-ins included;
- an import that reaches past a module's `index.js`;
- an exported `let`, or an exported object made with `new` (shared mutable state);
- a file over 300 lines without its own entry that names its split.

It has its own test, which feeds it a forbidden import and expects a failure.

## Modules

| Module | Job | Public surface | Given by the root |
|---|---|---|---|
| `geometry` | Rectangles as shares of the picture: move, resize, lock or keep proportions, set a ratio or a size in pixels, the ready-made shapes, convert to even pixel sizes | Pure functions, `shapes` | |
| `recording` | A recording's facts: path, width, height, length, frame rate, whether it has sound | `Recording` | |
| `destinations` | The table of sites and the check of a file or clip against a row | `destinations`, `checkAgainst` | |
| `clips` | The clips of a project: add, rename, trim, move, delete, choose destinations, widths, qualities, the shape and the loop | `ClipList`, `playedSeconds` | |
| `squares` | Games, their saved squares and the game used last | `SquareLibrary` | A `GameStore` |
| `fit` | The quality ladder and the search over it | `FitSearch`, `ladder` | An `Encoder` |
| `export` | Which files to make, their names, and the queue that makes them | `ExportRun`, `StillRun` for one PNG | `FitSearch`, an `Output`; `StillRun` takes the `Encoder` itself |
| `results` | The real files of the clips, made in the background, their sizes, and when they are out of date | `Results` | An `Encoder` |
| `projects` | The saved projects: make, list, rename, delete, point at a moved recording, and check what is read | `ProjectLibrary` | A `Store` |
| `workspace` | The facade: every intent, the open project, the sheets, and events | `Workspace` | The `Encoder`, the `Output`, the `ProjectLibrary`, the `SquareLibrary`, the names of missing tools. It makes its own parts: `Exporting` runs an export, `Sources` reads the next project and its recording, `Saving` writes the open one, `Shelf` lists them all, and `Games` handles the game and its saved squares |
| `media` | Reads a recording's facts, makes GIF, MP4 and PNG files, runs and stops the tools | `MediaTools` | Tool paths, the cache folder, a function that starts a process |
| `store` | Projects as JSON files, one each, the games in one file and the main window's area sizes in another, written whole or not at all | `JsonStore`, `GamesFile`, `PanesFile` | The data folder |
| `output` | Says which files are already in Downloads, and puts a finished one there under a free name or over the old one | `DownloadsOutput` | The Downloads folder |
| `bridge` | Checks each message from a window and passes it to the workspace; sends sheets back | `Bridge` | `Workspace`, `windows` |
| `windows` | Opens the main and preview windows, the preview in the clip's shape, and keeps their pages in place. Keeps the sizes the main window's areas were dragged to, and sends them with its sheet. Remembering the windows' own sizes comes with a later epic | `Windows` | A `PaneStore` |
| `folders` | Picks the data, cache and Downloads folders, moved by `GIFMAKER_HOME` | `chooseFolders` | |
| `recordingProtocol` | Serves the open recording to the pages, in ranges so seeking works. Serves results the same way | `RecordingProtocol` | Functions from an id to the open recording's path and to a result's file |

`windows` reaches the disk through `PaneStore`: `load`, `save`.

The domain reaches the outside through four interfaces. Each is defined in the lowest module that uses it, and tests pass fakes for them:

- `Encoder`, in `fit`: `probe(path)`, `encode(job, signal)`. A job with `background` runs at low priority
- `Output`, in `export`: `taken(folder, names)`, `place(file, folder, name, { overwrite })`
- `Store`, in `projects`: `listProjects`, `loadProject`, `saveProject`, `removeProject`
- `GameStore`, in `squares`: `load`, `save`

## Class diagram

```mermaid
classDiagram
  class Workspace {
    +open(path)
    +apply(intent)
    +startExport(choice)
    +cancelExport()
    +onChange(listener)
    +mainSheet()
    +previewSheet()
    +recordingPath(id)
    +resultFor(id)
    +stopBackground()
    +flush()
  }
  class Recording {
    +path
    +width
    +height
    +seconds
    +framesPerSecond
    +hasSound
  }
  class ClipList {
    +clips()
    +add(name, square, start)
    +rename(id, name)
    +move(id, start)
    +trim(id, start, end)
    +reshape(id, square)
    +duplicate(id)
    +remove(id)
    +setTargets(id, targets)
    +include(id, included)
    +setWidth(id, destination, width)
    +setLoop(id, loop)
    +setQuality(id, destination, quality)
    +setShape(id, shape)
    +restore(clips)
  }
  class Clip {
    +id
    +name
    +square
    +start
    +end
    +targets
    +loop
    +shape
    +included
  }
  class SquareLibrary {
    +load()
    +games()
    +lastGame()
    +useGame(name)
    +squares(game)
    +save(game, name, square, shape)
    +remove(game, id)
  }
  class ProjectLibrary {
    +list()
    +create(recording)
    +latestFor(path)
    +relink(from, to)
    +open(id)
    +save(project)
    +rename(id, name)
    +remove(id)
  }
  class OpenProject {
    +edit(intent)
    +facts()
    +exportRun(tools)
    +stillRun(tools)
    +listRun(run)
    +exportRows()
    +data()
  }
  class Sources {
    +latest(path)
    +saved(id)
    +another(id, open)
    +moved(id, path)
  }
  class Exporting {
    +running
    +facts(open)
    +start(open, choice)
    +still(open, choice)
    +cancel()
    +refuseWhileRunning()
  }
  class Saving {
    +touch()
    +flush()
    +settle()
    +discard()
  }
  class Shelf {
    +projects()
    +refresh()
  }
  class Results {
    +want(recording, clips, selected)
    +hold()
    +release()
    +clear()
    +of(clip, target)
    +file(id)
  }
  class GameStore {
    <<interface>>
    +load()
    +save(games)
  }
  class Games {
    +adopt(open)
    +apply(open, intent)
    +facts(gameId)
    +settled()
  }
  class PaneSizes {
    +load()
    +sizes()
    +keep(sizes)
    +settled()
  }
  class PaneStore {
    <<interface>>
    +load()
    +save(sizes)
  }
  class FitSearch {
    +run(recording, clip, target, signal)
  }
  class ExportRun {
    +countTaken()
    +start(choice)
    +cancel()
    +rows()
  }
  class StillRun {
    +start()
    +cancel()
    +rows()
  }
  class Encoder {
    <<interface>>
    +probe(path)
    +encode(job, signal)
  }
  class Store {
    <<interface>>
    +listProjects()
    +loadProject(id)
    +saveProject(project)
    +removeProject(id)
  }
  class Output {
    <<interface>>
    +taken(folder, names)
    +place(file, folder, name, choice)
  }
  Workspace --> OpenProject
  Workspace --> Saving
  Workspace --> Shelf
  Workspace --> Sources
  Workspace --> Exporting
  OpenProject --> Recording
  OpenProject --> ClipList
  OpenProject --> ExportRun
  Saving --> ProjectLibrary
  Shelf --> ProjectLibrary
  Workspace --> Games
  Games --> SquareLibrary
  Games --> OpenProject
  Workspace --> Results
  Results --> FitSearch
  SquareLibrary --> GameStore
  GamesFile ..|> GameStore
  Windows *-- PaneSizes
  PaneSizes --> PaneStore
  PanesFile ..|> PaneStore
  Workspace --> ProjectLibrary
  ProjectLibrary --> Store
  Sources --> Encoder
  Sources --> ProjectLibrary
  Exporting --> OpenProject
  Exporting --> Saving
  Exporting --> ExportRun
  Exporting --> FitSearch
  Exporting --> StillRun
  OpenProject --> StillRun
  StillRun --> Encoder
  StillRun --> Output
  ClipList *-- Clip
  ExportRun --> FitSearch
  ExportRun --> Output
  FitSearch --> Encoder
  MediaTools ..|> Encoder
  JsonStore ..|> Store
  DownloadsOutput ..|> Output
```

## How a file is made

1. `ExportRun` takes one clip and destination and asks `FitSearch` for a file.
2. `FitSearch` picks the middle step of the ladder and asks the `Encoder` for a file at it.
3. For a GIF, `media` runs `ffmpeg` (cut, crop, even frame rate, scale), then `gifski`. For an MP4 it runs `ffmpeg` alone, with the clip's sound when its tick is on.
4. `FitSearch` checks the size. For a GIF it moves up or down the ladder. For an MP4 it asks for one two-pass encode at the bitrate that fits, and one more slightly lower if that misses. It keeps the best file that fits, or reports that none did.
5. `Output` places the file in Downloads. Before the first file, `Exporting` asks `Output` which names are taken; with any taken it makes nothing, and the sheet carries a question until the answer comes back as a new `startExport`.

A PNG has no limit to fit, so `StillRun` asks the `Encoder` once and hands the file to `Output`. The frame is the last one at or before the slider's time, as the video element shows it; a plain seek in `ffmpeg` gives the next one, which can be far off in a recording with skipped frames.

A finished file is kept in the cache under a key made from the recording's path, size and change date, the clip, the destination and the settings. The Result view and Export use the same key, so neither repeats the other's work.

One file is encoded at a time, since the tools already use every core. Export goes before the results made in the background.

## Safety

- Windows run with `contextIsolation` and `sandbox` on and `nodeIntegration` off. The preload script exposes two functions: send an intent, listen for sheets.
- The bridge knows a fixed list of intents and refuses any other, or one whose values have the wrong type.
- `recordingProtocol` serves only the open recording and the results of its clips, by an id. A page cannot ask for a path.
- Tools are started with a list of arguments, never a shell command line, so a file name cannot run anything.
- No module outside `store`, `output` and `media`'s cache writes to disk. None opens a network connection.

## Patterns used

- **Facade**: `Workspace`, the one thing the shell calls.
- **Adapter**: `MediaTools`, `JsonStore`, `GamesFile`, `PanesFile`, `DownloadsOutput`.
- **Observer**: the workspace's change events.

Destinations and ladder steps differ only in numbers, so they are table rows and not classes.

## Known hubs

`Workspace` takes a piece of every feature. Export runs live in `Exporting` and reading the next project in `Sources`, both inside the module, since T-003.17. The background work lives in `results`, a module of its own, and saved squares in `Games`. The facade stands at 294 lines, so the next feature starts by moving the switch between projects (`#switchTo` and what calls it) into a class of its own.

## Departures

Places where the code leaves this architecture on purpose, each decided by Tabu at an epic's close audit (`Docs/Standard/Core/01-Tasks.md`, Closing an epic).

| Where | What | Why | Until |
|---|---|---|---|

## Design hooks

| Hook | Why the later iteration needs it |
|---|---|
| A `version` number in every saved file | Text on clips will add fields, and old projects must still open |
| An encode job is one plain object | Text and added sound clips become more fields that `media` reads |
