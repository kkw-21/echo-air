# Verifying a deployment

Use a fresh browser profile for each side of the access check.

| Action | Expected result |
| --- | --- |
| Open the base URL | Two labeled synthetic traces. The public catalog is empty and private clip requests are denied. |
| Open the complete reviewer link | The access fragment disappears. The first screen offers a jump, a landing, a halfpipe hit and a local import. |
| Start at takeoff and press Play | The time ruler, board endpoints and angular rate advance together. |
| Choose Replay lab → Compare the last 0.20 s | Frames shows thumbnails and the jump gap reads −28.1° with Coady first. |
| Check landing | The refit shows a 28.1° absolute gap and 21.1° with earlier contact. Missing trace segments yield a dash. |
| Pin frame and reload | The same session can reopen the source frame. A fresh browser cannot see the pin. Clear pins removes the entry. |
| Open the halfpipe example | The Rotation tab becomes Tilt. Inspect the two wall contacts. Ask for a review question and compare it with the evidence. |
| Import a clip | Confirm normal speed only when known. Mark both ends, correct tracked points and add short-spaced anchors. Inspect the network panel to verify there is no video upload. |
| Download from the menu | Both the coach report and timeline CSV include the active selection. |

The live smoke test used Chrome at desktop and mobile viewport sizes, plus a 300-frame H.264 jump clip. Manual board anchors were supplied for the import. The motion check covers projected angle changes and the response to changing contact time. It does not establish athlete tracking accuracy against independent 3D ground truth.
