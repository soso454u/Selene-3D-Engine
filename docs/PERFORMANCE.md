# Selene rendering performance — development reference

## Principle

Measure first, retain the existing visual target, then optimize the identified bottleneck. Selene is a small Three.js runtime for embedded views, not a replacement renderer. No React, WebGPU-only path, physics engine or global Three.js prototype patch in the core. Keep optional adapters and offline tooling separate.

## Research references

| Repository | What to study | Adoption decision |
|---|---|---|
| [mrdoob/three.js](https://github.com/mrdoob/three.js), [instancing comparison](https://github.com/mrdoob/three.js/blob/dev/examples/webgl_instancing_performance.html), [disposal guide](https://threejs.org/manual/pages/how-to-dispose-of-objects.html), [responsive rendering](https://threejs.org/manual/pages/responsive.html) | InstancedMesh, BufferGeometry, renderer.info, drawing-buffer sizing, resource ownership | Existing built-in APIs first. Match the selected Three.js revision. |
| [pmndrs/drei PerformanceMonitor](https://github.com/pmndrs/drei/blob/master/docs/performances/performance-monitor.mdx), [React Three Fiber demand rendering](https://r3f.docs.pmnd.rs/next/advanced/scaling-performance) | Frame-window sampling, hysteresis, slow recovery, invalidation | Study behavior only. No React dependency. |
| [IceCreamYou/THREE.Terrain](https://github.com/IceCreamYou/THREE.Terrain) | Height and slope-based texture blending, terrain smoothing and distribution | Refine the existing Selene height field; do not replace the small core. |
| [agargaro/instanced-mesh](https://github.com/agargaro/instanced-mesh) | Per-instance frustum filtering, LOD, dynamic capacity, translucent sorting | Consider optional adapter only after native spatial batches benchmark worse; culling itself costs CPU. |
| [gkjohnson/three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) | Indexed raycast and spatial queries | Optional for large/high-detail scenes. Do not build BVHs for every small object. Verify compatible version; avoid global prototype mutation. |
| [donmccurdy/glTF-Transform](https://github.com/donmccurdy/glTF-Transform), [zeux/meshoptimizer gltfpack](https://github.com/zeux/meshoptimizer/tree/master/gltf) | Offline model deduplication, mesh optimization, KTX2 and GPU asset budgets | Development-time tools first. Runtime decoders loaded only by appropriate asset packs. |
| [BabylonJS/Spector.js](https://github.com/BabylonJS/Spector.js) | Draw-call, texture and shader frame capture | Development diagnostics only, never bundled in ordinary player runtime. |

All of these are references, not dependencies already integrated. Before incorporating third-party code, review its license, compatibility and attribution requirements.

## Current baseline (v0.2)

- Demand rendering, visibility suspend, renderer reuse inside one active engine, scoped disposal.
- Coarse-pointer auto profile: maximum DPR 1.35, 1.5 million pixel budget, derived textures up to 512px, animation-only target 30 FPS.
- Native instanced vegetation, one batch per texture in the reference farm; deterministic terrain tile seams.
- Adaptive DPR based on consecutive active render intervals and CPU submission time; no claim of hardware GPU timing.
- From v0.2.2 the example packs select prepared WebP files by object type and profile before downloading. The public engine remains independent of the example artwork.

These are design/automated-test properties, not measured phone FPS.

## Phase 1 · v0.2.2 watercolor assets

The v0.2.1 farm decoded four full sheets (6,290,760 source pixels) on every quality setting. Desktop Chrome instrumentation counted 12 Canvas `getImageData` calls covering 3,145,728 pixels on farm auto, and 6 calls for the single houseplant in the room. The farm used 18 GPU textures, with two unused crop sprites still processed. This made image preparation a measurable target before changing terrain or splitting vegetation into more draw calls.

The offline tool applies alpha cleanup before resizing, trims the sprites, skips unused crops and reuses identical size limits across profiles. The example uses `Image.decode()` and scoped Three.js textures. Ground maps use [Three.js r160 mirroring](https://github.com/mrdoob/three.js/blob/r160/src/renderers/webgl/WebGLTextures.js) with a repeat of two on both axes. The base and path maps use the same transformed UV. This stores one quadrant instead of four. The [glTF Transform offline encoding approach](https://gltf-transform.dev/modules/functions/functions/textureCompress) informed the development-only use of Sharp. No glTF runtime is involved.

### Asset measurements

Each row sums the selected files once from disk, before any browser caching. Bytes exclude scripts and request overhead. Pixel counts describe source image dimensions, not memory or GPU timing.

| Scene and profile | v0.2.1 WebP bytes | v0.2.2 WebP bytes | v0.2.2 source pixels |
|---|---:|---:|---:|
| Farm low / coarse auto | 2,117,474 | 1,136,484 | 2,137,024 |
| Farm desktop auto | 2,117,474 | 1,686,566 | 3,452,728 |
| Farm high | 2,117,474 | 2,060,604 | 4,619,967 |
| Room low / coarse auto | 751,200 | 42,616 | 44,800 |
| Room desktop auto | 751,200 | 81,486 | 100,608 |

The 47 variants add 3,802,284 bytes to the repository. Farm requests rise from 4 to 18 on a cold load. The pack starts those requests together and shares the shrub across farm and room. Test high-latency connections before claiming a faster first frame. A cancelled scene releases late arrivals through its scope, but an in-flight image request may still finish.

### Browser regression

Run `npm run dev` and visit `/tests/webgl.html`. For an iPhone, serve the same static files on a device-accessible test origin. The included server listens on loopback only. Keep the window fixed and foregrounded. Use the same quality and cache state for comparisons. The page runs 120 rotation/zoom steps, idles for 30 seconds and mounts, switches and unloads three times. It runs separately from the demo and player.

Local Chrome 159 on macOS, Three.js r160, auto. Each row represents one run. The second row is desktop Chrome touch emulation.

| CSS stage | DPR | Farm calls / triangles | Active rAF p50 / p95 | Extra idle renders | Remaining canvases |
|---|---:|---:|---:|---:|---:|
| 840 × 381 | 1.65 | 78 / 10,462 | 8.3 / 9.2 ms | 0 | 0 |
| 366 × 464 touch | 1.35 | 78 / 7,966 | 8.3 / 9.2 ms | 0 | 0 |

Across all six cycles, asset and renderer texture counts went from 18 in the farm to 1 in the room and 0 on unload. Renderer geometry count stayed at 1 after unload, also observed before this change. Desktop auto farm draw calls and triangles were unchanged. Canvas pixel reads during farm and room loading fell to zero. These checks do not prove complete GPU memory reclamation. The page reports `farmSubmitMs` from starting scene load to the callback after first render submission. This excludes engine creation and cannot establish when pixels became visible. Active intervals measure browser frame callbacks. No iPhone Safari, iOS PWA or desktop Safari measurements yet.

## Priority next steps

1. **Baseline real devices** — test iPhone Safari / iOS PWA and desktop Chrome/Safari using the same camera route, quality setting and scene. Record first visible frame, p50/p95 active frame interval, calls, triangles, texture dimensions, context losses, and memory where available. No continuous debug overlay polling in production. Compare after repeated mount/load/unload, and make sure chat scrolling/streaming is unaffected.
2. **Asset pipeline** — compare request overhead on constrained networks and measure actual upload cost. Audit texture memory separately from compressed network bytes. Experiment with KTX2 only where measurements warrant it, retaining a high-quality fallback and inspecting painted edges.
3. **Native spatial batching** — partition scattered plants by terrain chunk and material, skip meshes out of view, test chunk sizes. Keep original soft-painting tree sprites. Measure overdraw; add distance-based density/LOD only if scene scale requires it. The existing batch's conservative bounding sphere can render offscreen instances.
4. **Improve scheduler** — distinguish input, intentional low-FPS animation and idle; compare stable windows rather than one frame. Preserve visible response to touch; never run hidden rAF loops. Avoid reallocation on repeated resize or no effective resolution change.
5. **Heavy scenes only** — optional BVH for complex pickable mesh geometry, optimized GLB import, worker decoding when supported. No mandatory dependencies or host changes.

## Regression gate

For each change, run the targeted Node tests and test the affected demo on actual WebGL. For mobile performance changes, compare 30 seconds of static view, rotation/zoom, room switching, repeated opening/closing, and background/foreground behavior. The static scene should use no new animation frames after settling; resource counts should return to baseline after scene disposal, excluding Three.js internal caches. Report actual observations with device/browser and quality. Do not claim steady FPS or GPU savings from unit tests.
