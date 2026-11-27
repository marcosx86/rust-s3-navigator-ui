# `specs/02-youtube-grade-video-player.md` — YouTube-Grade Browser-Native Video Player

> **Status:** Planned next. (All backend video streaming, track inspection, WebVTT subtitle, and CMAF HLS endpoints are already implemented in [`../../rust-s3-navigator/specs/05-video-streaming-and-tracks.md`](../../rust-s3-navigator/specs/05-video-streaming-and-tracks.md); currently [`LightboxModal.tsx`](../src/features/gallery/LightboxModal.tsx) mounts a baseline native `<video controls>` bridge.)

## 1. Purpose & Owned Files

Specifies the custom video player in `rust-s3-navigator-ui`, built strictly around a real DOM HTML5 `<video>` element for full browser-native API and browser-extension compatibility while delivering YouTube-grade buffering optimizations, Stats for Nerds telemetry, advanced speed controls, segment A-B looping, and multi-stream selection inside the [`specs/01`](01-navigator-and-picasa-gallery.md) lightbox stage.

### Planned Files
- `src/features/player/VideoPlayer.tsx`
- `src/features/player/transport.ts` (Direct Range vs `hls.js` MSE transport controller)
- `src/features/player/storyboard.ts` (WebVTT sprite cue parser)
- `src/features/player/useVideoStats.ts` (`requestVideoFrameCallback` + `getVideoPlaybackQuality` + throughput/buffer ring buffers)
- `src/features/player/useAbLoop.ts` (Video/Playlist/A-B loop engine)
- `src/features/player/StatsForNerdsOverlay.tsx`
- `src/features/player/SettingsPopover.tsx` (Quality/Mode, Audio Track, Subtitles + styling, Speed, Gain Boost, Native Controls toggle)
- `src/features/player/TimelineScrubber.tsx` (Buffered ranges, chapters, A-B loop range, hover storyboard tooltip)
- `tests/player/*` (Vitest suites)
- `e2e/player.spec.ts` (Playwright E2E suite)

---

## 2. Browser-Native Core & Extension Compatibility

1. **Real DOM `<video>` Element:**
   - Renders a standard `<video ref={videoRef} playsInline crossOrigin="same-origin">` inside the player container (never wrapped in an isolated Shadow DOM or canvas-only renderer), ensuring browser extensions attach directly to the live `<video>` element and observe standard `ratechange`, `play`, `seeked`, and `loadedmetadata` events.
   - Includes a **Native Browser Controls** toggle in Settings (`<video controls>`) for switching to pure browser chrome on demand.
2. **Native Browser APIs Integrated:**
   - **Media Source Extensions (`hls.js`) + Safari Native HLS Fallback + Direct Range `<video src>`**
   - **Picture-in-Picture:** `video.requestPictureInPicture()` / `document.exitPictureInPicture()`
   - **Media Session API:** Registers `navigator.mediaSession.metadata` (filename, bucket/prefix album, poster thumbnail URL) and action handlers (`play`, `pause`, `seekbackward`, `seekforward`, `previoustrack`, `nexttrack`, `seekto`).
   - **Fullscreen API** (`container.requestFullscreen()`) + Theater Mode toggle (`T`)
   - **Native `<track kind="subtitles">` Elements:** Feeds backend WebVTT tracks so captions render cleanly in custom overlay, native mode, Fullscreen, and PiP.
   - **Playback Metrics APIs:** `video.getVideoPlaybackQuality()` (`droppedVideoFrames`, `totalVideoFrames`) and `video.requestVideoFrameCallback()` (exact FPS & frame timing) with graceful fallback when unsupported.
   - **Pitch Control (`video.preservesPitch` / `mozPreservesPitch` / `webkitPreservesPitch`)**
   - **Web Audio Gain Boost (`AudioContext` + `MediaElementAudioSourceNode` + `GainNode`):** Lazily wired only when user adjusts gain above `100%` (up to `200%`), keeping default `100%` playback zero-overhead.

---

## 3. Dual Transport & Buffering Optimization

### 3.1 Automatic Transport Selection (`transport.ts`)
1. On load, queries `GET .../video/tracks?key=...` ([`../../rust-s3-navigator/specs/05`](../../rust-s3-navigator/specs/05-video-streaming-and-tracks.md)).
2. **Direct Progressive Range Mode:** Used when `playback_recommendation.recommended_mode === "direct"` (single-audio browser-native MP4/WebM/OGG) — binds `<video src="/api/v1/.../video/stream?key=...">` directly with zero remux delay via the backend read-ahead ring buffer.
3. **MSE HLS Mode (`hls.js`):** Used when `recommended_mode === "hls_remux"` (MKV, multi-audio streams, non-native audio auto-remuxed to AAC) or when switching to a non-default audio track or quality tier:
   - Calls `POST .../video/hls/sessions` and attaches `master.m3u8` to `hls.js`.
   - Configures tuned `hls.js` buffer settings (`maxBufferLength: 30`, `maxMaxBufferLength: 120`, `backBufferLength: 30`, `fragLoadingMaxRetry: 4`, automatic stall nudge + `recoverMediaError()`).
   - Tracks `FRAG_LOADED` fragment download timings to measure live throughput in Mbps.
   - Sends best-effort `DELETE /api/v1/video/hls/{session_id}` on unmount or video switch so backend remux cache reclaims promptly.
   - Falls back cleanly to Direct Range when feasible if MSE initialization fails fatally.

### 3.2 Timeline Scrubber & Hover Storyboard (`TimelineScrubber.tsx`, `storyboard.ts`)
- Multi-layer progress bar rendering:
  1. **Buffered Ranges Layer** (`video.buffered` `TimeRanges`).
  2. **Played Progress Layer** + **Hover Seek Preview Bar**.
  3. **Chapter Ticks & Title Tooltip** from `tracks.chapters`.
  4. **A-B Loop Highlight Segment** + draggable `A` and `B` marker handles when active.
- **Hover Storyboard Preview:** Lazily loads `/media/storyboard.vtt` + `storyboard.jpg` on first hover, displaying the exact sprite crop (`background-position: -x -y`), timestamp, and chapter title above the cursor.

---

## 4. Stats for Nerds (`Shift+I` or Settings)

Dismissible translucent telemetry HUD updated at `500 ms` cadence with 60-sample rolling ring buffers:

| Metric | Source / Computation |
| :--- | :--- |
| **Video ID / S3 Key** | Bucket + truncated S3 Key + ETag (`Copy Debug Info` JSON action) |
| **Transport / Stream Mode** | `Direct Range` / `MSE HLS (Remux)` / `MSE HLS (Transcode)` / `Native HLS` |
| **Viewport / Frames** | `{clientWidth}x{clientHeight}@{dpr}` & `{dropped} dropped of {total} ({dropPct}%)` |
| **Current / Optimal Res** | `{videoWidth}x{videoHeight}@{measuredFps}` |
| **Codecs** | Video codec + Audio codec & channels from `/video/tracks` |
| **Connection Speed** | Rolling Mbps + **Live SVG Sparkline** |
| **Buffer Health** | Seconds buffered ahead of `currentTime` + **Live SVG Sparkline** |
| **Playback State** | Speed & pitch preservation, Gain Boost %, Active Audio & Subtitle Tracks, Active A-B Loop |

---

## 5. Advanced Speed Controls

- **Presets + Continuous Control:** One-click presets (`0.25x`, `0.5x`, `0.75x`, `1x`, `1.25x`, `1.5x`, `1.75x`, `2x`, `3x`), precision slider (`0.10x`–`4.00x`, step `0.05x`), `-`/`+` nudge buttons, and **Pitch Preservation Toggle** (`preservesPitch`, default `true`).
- **Hold-Spacebar `2x` Speed:** Holding `Space` (> `250 ms`) temporarily sets `playbackRate = 2.0` with a `2x >>` HUD indicator and restores prior speed cleanly on `keyup`; quick tap (< `250 ms`) toggles Play/Pause.
- **Frame Stepping & Keyboard Shortcuts:** `,` / `.` step back/forward 1 frame (`±1 / fps` paused); full YouTube shortcut set (`K`/`Space`, `J`/`L` ±10s, `←`/`→` ±5s, `↑`/`↓` volume ±5%, `M`, `F`, `T`, `I`, `Shift+I`, `C`, `0`–`9`, `<`/`>`).

---

## 6. Loop Controls (Single, Playlist & A-B Segment)

- **Loop Mode Cycle:** `Off` -> `Loop Video` (`video.loop = true`) -> `Loop Playlist` (auto-advances to next video in current Picasa folder and wraps).
- **Precision A-B Segment Loop (`useAbLoop.ts`):** `[` sets Point A, `]` sets Point B, `\` clears; interactive popover supports fine `mm:ss.ms` editing, draggable timeline pins, iteration counter, `0.25s` minimum span guard (`A < B`), and `requestAnimationFrame` boundary wrapping.

---

## 7. Stream Selection & Settings Popover

1. **Playback Quality / Mode:** `Auto`, `Direct Original`, `HLS Remux`, plus Transcode tiers (`1080p`, `720p`, `480p`) shown only when `/api/v1/system/capabilities` reports `transcode_enabled: true`.
2. **Audio Track:** Lists every detected audio stream and transparently upgrades Direct -> `hls_remux` preserving `currentTime` and play state when selecting a secondary stream.
3. **Subtitles / Captions:** `Off` + embedded/sidecar tracks with `Embedded` / `Sidecar` badges and caption styling (font size `75%–150%`, background opacity `0%–90%`, edge style).
4. **Audio Gain Boost:** `100%`–`200%` (+6 dB) Web Audio gain slider.
5. **Buffer Target & Native Controls:** `Low Latency 15s`, `Balanced 30s`, `Aggressive 90s` buffer presets + `Use Native Browser Controls` toggle.

---

## 8. Planned Use-Case Test Suite

1. **Vitest — `transport.test.ts`:** Verifies Direct vs `hls_remux` vs `hls_transcode` selection across single/multi-audio MP4, MKV, and `transcode_enabled` flags.
2. **Vitest — `ab-loop.test.ts`:** Verifies `[` / `]` markers, `B <= A` clamping/swapping, minimum span guard, iteration counting, and reset on item change.
3. **Vitest — `speed-and-storyboard.test.ts`:** Verifies WebVTT `#xywh=` cue parsing, `0.10x`–`4.00x` speed clamping, `preservesPitch`, and telemetry ring-buffer sparkline calculations.
4. **Playwright E2E — `player.spec.ts`:** Opens synthetic multi-audio/chapter/subtitle media in the player, verifies real `<video>` playback, `Shift+I` Stats for Nerds sparklines, audio/subtitle switching, `[` / `]` A-B loop wrap + counter, speed presets, hold-`Spacebar` `2x`, and `.` / `,` frame stepping.
