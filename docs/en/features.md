# SPlayer-Next v1.2.1 launch features

> MiaowCham Fork Edition · Release in preparation

This first release focuses on choosing lyrics, following a song on screen and planning what plays next. These features build on [SPlayer-Dev/SPlayer-Next](https://github.com/SPlayer-Dev/SPlayer-Next).

### 🗂️ Lyric management

- **Search across sources** — Compare NCM, QM, KG, AM TTML and AMLL results by title, artist and duration. Import files or connect a local lyric library.
- **Confirm and pin** — Confirm several versions and let source priority decide among them, or pin one version to always use it.
- **Independent preview** — Seek by line and try different text sizes and pronunciation spacing without changing playback preferences. Adjust timing by lyric version and output device separately.
- **Library tools** — Manage cached and imported lyrics, choose cover art and mark instrumental tracks. Imported LRCN v2.x files are saved as v3.0. Scan existing files manually and review any conversion failures.

### 🎼 Two lyric engines

- **Pronunciation** — Both the default engine and AMLL support timed pronunciation, larger pronunciation text and original or forced spacing. Choose preferred Chinese translations and optionally filter Chinese pronunciation (Beta).
- **Duets and backing vocals** — Position lines by singer and distinguish backing vocals. Highlight two or three lines at once, keeping the second line readable when space is tight.
- **Credits** — See lyric contributors and labels for automatically created translations and pronunciations when indicated by the source. Copy the current line or inspect the source file.

### 🎨 Full-screen player

- **AM and SPAM layouts** — Redesigned controls and track details, shared cover transitions, cover scaling on pause and a glow when adding a favorite.
- **Background and blending** — Pair an AM-style animated background with blended lyrics and controls. Adjust foreground intensity in Plus Lighter mode.
- **Quick controls** — Change available audio quality, adjust lyrics and open the queue directly from the player.

### 🔁 Playback and queue

- **Queue sections** — See history, manually queued tracks and upcoming songs in the player and floating queue. Sequential playback stops at the last track. Customize the previous-track button.
- **Transitions** — Enable automatic transitions in settings and download the model to switch between crossfade and smart mixing from the queue.

### ⚙️ Settings and releases

- **Grouped settings** — Expand related options, change the download folder even when downloads are disabled, and toggle the sidebar or theme.
- **Update channels** — Check fork releases, CI prereleases and upstream releases separately. The updater compares publication timestamps and displays release notes.
