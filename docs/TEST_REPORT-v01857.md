# 0.18.57 — water, directional streaming and swimming

The comparison point is [0.18.56](https://github.com/jspusa/Ocean/commit/93d4acc840d05a418fd9ed7d1d20661e4207a7c5). The release preserves display resolution, dynamic quality policy, antialiasing, shader calculations, model detail, visibility distances, actor counts and the simulation and render schedules.

## Surface rendering

The water mesh follows the camera horizontally. Its vertex shader adds ten waves whose absolute height contributions, even without filtering, sum to less than 0.47 m. The renderer allows a full metre of displacement plus a floating-point margin. It projects each clip plane onto that slab in the actual render coordinate system, then eliminates X between every opposing pair of bounds. The resulting interval retains whole rows including both edge cells. The renderer submits one contiguous strip from the original vertex buffer or skips the surface if the interval is empty. It keeps the original vertex order, spacing, waves and fragment shader. The earlier sunless path remains in place.

`node tests/parity/water-visible-rows.cjs` verifies the original vertex bytes and both shader hashes, then uses independent polygon clipping against the matrices sent to the graphics API. Across 1,276 lit views per profile it checked 224,576 rows. All 54,687 rows intersecting the reference slab were retained. The cases include grazing angles, underwater and above-water views, camera-relative origins, zoom and a return from 7,000 m. The table counts **water vertex inputs per frame**. The original full grid is still allocated.

| View | Desktop 1280 × 720 | Touch profile 390 × 844 |
| --- | ---: | ---: |
| Full grid in 0.18.56 | 75,264 | 24,576 |
| Starting view in 0.18.57 | 31,584 | 10,368 |
| Reef, mean over 24 headings | 50,848 | 10,496 |
| Offshore, initial heading | 27,552 | 8,832 |
| Looking up at the window of light | 7,392 | 2,304 |
| Looking down at the reef | 0 | 0 |

### WebGL image parity

`water-visible-browser.cjs` checks the served 0.18.57 engine hash and runs both the original 0.18.56 render method and the new method in the same Chromium WebGL context. It alternates the order of the pair. Each pair uses the same scene, time, eye, shaders, buffers, quality 2, scale 1 and 4× MSAA. All 20 pairs matched every final RGBA byte, with the exact expected reduction in submitted triangles and vertices. The cases include the starting reef, a second reef view, looking down and up, the waterline, air, zoom, a relative-origin view, 7 km and a return. Omitting the visible water changed the image in both upward-looking negative controls.

An initial test run reported different total draw counts on the return from 7 km. The old harness permitted asynchronous preloading and time-based shadow invalidation around the measured frames. The final comparison settles pending jobs and explicitly refreshes static shadows in both variants. It requires equal shadow submissions and accounts separately for the water draw. The comparisons use diagnostic viewports of 128 × 72 and 72 × 128 with SwiftShader. They check correctness only. Physical device frame rates, GPU time, temperature and energy use remain unmeasured.

## Directional streaming

At every update the loader reads the current instances as before. It also checks whether a mesh could be close to the projected route. The rectangular bounds include the furthest possible rounded light-centre offset of 20 m per axis plus one metre of slack. Ground meshes keep their horizontal-only distance rule. Candidates then pass through the original distance selector in sample and mesh order. Current demand, three-second anticipation, blocked-view protection and the release policy are unchanged. This reduces CPU work while requesting the same regions.

`node tests/parity/scene-stream-efficiency.cjs` compares the selector with a full scan of every projected point. It checks order, promotions, availability and retention at all three quality tiers, including diagonal and vertical travel. The figures below count reads of instance positions per update at two speeds, travelling along X. Each cell shows 0.18.56 → 0.18.57.

| Scene | Desktop at 2.35 m/s | Touch at 2.35 m/s | Desktop at 260 m/s | Touch at 260 m/s |
| --- | ---: | ---: | ---: | ---: |
| Reef | 1,177 → 819 | 1,282 → 921 | 52,909 → 915 | 54,367 → 993 |
| Offshore | 9,293 → 4,663 | 9,293 → 4,664 | 65,586 → 4,843 | 65,647 → 4,856 |
| Trench | 9,398 → 4,706 | 9,398 → 4,720 | 65,786 → 4,790 | 65,786 → 4,972 |

### Isolated browser CPU measurements

`stream-travel-comparison.cjs` runs the two streaming implementations in one Chromium 156 JavaScript realm, alternating the order. Each route contains 120 updates with a simulated 60 Hz movement clock. It checks ordered retention sets frame by frame and uses the real browser clock for elapsed time. All meshes are marked resident to isolate the scheduler. The comparison excludes downloads, uploads, graphics and simulation. Both mobile and desktop settings here run on the same host.

The table gives median milliseconds per update across 12 timed rounds, after four warm-up rounds. It includes both independent browser runs. The slow routes travel along X at 2.35 m/s. The fast route ascends vertically at 260 m/s from 7,000 m.

| Route | Run A, previous → current | Run B, previous → current |
| --- | ---: | ---: |
| Desktop reef | 0.0833 → 0.0650 | 0.0638 → 0.0454 |
| Desktop offshore | 0.1267 → 0.0771 | 0.0967 → 0.0617 |
| Desktop ascent | 0.7112 → 0.0850 | 0.5483 → 0.0658 |
| Touch reef | 0.0875 → 0.0562 | 0.0592 → 0.0392 |
| Touch offshore | 0.1175 → 0.0800 | 0.0896 → 0.0612 |
| Touch ascent | 0.6838 → 0.0862 | 0.5463 → 0.0713 |

An earlier implementation used two temporary arrays for the route bounds. Two runs showed early slow rounds. V8 traces indicated repeated deoptimizations on indexed bound reads. The final implementation uses six scalars. Warm-up is still variable, including a first desktop reef warm-up of 0.362 ms versus 0.162 ms on run A. These numbers describe the cost of a particular JavaScript routine. They do not establish a frame rate gain.

## Diver movement

`node tests/parity/diver-translation-efficiency.cjs` replays the current and previous body-contact implementations against the archived rocks. When a translated pose has already cleared all eight body volumes and both rotation deltas are zero, the redundant zero-length turn sweep and duplicate clearance check can be skipped. The safety margin for the next step is still refreshed. At 2.35 m/s over 120 steps at 60 Hz, diver rock queries fell from 4,800 to 2,880 including interpolation. Stored, accepted and rendered poses matched, including the separate signed-zero, stationary, blocked rock, push, retreat and turn fixtures. The 36 turning and combined steps retained all 1,536 queries.

## Optional fish textures

After the geometry passes validation, the three Barramundi texture requests and their length and SHA checks can overlap. Decoding and uploading still happen one bitmap at a time in base colour, ORM, normal order. The selected resolution, file contents, total payload and 12 s deadline have not changed. Concurrent compressed payloads can briefly total 3,023,451 bytes for the 1024 set or 832,741 bytes for the 512 set. An error cancels the sibling transfers and releases partial textures.

`node --unhandled-rejections=strict tests/parity/barramundi-transfer.cjs` models fixed per-request delays of one second for geometry and four seconds per map. The previous loader failed at the deadline and the new one completed by five seconds. This models latency independent of concurrency. The test also covers out-of-order delivery, coalescing, late bitmaps, timeout, cancellation, retry and cleanup. The original Khronos GLB and the 0.18.42 archive were used for the separate asset and integration checks.

## Local verification

All 36 selected CPU suites passed, including scene selection, blocked and resumed travel, shadow lifetimes, retry, timeout and return, rendering state, water submission, motion, rock contact, coastal movement and the optional fish loader. The 10 affected streaming suites were rerun after replacing the two route-bound arrays. The water comparison and local live movement test used the same final engine and fish code, before that final scalar change. Both local profiles completed six moving WebGL frames with the optional fish ready on the first attempt.

## Packaging and reproducibility

`python3 -u build.py` completed all guarded phases. The offline compiler uses Node's native VM global where available and retains the original context setup for older runtimes. All phases still share a single isolated context, with the same source fingerprint checks, timeouts and pose validations. World construction and coral fitting took 380,516 ms here. This concerns the build machine only.

The manifest contains the same 331 paths as 0.18.56. Independently verified every local byte count and SHA-256, the unchanged streamed index and 185 chunks, and the unchanged 1,069 growth records including the placement stamp `378b2bf78fc820d7`. Among the assets, only the generator provenance in the growth replay changed. The mesh archive remains `d39f92bd48b060f0499094f1b92f2c6da527b1fa5a5949709fac52a4d901367c`.

The 75 static checks and five pack-only mutation cases passed. The isolated pack fixture now supplies placeholder files for the required Barramundi data. Two old render fixtures now include a water vertex count so that their stop point at the water program represents a real draw. The historical uniform test locates the revised water block and explicitly checks the existing turtle sampler's method, order and texture unit before comparing the original hashes under the old sampler name. No stored reference hashes were changed.
