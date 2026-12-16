# Verifying a deployment

Use a fresh browser profile for each side of the access check.

| Action | Expected result |
| --- | --- |
| Open the base URL | On the hosted sample, Watch Aspen demo plays a 24-second film. Coady and Suzuki appear in the replay. The reviewer catalog returns an empty object. Private clips, film and poster return HTTP 403. |
| Open the complete reviewer link | The access fragment disappears. The 24-second Aspen film opens from Watch Aspen demo. Test all four chapters, including seeking before the first play. Replay after the final frame. The first screen offers a jump, a landing, a halfpipe hit and a local import. |
| Select Play from takeoff | The time ruler, board endpoints and angular rate advance at half speed. The walkthrough pauses. |
| Choose Replay lab → Compare the last 0.20 s | Frames shows thumbnails. Both the public sample and reviewer version read −28.1° with Coady first. The 13 thumbnails run from 43830b to 43836b. Arrow through to contact and confirm the selected thumbnail stays in view on mobile. |
| Check landing | The refit shows a 28.1° absolute gap and 21.1° with earlier contact. Missing trace segments yield a dash. |
| Pin frame and reload as a reviewer | The same session can reopen the source frame. A fresh browser cannot see the pin. Clear pins removes the entry. |
| Open the reviewer halfpipe example | The Rotation tab becomes Tilt. Inspect the two wall contacts. Ask for a review question and compare it with the evidence. |
| Import a clip | Confirm normal speed only when known. Mark both ends, correct tracked points and add short-spaced anchors. Inspect the network panel to verify there is no video upload. |
| Download from the menu | Both the coach report and timeline CSV include the active selection. |

Also test a clean checkout without the footage variables. Open a local clip, edit its landmarks and verify the timeline. To run the extra pack test with the authorized sample configured, run `node build.js` before `npm test`.

The checks cover projected angle changes and sensitivity to contact timing. They do not establish 3D tracking accuracy.
