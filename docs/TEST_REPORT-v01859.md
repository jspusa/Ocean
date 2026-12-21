# Ocean 0.18.59 — Silver schools, swell and underwater light

## View from the coral garden

The two WebGL captures use the same dive seed 1329808705, simulation time 8 seconds, eye (−0.37, −7.25, −10.46) and target (−1.68, −6.73, −12.43). Both show the same school of 140 silver fish with quality 2, scale 1 and 4× MSAA. Each image is a 760 × 442 canvas capture with the camera placed for inspection.

| 0.18.58 | 0.18.59 |
| --- | --- |
| ![Tightly clustered silver fish](assets/v01859/school-v58.png) | ![Same school after the spacing and motion update](assets/v01859/school-v59.png) |

## School arrangement and motion

The six schools previously used consecutive sections of one 380-fish spiral. The reef school occupied only the central 61% of the radius and the last group's inner radius was already 94%. Individual phase changes could stack neighbouring fish. During dive preparation each school now fills its own disk, with a shared rotation, small individual differences and staggered heights. Save format, fish identity, school homes and individual sizes stay unchanged. Replaying an older dive will show the new formation.

The encounter test checks 16 fixed seeds at 13 seconds, totalling 6,080 actor samples. It counts unordered pairs within a school whose centres are less than 7.5 cm apart. The count was 1,710 on 0.18.58, 1,700 with only the new motion and 38 with both changes. This is a spacing measurement. Fish may still come close, and this does not test continuous body intersection. Pairwise distances are computed only by the test. The game assigns each slot once during setup. The test also checks save and resume determinism and the established terrain and rock bounds.

The front of a school lifts first and the motion travels towards its rear. Each fish uses the velocity of its moving slot to adjust pitch and tail amplitude. The heading correction is bounded and the bank follows the group's turn. For 5,320 sampled poses before contact resolution, pitch matched an independent numerical derivative within 0.00001 radians, with a ±0.24 radian limit. In the six-school fixture the warm sine and cosine count per update fell from 1,562 to 60. The new motion also uses an arctangent for each fish's pitch. Function counts alone do not predict frame time.

## Collision work

When a fish is already on its route there is no displacement to decay. The solver keeps the existing speed limit, seafloor and rock checks. With identical trajectories and the archived rocks, 32 updates matched the previous solver's positions, orientations, contact history and query totals, including repeated time, a rewind and overridden movement. Over 20 steady updates the number of `Math.hypot` calls fell from 98,538 to 69,382 and `Math.exp` calls from 167,670 to 153,092. The comparison swaps only the solver, with the ungrouped archive fixture on both sides.

## Light and marine snow

The strongest swell displaces near-surface particles in orbits that decay with depth. The motion fades back into the previous drift and settling path by 32 m. Invisible points skip light and focus calculations. Transform feedback checked 80 particle trajectories from 2 to 7,000 m and two rejected points.

The two moving sunlight bands gain contrast near the surface and gradually diffuse with optical distance. The model uses the same phase average and existing water absorption coefficients. The combined solar and viewing transmission uses one vector exponential per lit sample. A second is needed inside the lamp cone. The old lit loop evaluated three in source. All three quality tiers retain their 4, 8 and 12 samples respectively. The program adds no texture, render target or drawing pass.

The previous high-sample comparison changed the loop bound only in the first march, which is now the sunless path. The corrected test replaces both bounds and leaves ambient occlusion unchanged. The new WebGL test compares direct light, shadow, lamp, oblique sun and water density using controlled horizontal rays. Peak absolute RGB differences against the 256-step reference were 0.00003160, 0.00001309 and 0.00000321 in linear light at the three quality settings. The average of a 3 × 3 grid of wave phases stayed within 0.0000001 of the previous shader in each colour channel.

## Reproduction

Run from the repository root with Node, Playwright and Chromium. Keep the 0.18.58 Git object available for the two old-code comparisons.

```sh
node tests/parity/school-current.cjs
node tests/parity/encounters.cjs
node tests/parity/animal-route-cost.cjs
node tests/parity/particle-surge-browser.cjs
node tests/parity/volume-depth-browser.cjs
```

The browser checks used Chromium and SwiftShader. The native GPU timing suite was not run. Device frame rates, energy use and sustained thermal performance remain unmeasured.

## Release validation

All 41 selected Node suites passed. The final encounter test passed all 19 checks including replay of the new offsets. The full build reproduced the scene archive, all 185 chunks and 1,069 coral placements with the same placement stamp `378b2bf78fc820d7`. The local manifest matched all 331 entries, with 75 static checks and five pack tests passing. The comparison images are documentation only and are never requested by the game.

The two comparison views both recorded 169 renderer draw calls and 57 shadow submissions, with no program failures or WebGL errors. Different placement can change which fish are visible. The counts in one view cannot establish the cost of every scene.
