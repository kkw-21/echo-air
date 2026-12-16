# Verifying a deployment

Use a fresh browser profile for each side of the access check.

| Action | Expected result |
| --- | --- |
| Open the base URL | The public walkthrough plays for 17 seconds. Blue and Coral appear in the replay. The reviewer catalog returns an empty object. Private clips, film and poster return HTTP 403. |
| Open the complete reviewer link | The access fragment disappears. The 24-second Aspen film opens from Watch Aspen demo. Test all four chapters, including seeking before the first play. Replay after the final frame. The first screen offers a jump, a landing, a halfpipe hit and a local import. |
| Select Play from takeoff | The time ruler, board endpoints and angular rate advance at half speed. The walkthrough pauses. |
| Choose Replay lab → Compare the last 0.20 s | Frames shows thumbnails. The public sample reads +29.6° with Blue first. The Aspen review reads −28.1° with Coady first. The 13 thumbnails run from 43830b to 43836b. Arrow through to contact and confirm the selected thumbnail stays in view on mobile. |
| Check landing | The refit shows a 28.1° absolute gap and 21.1° with earlier contact. Missing trace segments yield a dash. |
| Pin frame and reload | The same session can reopen the source frame. A fresh browser cannot see the pin. Clear pins removes the entry. |
| Open the halfpipe example | The Rotation tab becomes Tilt. Inspect the two wall contacts. Ask for a review question and compare it with the evidence. |
| Download and import Blue | The practice MP4 has 85 samples at 30 fps. Set takeoff at sample 21 and contact at sample 63. |
| Import a clip | Confirm normal speed only when known. Mark both ends, correct tracked points and add short-spaced anchors. Inspect the network panel to verify there is no video upload. |
| Download from the menu | Both the coach report and timeline CSV include the active selection. |

The live smoke test used Chrome at desktop and mobile viewport sizes, plus a 300-frame H.264 jump clip. Manual board anchors were supplied for the import. The motion check covers projected angle changes and the response to changing contact time. It does not establish athlete tracking accuracy against independent 3D ground truth.
