# Echo Air

**How much of a snowboard turn happens just before landing?** Echo Air lines up two jumps at first contact and lets coaches inspect the board tips one broadcast field at a time.

Team Echo’s entry for the [Cloudflare × U.S. Ski & Snowboard challenge](https://luma.com/kjs4cyal) · Track 1, Snowboard Rotation Analysis.

## Watch the Aspen demo · 24 seconds

**Reviewers** — Open the full Live Prototype URL from Team Echo’s submission, then select **Watch Aspen demo**. If you already opened that link in this browser, [return to the replay lab](https://echo-air.echo-kkw21.workers.dev/). Seeing Blue and Coral means you’re in practice mode. Reopen the complete private link to restore the competition footage.

The film uses the supplied 2026 Aspen slopestyle broadcast. Follow Tess Coady and Momo Suzuki through the women’s Run 1 S4 jump. Their boards turn **85.7° and 113.8°** on screen in the last 0.20 seconds. The difference depends on where you mark contact.

| Chapter | What to check in the lab |
| --- | --- |
| 0:00 · Jump | Watch Coady at half speed. Follow the approach through the landing. |
| 0:06 · Compare | Align the two runs at contact. Dashed board lines flag uncertain tip positions. |
| 0:11 · Landing | Select **Compare the last 0.20 s**. Step through 13 fields with the arrows or tap the thumbnails. |
| 0:20 · Result | Choose **Check landing**. Moving both contact marks one field earlier reduces the gap from **28.1° to 21.1°**. |

The film, poster and broadcast frames require a reviewer session. Keep the submission link private. This repository contains the application and public practice assets.

## Try the public practice replay

[Open Echo Air](https://echo-air.echo-kkw21.workers.dev/) · [Watch the 17-second 3D example](https://echo-air.echo-kkw21.workers.dev/demo/walkthrough.mp4) · [Download the practice MP4](https://echo-air.echo-kkw21.workers.dev/demo/blue.mp4)

[![Public practice replay with Blue and Coral side by side](docs/compare-jumps.jpg)](https://echo-air.echo-kkw21.workers.dev/)

1. Select **Watch demo** for a quick walkthrough. The two original 3D animations are public and require no sign-in.
2. Choose **Play from takeoff** to start at half speed. **Rate** shows angular speed in degrees per second. **Rotation** shows the angle accumulated since takeoff.
3. Open **Replay lab → Compare the last 0.20 s**. Step with the arrow keys. Blue turns 37.8° on screen and Coral turns 8.1°. The gap is 29.6° before rounding the individual readings.
4. To practice on an unmarked video, download the Blue MP4 and choose **Review your own video**. Import it at normal speed. In **Edit**, set takeoff at 0.70 s and landing at 2.10 s. Mark the turquoise board tip first and the orange tip second. Check each tracking suggestion. Export the timeline CSV or coach report from the ••• menu.

## Four ways to inspect a run

1. Start at takeoff. Follow the board in the close-up and use the wide view to check camera context. Switch between side-by-side and overlay. Space plays, arrows step one sample.
2. Compare the final 0.20 s. Frames links each event back to the original sample. Switch to Coach for a short report. The menu also exports a timeline CSV.
3. In the reviewer lab, switch to halfpipe. Inspect the board line as each rider returns to the wall. Tilt wraps modulo 180° because the two ends are ambiguous.
4. Import one or two continuous, browser-decodable H.264 MP4/MOV files, up to two minutes, 200 MiB and 7,200 video samples each. In Edit, set takeoff and first contact. Mark the same board end first each time. Track forward proposes up to six samples, stopping on uncertain texture, ambiguous matches, stretching or a failed reverse check. Manually correct the trace. Use Break trace at cuts. Export before leaving the tab.

## Reading the evidence

Each run uses its own presentation timeline. The signed angle follows the board in image coordinates, counterclockwise positive. Unwrapping restarts at breaks, cuts and ambiguous changes. Endpoint interpolation spans at most 201 ms. A least-squares fit over roughly ±100 ms estimates local angular rate when there are at least three usable observations. Unconfirmed playback speed suppresses time-based metrics. The display preserves higher precision reviewed field values for unedited official jump traces. Edits recompute from the displayed landmarks.

The challenge build compares the Aspen women's slopestyle S4 jumps of Tess Coady and Momo Suzuki, with 419 consecutive field samples per rider, plus individual halfpipe hits from Jiayu Liu and Yanyi Ai. The slopestyle 720 is a source label. We use hand-reviewed anchors, short interpolations and checked tracking proposals. The board can be partly occluded. With the selected contacts, the signed projected changes in the last 0.20 s are 85.7° and 113.8°. Placing both contacts one field earlier changes the absolute gap from 28.1° to 21.1°. These are two timing hypotheses, not a confidence interval.

Camera angle, roll, perspective and the athlete's pose affect the projection. Translating both endpoints equally leaves the angle unchanged. A single view cannot establish true 3D spin, an official under-rotation call or a score. No standalone Big Air footage is bundled. Coaches can import their own jump clips.

## Cloudflare architecture

| Component | Responsibility |
| --- | --- |
| Workers + Workers Static Assets | Serve an exact public allowlist. Exchange a private URL fragment for a signed 24-hour browser cookie. Check access before returning the catalog or packs of up to 18 WebP frames. |
| Private metrics Worker + Service Binding | On Check landing, independently refit board coordinates and compare the selected contact with one sample earlier. The service has no public route. |
| SQLite-backed Durable Objects | Keep up to 12 frame bookmarks per reviewer session. Clear pins immediately or expire the room via an alarm 24 hours after the last write. Pins hold a frame reference and sync anchor. |
| Workers AI | On AI question, turn one of two fixed anonymous scenarios into a coaching question. A separate object caches the question for each scenario and limits retries. Coach and the numerical analysis work without inference. |

Raw imports stay in the browser. Only an explicit reviewer check sends board coordinates, timestamps, width, visibility breaks and timing flags. The metrics worker does not store them. AI never receives the user's file, filename, markers or personal details. A full review link grants access to everyone who holds it. Use HTTPS and rotate it if exposed.

## Run locally

Use a recent Node.js release (22 or later) for tests. The public client needs only a static HTTP server and a modern browser.

```sh
npm test
python3 -m http.server 8080 --bind 127.0.0.1 --directory public
```

Open [localhost](http://127.0.0.1:8080). No account or private dataset is needed for the 3D replay, imports, editing or exports.

## Deploy a separate instance

Install dependencies with `npm install`, authenticate with `npx wrangler login`, and choose unused service names in `metrics.json` and `build.js`. Keep the metrics binding in sync. Use a Cloudflare account with Workers, assets, Durable Objects and Workers AI available. Check account limits before deployment.

```sh
npm run deploy
```

By default the deployed app has the same public experience as localhost. The optional reviewer features require a separately authorized pack. Set both `AIR_FRAMES` and `AIR_CODE_FILE` before building. The first is a private directory containing a reviewed manifest and WebP samples. The second points to a file outside the repository with 32 random bytes encoded as unpadded base64url. The pack format is specific to this review. The manifest assigns JSON to `window.ASPEN` and contains the four rider keys T, M, liu and ai. Images are named by key and zero-based sample index. See `build.js` for packaging. To include the optional private film, point `AIR_REVIEW_DEMO` to a directory outside the repository containing `review-demo.mp4` and `review-poster.jpg`. Both files require the signed reviewer session. Never serve the build directory directly. Use the Worker to enforce access.

## Tests and license

`npm test` runs deterministic Node tests for motion, occlusions, clocks, authorization and bookmark lifecycle. See [verification](VERIFY.md) for browser checks and limitations.

MIT for this repository's software. The license grants no rights to challenge footage, competition marks or external datasets.
