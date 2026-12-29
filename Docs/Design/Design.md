# GifMaker: Design

In short: a Mac app that turns one gameplay recording into every GIF and MP4 a release needs, each cut, cropped and compressed to fit the site it goes to.
Now testing: can one recording become all of a release's GIFs without redoing any of them?

2026-12-29 · Tabu

What the app is now. The source of truth for what gets built. When code and this document disagree, one of them changes in the same commit and the Changelog says which.

Lines marked *(assumed)* were not said in the interview. They are starting decisions, and Tabu can change any of them.

## Purpose

Tabu records gameplay as MP4 and needs short clips from it for Steam, itch.io, social media, Reddit and release notes. Today that means uploading to random websites, getting a file of the wrong size or quality, and doing it again.

GifMaker does the whole path on this Mac: drop in a recording, mark the parts worth showing, press Export once, and find finished files in Downloads.

**Version one is finished when** Tabu drops in one recording, exports all its GIFs without redoing any, and can add the files straight to posts.

Left out for now:

- Text on top of a clip. Planned for after version one.
- Making sound clips and adding them to a clip. Planned for after version one.
- A square that moves or zooms during a clip. *(assumed)*
- Joining several time ranges into one GIF. A clip is one continuous range. *(assumed)*
- Recording the screen, uploading or posting, and other users or computers.
- Undo. *(assumed)*

## Users and their jobs

One user, Tabu, on this Mac. The job is to go from a recording to a set of post-ready files in one sitting. Done means every file fits its site the first time.

## Words

| Word | Meaning |
|---|---|
| Recording | The MP4 dropped into the app. Never changed |
| Square | A rectangle on the video: the part of the picture a clip shows. Any proportions |
| Clip | A name, a square, a start and an end, and one or more destinations |
| Saved square | A named square kept for a game and reused on its other recordings |
| Destination | A place a file goes, with its shape, width, formats and size limit |
| Project | A name, one recording, its game and its clips, saved by the app. A recording can have several projects |
| Loop | How a clip repeats: how many times it plays, and whether it goes forward only or back and forth |

## Platforms and screens

| Screen | Orientation | Full screen, windowed or both |
|---|---|---|
| Tabu's Mac (macOS on Apple silicon), main window | Landscape | Windowed, resizable, 1000×650 at the smallest *(assumed)* |
| The same Mac, preview window | Follows the clip's shape | Windowed, resizable, 320×240 at the smallest *(assumed)* |

The main window is checked at 1000×650, 1280×800, 1920×1080 and 2560×1440. When it grows, the video takes the extra room; when it shrinks, the timeline scrolls and nothing is cut off.

**Lines that can be dragged.** The line beside the side panel, the one above the timeline and the one above the export list are dragged to share the window out. A double click on one puts its area back at the usual size. The arrow keys move a line reached with Tab. The sizes are kept for the next start, the same for every project. No area can be dragged away: the side panel keeps 280 pixels, the video column 520, the timeline two rows, the clip panel 120 and the export list 80. *(starting values)* A smaller window squeezes the areas and gives them their sizes back when it grows.

## Opening a recording

- Drop an MP4 on the window, or choose one with Open. Any other file is refused with a line that says why.
- A new project belongs to the game used last, and nothing is asked. The game is changed, or a new one named, in the Squares menu.
- Opening a recording that already has projects opens the one changed last. *(assumed)*
- If a recording has moved since last time, the app asks where it is and keeps the clips.
- The recording is only ever read, never written, moved or deleted. *(assumed)*

## Projects

- Every project is saved by itself as it changes. There is no Save button. A name still being typed when the app closes is kept.
- The Projects page lists them all, the one changed last first: name, recording, number of clips, and when it was changed. The app starts on it, and Projects in the top bar goes back to it.
- Opening one brings back its clips with their squares, times, destinations, widths, qualities and loops, its game, and the list of its last export, so everything can be changed and exported again.
- **New project from this recording** starts an empty project on the same recording, so one recording serves several jobs.
- A project starts with the recording's name, with a number after it when that is taken. It can be renamed and deleted. Deleting asks first.
- While an export runs, the open project stays open.

## The app

- GifMaker is a Mac app with its own icon, opened with a double click. `npm run app` builds it from the code; it needs `ffmpeg` and `gifski` from Homebrew.
- Only one GifMaker runs at a time. Opening it again brings the window forward.

## Finding the moment

- The video fills the main area, with a slider under it that scrubs back and forth. The picture follows the slider while it is dragged.
- Space plays and pauses. Left and right arrows step one frame, with Shift one second. I and O set the start and end of the selected clip at the slider's position. *(assumed)*

## Squares

- Drag on the video to draw a square, then give it a name. That creates a clip starting at the slider's position, 5 seconds long, or shorter at the end of the recording. *(5 seconds is a starting value)*
- New clip makes the next drag draw a square, even on top of the selected one, which may cover the whole picture.
- A square can be moved and resized by its edges and corners. It stays inside the picture and is at least 64×64 recording pixels. Holding Shift while resizing a free square keeps the proportions it had when the drag began; pressing or letting go of Shift counts at once.
- **The Squares menu**, beside New clip, holds the ready-made shapes, the project's game and the squares saved for it.
- **Saved squares, per game.** "Save square" in the clip panel keeps the clip's square under the clip's name; the same name again replaces it. It then appears in the menu for every recording of that game, and choosing it adds a clip. A saved square can be deleted there. Saving with no game yet asks for the game's name first. Positions are kept as shares of the picture, so they fit a recording at another resolution.
- Changing a clip's square never changes the saved one, or the reverse.
- **Ready-made shapes.** Landscape 16:9, square 1:1, portrait 4:5, vertical 9:16 and the itch.io cover (630×500). Choosing one in the Squares menu adds a clip with a square locked to those proportions, as large as fits, in the middle. The clip panel's Shape list locks the selected clip's square around its middle, as large as it was where there is room, so trying shapes does not wear it down. The shapes its ticked destinations offer stand first, and Free unlocks it. A locked square can be moved and resized but keeps its proportions.
- **Ratio and pixels of a free square.** While the shape is Free, the clip panel shows the square's ratio and its width and height in recording pixels, and all three can be typed. A typed ratio, like 16:10, keeps the width where there is room and sets the height. Typed pixels are rounded to even numbers, and the ratio follows. A ratio with no simple name shows as decimals, like 1.85:1. The square stays free, so dragging it afterwards changes all three.

## Timeline

- The timeline has one named bar per clip, each on its own row, under a heading that counts the clips. Clips may overlap in time.
- **Zoom.** It starts by showing the whole recording and zooms in until 2 seconds fill it *(starting value)*. Pinch, or Cmd with the wheel, zooms around the pointer; the plus and minus buttons zoom around the playhead. Whole shows the full recording, and Clip fits the selected clip with room on both sides.
- Scrolling sideways, or dragging empty space under the ruler, moves along a zoomed timeline. A click there places the playhead, and dragging the ruler moves the playhead. With Cmd held or the right button, a drag anywhere on the timeline, the ruler included, moves along it. The slider under the video always covers the whole recording.
- While the video plays or is stepped, the timeline follows the playhead. It stays still while something is dragged.
- When a new clip's bar would be under 60 pixels wide, the timeline zooms to that clip. *(starting value)*
- Drag a bar to move the clip, or drag its ends to change when it starts and stops. The length shows in seconds.
- The shortest clip is 0.5 seconds. A destination's longest length is a warning on the bar, not a block.
- Clicking a bar selects the clip and shows its square on the video. The play button on its row opens it in the preview window.
- A clip can be renamed, duplicated and deleted.

## Loop

Each clip has its own loop, set in the clip panel:

- **Plays:** forever (the default), once, or 2, 3 or 5 times. *(the counts are assumed)*
- **Direction:** forward (the default), or back and forth, where the clip plays to its end and then backwards to its start.
- A GIF carries both. An MP4 carries back and forth, but no count: the site or player decides whether it repeats, and the panel says so.
- Back and forth doubles the playing time, and every limit is checked against the doubled time.
- Back and forth takes clips up to 15 seconds, since the whole clip is held in memory to turn it around. A longer one gets a warning and its files are not made. *(starting value)*
- A back and forth MP4 has no sound, since the sound would run backwards. *(assumed)*

## Preview window

- A second window that plays the selected clip as its loop says, showing only its square. The play button on the clip's row, or in the clip panel, opens it. It follows the selection while it is open.
- It opens in the clip's shape, between 320×240 and 960×720 *(starting values)*, and never larger than the clip's own pixels unless it would be under the least.
- Play again starts a clip that has played its last time. The play button that opened it does too, and also starts one that was paused. Space pauses and goes on.
- It has two views:
  - **Live** (the default): the recording cropped, updated as the square or the times change. It shows framing and timing, not compression.
  - **Result**: the real encoded file for one chosen destination, with its exact size. This is what will be exported. A list under the picture holds Live and every ticked file; one still in the making says so and shows when it is ready. A by-hand quality over the limit is shown too, marked as over.
- Changing the clip makes the result out of date. The window goes back to Live until it is chosen again.

## Destinations

A clip can have several destinations, and each makes its own file. Tabu picks GIF, MP4 or both per destination, where the site takes both. GIF is preselected, except where the table says MP4 first.

- **Added one by one.** A new clip has none, and the clip panel shows only the ones it has. The Add destination list under them holds the rest. Adding one ticks its preselected format.
- **Remove** takes a destination off the clip, with its width and quality. The last ticked format cannot be unticked, so a destination on a clip always makes a file. No question is asked, since adding it again takes a moment.

| Destination | Shape | Width | Limit per file | Other limits | Formats | Source |
|---|---|---|---|---|---|---|
| Steam store page, About This | Free, 16:9 offered | 1170 | 5 MB | 12 s; 15 MB for all screenshots and GIFs on the page | GIF, MP4 | [Steam: assets](https://partner.steamgames.com/doc/store/page/assets), [Steam: description](https://partner.steamgames.com/doc/store/page/description) |
| Steam event or announcement | Free, 16:9 offered | 800 | 5 MB *(assumed, none stated)* | | GIF | [Steam: events](https://partner.steamgames.com/doc/marketing/event_tools) |
| itch.io cover | 630×500 only | 630 | 3 MB *(second-hand)* | A square of another shape gets a warning and no file | GIF | Image guides and itch.io forum posts |
| itch.io page | Free | 960 *(assumed)* | 3 MB *(second-hand)* | | GIF | As above |
| X | Free | 1280 | 15 MB for GIF | GIF: 1280×1080, 350 frames, 300 million pixels over all frames | GIF, MP4 | [X: media](https://docs.x.com/x-api/media/quickstart/best-practices) |
| Bluesky | Free, 16:9 offered | 1280 *(assumed)* | 20 MB, our own cap; Bluesky takes 300 MB | 10 minutes | MP4 first, GIF | [Bluesky's app code](https://github.com/bluesky-social/social-app/blob/main/src/lib/constants.ts) |
| Mastodon | Free, 16:9 offered | 1280 | 16 MB | GIF: 1280×720 pixels in all (921,600) per frame. Servers can set their own limits | MP4 first, GIF | [Mastodon: posting](https://docs.joinmastodon.org/user/posting/) |
| Instagram Reel | 9:16 offered | 1080 | 50 MB, our own cap; Instagram takes 300 MB | 3 s at the shortest; 23 to 60 frames per second | MP4 only | [Instagram: media](https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/media) |
| Facebook | Free, 4:5 offered | 1080 *(assumed)* | 10 MB for GIF *(second-hand)*; 50 MB for MP4, our own cap | | MP4 first, GIF | [Third-party guide](https://www.ayrshare.com/docs/media-guidelines/facebook-pages) |
| Reddit | Free | 1080 *(assumed)* | 20 MB *(second-hand)* | | GIF, MP4 | Third-party guides, which disagree |
| Anywhere | Free | 800, editable | 10 MB, editable *(assumed)* | | GIF, MP4 | None: for release notes and other sites |

Checked on 2026-12-29. Sites change these, so they are rows in one table with the date they were checked.

- **MP4 first** marks the networks where GIF gains nothing: Bluesky takes a GIF as a video upload, Mastodon turns it into a soundless MP4, and Instagram refuses it. An MP4 of the same size looks better.
- **Our own cap** keeps an upload small where the site would take a very large file. *(starting values)*
- An MP4 keeps the recording's frame rate, up to 60. *(assumed)* Bandicam leaves out frames where nothing moves, so the rate is the grid its frames stand on (60), not their average (14 on Tabu's first recording).
- 1 MB counts as 1,000,000 bytes, the stricter reading.
- The app aims for 95% of a limit. *(starting value)*
- A file is scaled down until it is inside every size limit in the table: width, height and pixels per frame. An MP4 is also at most 1920 pixels high. *(assumed)*
- A file is never made larger than its square in the recording. When the square has fewer pixels than the destination's width, the file keeps the square's width and the app says so.
- The Steam store page shows a running total of its files against the 15 MB, since Valve counts the whole page. It counts every ticked Steam store file of the clips that are exported, says how many are not ready yet, and reminds that screenshots count too. Over the total is a warning, not a block.

## Size and quality

Two controls per clip and destination: **width**, starting at the destination's, and **quality**, starting at Automatic.

**Width.** One width per destination, used by its GIF and its MP4. It is typed in pixels or set to 75%, 50% or 25% of the full size, and Full goes back. The height follows the square. The panel shows the size the file gets, such as 524×132. The least is 64 pixels, and more than the destination's width or the square's is brought down to it. Automatic quality may still go under the chosen width to fit the limit.

**The real size.** The app makes the real files while Tabu works, and shows each one's exact size beside its limit ("3.2 of 5 MB").

- It starts half a second after the last change *(starting value)*, with the selected clip's ticked files, then the Steam store files of the other clips, which the page total needs. One file at a time, at low priority so the video keeps playing.
- A change that makes a file out of date stops the one in the making. A new clip name changes nothing.
- An export goes first: it stops the work in the background, which goes on when the export is done. An unchanged file is then ready and only has to be copied.
- Measured on Tabu's gameplay on 2026-12-29: a 10 second clip took 1 to 9 seconds to fit. An estimate from short samples was tried and dropped: it missed by up to several times the real size.
- The row shows what was chosen, such as "25 fps, quality 80".

**Automatic.** The app finds the best quality that fits. It has a fixed ladder of settings, best first, encodes the clip at one step, and moves up or down depending on whether the file fits. Halving the ladder each time takes at most 4 encodes.

| Step | Frames per second | Encoder quality | Width |
|---|---|---|---|
| 1 | 25 | 95 | 100% |
| 2 | 25 | 90 | 100% |
| 3 | 25 | 80 | 100% |
| 4 | 25 | 70 | 100% |
| 5 | 20 | 70 | 100% |
| 6 | 20 | 60 | 100% |
| 7 | 15 | 60 | 100% |
| 8 | 15 | 60 | 85% |
| 9 | 15 | 60 | 70% |
| 10 | 15 | 50 | 70% |
| 11 | 15 | 40 | 70% |
| 12 | 15 | 40 | 50% |

All values are starting values, to be tuned on Tabu's own recordings. The order is the design: colour detail goes first, then smoothness, then sharpness.

- **Every try starts again from the recording.** Compressing an already compressed GIF adds damage each time, so the passes repeat the whole encode with better settings and never stack on an earlier result.
- **A GIF is made in two stages:** cut, crop and scale from the recording; then build the GIF with colours chosen for each part of the clip, leaving out what barely changes between frames.
- **An MP4** is made at high quality first. If it is over the limit, it is made again in two passes: one measures the clip, the second spreads the allowed size over it. The first is judged by quality, the second by size, so a file is made at most 3 times. It counts as not fitting when the picture would get less than 500 kbit per second. *(starting value)*
- **Sound.** An MP4 keeps the recording's sound, cut to the clip, and each file has a Sound tick. It starts on for X, Bluesky, Instagram, Facebook, Reddit and Anywhere, and off for the Steam store page and Mastodon, where a silent clip loops like a GIF. *(the starting ticks are assumed)* A GIF cannot hold sound, and a recording without sound has no tick.
- **When the last step does not fit**, the app says so on the clip before export and offers what would help: a shorter clip, a smaller width, or MP4 where the site takes it. It never exports a file over the limit without saying so.
- **Quality by hand.** A GIF's quality list holds Automatic and the 12 steps. A chosen step is made as it is, and the exact size shows whether it fits; over the limit it is not exported. An MP4 is always Automatic, since it already starts at high quality. *(assumed)*

## Export

- One Export button makes every file of every clip. Each clip can be left out with a tick box, "Include in Export".
- **One clip on its own.** "Export clip" in the clip panel makes only the selected clip's files, whether or not it is ticked for the full export. It waits while another export runs, and its files take the place of the last export in the list.
- **One destination on its own.** Each destination with a ticked file has an Export button beside its ticks. It makes only the selected clip's files for that site, by the same rules as Export clip.
- **A PNG at the slider.** "Export PNG" in the clip panel saves the frame the video shows at the slider's position, cut to the selected clip's square. It has the recording's own pixels, never scaled. The slider may stand outside the clip's start and end, and the clip needs no destination. The file is named `<clip>-<time>.png`, such as `Jump-0m12.34s.png`. A name that is taken gets a number, and nothing is asked. It waits while another export runs, and takes the place of the last export in the list.
- Files go to `Downloads/<project name>/`, named `<clip>-<destination>.gif` or `.mp4`. Two clips with the same name in one export are told apart by a number.
- **Files that are already there.** When an export would make files whose names are already in the folder, it asks once, before anything is made: overwrite them, skip them, or cancel. Skip makes only the missing files and lists the others as skipped. An old file is replaced only when its new one is finished, so a failed or cancelled export leaves it. A name counts, not what is in the file: an edited clip asks too.
- A list shows each file as waiting, working, done with its size, or failed with the reason. One failure does not stop the others.
- Export can be cancelled. Finished files stay, half-made ones are removed.
- A result already made for the preview is reused when nothing has changed.
- When it is done, "Show in Finder" opens the folder.

## Data

Everything stays on this Mac. The app sends nothing over the network. *(assumed)*

| What | Where | How long |
|---|---|---|
| Projects: the recording's path, game, clips | The app's data folder, one file per project | Until deleted in the app |
| Games and their saved squares | The app's data folder | Until deleted in the app |
| The window's dragged sizes | The app's data folder | Until dragged again |
| Results | The app's cache folder | Cleared when the app starts, and the oldest go first above 2 GB *(starting value)* |
| Exported files | `Downloads/<project name>/` | Tabu's to keep |

Changes save by themselves. Deleting a project never touches the recording or exported files. No personal data is stored.

## Open questions

- Does the Steam store page play an MP4's sound? The docs do not say. One test upload answers it.
- The itch.io, Reddit and Facebook GIF limits need one test upload each.

## Changelog

- 2026-12-29: a PNG of the clip's square can be exported at the slider's position, asked by Tabu.
- 2026-12-29: a clip's destinations are added one by one, in place of every site always being shown, asked by Tabu.
- 2026-12-29: the lines between the window's areas can be dragged, and the sizes are kept, asked by Tabu.
- 2026-12-29: one destination of a clip can be exported on its own, asked by Tabu.
- 2026-12-29: Shift keeps a free square's proportions while it is resized, asked by Tabu.
- 2026-12-29: exporting files that are already there asks to overwrite or skip them, in place of always adding a number, asked by Tabu.
- 2026-12-29: a clip can be exported on its own from the clip panel, asked by Tabu.
- 2026-12-29: a free square's ratio and pixels can be typed, and each follows the other, asked by Tabu.
- 2026-12-29: a zoomed timeline is pulled along by its empty space, and from anywhere with Cmd or the right button, from Tabu's first use of version one.
- 2026-12-29, EPIC-003: the preview window's opening size, play on a finished preview, and names still being typed when the app closes, from the audit of the whole flow.
- 2026-12-29: first version, from the interview with Tabu.
- 2026-12-29: Bluesky, Mastodon, Instagram and Facebook added as destinations, with MP4 first where the network turns a GIF into video; the ready-made shapes named.
- 2026-12-29, EPIC-002: MP4s keep the recording's sound, with a tick per file. Steam store clips can be GIF or MP4, with GIF preselected. Sound clips added to the later list.
- 2026-12-29, EPIC-003: from Tabu's first recorded session: the timeline zooms; projects are listed on their own page, and a recording can have several; each clip has a loop; the width control is spelled out; the preview opens from a play button instead of every click on a bar.
- 2026-12-29, EPIC-002: the ladder has 12 steps and no extra compression stage. Measured on two made-up clips, `gifsicle` after `gifski` lost more picture than `gifski`'s own quality setting for the same size, and without cutting colours it made the files larger.
- 2026-12-29, EPIC-004: exact sizes from real files made in the background replace the estimate, which missed by several times when measured; quality by hand is for GIFs; the game is set in the Squares menu and never asked; the itch.io cover, shapes, the Steam total and the Result view spelled out; GifMaker as an app; the frame rate of recordings with skipped frames.
