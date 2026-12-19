# Ocean 0.18.58 — Texture uploads on entry

## Reproduction

Two public 0.18.57 sessions on Chromium with SwiftShader reached the optional Barramundi timeout. Both completed the geometry and three PNG requests in under half a second. A cached retry succeeded on each profile.

A separate instrumented desktop run measured 2 ms inside the first `texImage2D` call, then 4,552 ms querying the anisotropy limit and 7,716 ms in `getError`. The two synchronous calls alone exceeded the 12 s loader deadline. A queued draw can make a later query wait for unrelated GPU work. These are JavaScript call durations on a software renderer. They do not measure how long a real GPU takes to upload the image.

## Change

Each renderer remembers its maximum supported anisotropy. The atlas still uses 1, ordinary maps use up to 8 and the fish uses up to 4. When the extension is available, the successful path through one entry set and one optional material has the following call counts.

| Query | 0.18.57 | 0.18.58 |
| --- | ---: | ---: |
| Device anisotropy limit during entry | 8 | 1 |
| Same limit for the three optional maps after entry | 3 | 0 |
| Error reads for the three optional maps | 3 | 1 |

The fish keeps its existing resolution selection, asset verification, decode order, color spaces, mipmaps and sampler parameters. It still decodes one bitmap at a time. The loader checks the set before exposing the material. The two separate checks for uploaded mesh and instance data remain in place.

The renderer counts errors observed by any of its checks. If a resize consumes an error during this load, the optional material fails conservatively and remains available for retry. A later download or decode failure also checks any partial upload while rolling back. The timeout and retry policy are unchanged.

## Regression checks

- `node tests/parity/texture-loading.cjs` checks the one limit read, the exact filters applied for limits 2 and 16, and ordinary loader retry, deadline and cleanup paths.
- `node --unhandled-rejections=strict tests/parity/barramundi-gl-sync.cjs` checks 512 and 1024 maps, cached and uncached limits, an error on each map and an error consumed by another renderer check. A separate case combines a pending GPU error with a decode failure, then retries successfully.
- `barramundi-transfer.cjs`, `barramundi-owner-contract.cjs` and `barramundi-renderer-contract.cjs` cover parallel delivery, aborts, state restoration, shader source and rollback.

## Browser image comparison

Run `node tests/parity/barramundi-pixels-browser.cjs <0.18.57 URL> <candidate URL>` with both sites on localhost. The test uses independent Chromium contexts with the device memory hint fixed at 8 GiB so both texture sizes are exercised. It waits for the initial frame to complete, loads the actual assets and renders a close view of the fish. Browser calls to the two WebGL queries in the table are counted during the optional load. Their total drops from 8 to 3 on both profiles, including the two geometry and instance checks.

The final RGBA hashes match with the actor visible and with the actor hidden, at quality 2, scale 1 and 4× MSAA. Hiding the actor changes 523 pixels in the 160 × 90 desktop frame and 1,423 in the 90 × 160 touch frame. The controls confirm the fish contributes to both images.

## What the measurements cover

Reducing synchronous queries removes opportunities for a pause. The remaining upload and geometry checks can still wait for the GPU. In a local diagnostic run, the final texture check waited about 6.3 s on the desktop profile under SwiftShader. Both profiles committed the fish on the first attempt. Neither physical device frame rates nor energy use were measured.

## Release checks

The full build reproduced all 185 streaming chunks, the compressed scene archive and all 1,069 growth placements from 0.18.57. The growth source fingerprint changed with the two JavaScript inputs. All 331 manifest entries were verified locally. The selected 38 Node suites, 75 static checks and five isolated pack cases passed.
