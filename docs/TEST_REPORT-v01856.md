# 0.18.56 — regional preloading, static shadows and rock contact

Baseline [0.18.55](https://github.com/jspusa/Ocean/commit/56aad422c888da220f8f81f99a70204a981ca9cb). The changes are in the regional loader and the CPU contact routines. The renderer, shaders, resolution, multisampling, LOD rules, camera range, actor inventory, update cadence and adaptive policy are unchanged.

## Switching regions

The old queue could keep downloading the previous reef after a cut to a different region. The revised loader retires a queued background job only if no mesh in the chunk belongs to the retention set or forward route. A foreground promotion or an explicit caller protects the job. Active downloads continue. Retiring an unstarted speculative job settles its internal promise without a request, retry penalty or failed-region notification. The loader can request that chunk again on return.

The existing required set, 48 m padding, three seconds of directional anticipation, 128 m retention padding, three download slots, startup retries and readiness gate remain in effect. On a blocked cut the last complete view is protected. While waiting for the next region on a fast current, the scheduler also protects work on the projected path. The first resumed velocity estimate includes the wait, so it gets one frame before pruning resumes.

`node tests/parity/stream-prefetch-queue.cjs` holds three loader slots, using real game metadata and controlled completions. From the starting reef at [0, −7.3, 13.5] it cuts directly to [766, −7000, −120]. Values below are the sum of the old queued chunk sizes before any of those jobs start. A later cut or a warm cache can have very different results.

| Quality 2 profile | Old queued jobs avoided | Compressed bytes | Decoded bytes |
| --- | ---: | ---: | ---: |
| Desktop | 5 | 4,379,520 | 9,729,744 |
| Touch | 8 | 6,159,668 | 12,733,248 |

A separate 260 m/s ascent keeps 8 desktop and 7 touch forward jobs on the first blocked frame. The test verifies job identity through a simulated 400 ms wait and subsequent resumed motion, plus promotion, explicit waiters, return, eventual settlement and cleanup. The first implementation incorrectly pruned useful forward jobs while blocked. A second check caught requeueing on the first resumed frame. Both failed on the intermediate versions and pass with the final scheduler.

## Static shadow map

A new resident caster marks its mesh pending. The first required view promotes that flag to the renderer's existing refresh request. A declined draw or readiness-only update cannot consume the renderer's request. Both selectors include the rounded light centre in addition to the camera range. Thus even a caster behind the viewer that affects a visible shadow is protected. Releasing an unused preload does not dirty the map. A previously required static caster still forces a refresh on retirement. Lighting changes, origin changes, explicit refreshes and the independent actor shadow pass keep their original paths.

`stream-shadow-lifetime.cjs` tests shared meshes, mixed caster types, shadow-only proximity, delayed regions, reattachment and explicit invalidation. `stream-shadow-world.cjs` runs the actual regional decompressor and renderer against a GL recorder at three reef locations per profile. With one background delivery per stationary frame, 50 deliveries previously caused 50 additional static passes, 2,414 indexed draws and 72,459,987 triangles. The new count is zero. Separately retiring each of the 61 unused meshes caused 61 additional passes before and zero after. The draw identities, packed instance bytes and light matrix agree with forced refreshes. This schedule deliberately separates events that may coalesce on a device.

## CPU contact

Each rock occurs at most once per grid tile, in catalogue order. A single-tile query using an ordinary array can filter that list directly when the catalogue contains no oversized rocks. Multi-tile, typed-array and oversized cases keep the general path. Box overlap and squared-distance checks use three scalar components in the existing order. The nearest-point calculation reuses one displacement vector.

`node tests/parity/rock-contact-efficiency.cjs` compares the public contact API with the pinned 0.18.55 source. Across 1,164 queries, results and counts of candidate rocks, tree nodes and triangles are identical. Tests include negative tile boundaries, typed-array rounding, long sweeps, equal-distance hits and oversized objects. With a 0.4 m overlap probe at each of 825 archived animal centres, Set constructions and Array.from calls each fall from 825 to 166. Array.map calls fall from 5,362 to 2,726. Both runs visit 2,167 triangles. These are operation counts for that fixture.

## Browser checks

- `stream-prefetch-browser.cjs` uses a local HTTP server for each checkout, Chromium and separate clean contexts. A test-only gate holds three speculative jobs at the entrance to the loader, before fetch. The real scheduler switches from the welcome camera [18, −10.5, 28] to the trench, then all three held jobs are released. Both builds complete all three and the required destination requests. HTTP requests for the **other queued chunks** fall from 5 to 0 on desktop and 9 to 0 in touch emulation. Their baseline Content-Length totals are 4,379,520 and 6,180,600 compressed bytes respectively. The welcome camera and starting diver are different locations. This controlled cut measures avoided requests under backlog, without implying a recurring saving on every swim.
- `scene-streaming-browser.cjs` exercises a delayed cold cut with real chunks. Both profiles hold the previous nonblank image, simulation time and player position. In the deep region, aging unused geometry releases 183 desktop and 195 touch meshes, preserving pinned buffers. Each return produces the same full reef pixel hash as before leaving. The old test set only the eye while the waiting path re-derived it from the diver still at the reef. This failed on both 0.18.55 and the candidate. Resetting the contact pose and moving the player to the cut fixes the fixture and preserves all original assertions. A separate flaky CPU return check, reproduced on the old build, now awaits actual gzip job completion and verifies queue cleanup.
- Full actor-state comparisons use 13 forward, repeated and rewound timestamps, then check final state after repeated updates. The browser has 446 actors including the optional imported fish and 380 school members. Both builds reached the same optional fish timeout during a concurrent heavy software-rendering run. Both passed again with that fish loaded after pending jobs and the first draw settled before the optional request. All snapshots matched within each pair. Those two runs overlapped the scene build and their timing differences had opposite signs. They support state equality only. Neither the optional asset deadline nor its loading code changed.
- The 19 selected CPU suites passed on the final sources. They include the streaming, return, retry and deadline suites, the new queue and shadow tests, photography, rendering efficiency, contact checks for the diver, animals, interactions and coastal terrain, motion efficiency and the performance lifecycle.

### Shadow image comparison on the packaged release

`stream-shadow-browser.cjs` verified the served script hashes and version, retired one out-of-range caster and let a real priority-1 preload restore it. It then compared the cached frame with an explicit full refresh at the same eye and lighting. Both profiles used quality 2, scale 1 and 4× MSAA.

| SwiftShader profile | Diagnostic viewport | Shadow texture | Static draws avoided on this delivery | Static triangles avoided |
| --- | --- | --- | ---: | ---: |
| Desktop | 96 × 72 | 2048 × 2048 | 52 | 1,388,666 |
| Touch emulation | 72 × 96 | 1024 × 1024 | 51 | 1,236,709 |

Every final RGBA byte and every bit of the high-precision sampled Float32 shadow-depth values matched the forced refresh. The comparison covers the sampled values exposed by WebGL. Dynamic shadow submissions were unchanged. Switching from day to late lighting refreshed the map and changed both images. There were no GL errors, context losses or page exceptions. These are correctness checks on a software renderer. The counts apply when an unnecessary refresh would otherwise occur, and physical GPU time remains unmeasured.

## Isolated JavaScript measurements

After the full scene build finished, each comparison ran both versions in the same Chromium 156 page, alternating order and excluding four warm-up rounds per version. These are medians of round means, in milliseconds per simulated update. They exclude rendering, streaming, sound and input. The two tests have different workloads and their times cannot be added.

| Workload | Measured rounds per version | 0.18.55 | 0.18.56 |
| --- | ---: | ---: | ---: |
| Replay of 3,258 rock contact calls from 120 motion steps | 16 | 0.5704 | 0.4604 |
| Continuous motion of all 825 archived actors over 120 steps per round | 12 | 4.2354 | 4.1783 |

The first test replays a fixed trace after 120 initial steps starting at simulation time 8 s, using 60 Hz, encounter seed 1329808705 and both deep and slope versions set to 1. It compares the return values, contact reports and counters. Both variants visit 306,805 tree nodes and 228,436 triangles. Time spent in this isolated workload fell by 19.3%. The second test runs the full archive motion function with the same initial seed and timing, advancing continuously through warm-up and measurement. Each pair ends with matching serialized actor and school state. Final rock counters also agree. The 1.3% difference in the broader test is small enough that machine variability could account for it. Neither measurement establishes a device frame rate or battery saving.

## Release integrity

The full `python3 -u build.py` run completed with all phase guards enabled. World construction and root fitting took 1,731,278 ms. All 75 static checks passed. Independent length and SHA-256 checks cover the same 331 manifest entries as 0.18.55. Within the assets, only the source provenance in `reef-growth.json` changes. All 1,069 placements, batch limits, content stamp `378b2bf78fc820d7`, streamed index and 185 chunks are identical. The archived mesh SHA-256 is `d39f92bd48b060f0499094f1b92f2c6da527b1fa5a5949709fac52a4d901367c` in both versions.
