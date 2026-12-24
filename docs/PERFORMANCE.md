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
- Texture groups load only when requested. Source WebP remains compressed during download, but typically decodes to uncompressed texture pixels. Derived image downsizing is not a download-size reduction.

These are design/automated-test properties, not measured phone FPS.

## Priority next steps

1. **Baseline real devices** — test iPhone Safari / iOS PWA and desktop Chrome/Safari using the same camera route, quality setting and scene. Record first visible frame, p50/p95 active frame interval, calls, triangles, texture dimensions, context losses, and memory where available. No continuous debug overlay polling in production. Compare after repeated mount/load/unload, and make sure chat scrolling/streaming is unaffected.
2. **Asset pipeline** — pre-split/alpha-clean/resize atlases during development; select a small variant before downloading. Avoid per-session full atlas processing on UI thread. Audit texture memory separate from compressed network bytes. Experiment with KTX2 for appropriate static assets with a high-quality fallback; inspect watercolors and alpha edge quality visually before adoption.
3. **Native spatial batching** — partition scattered plants by terrain chunk and material, skip meshes out of view, test chunk sizes. Keep original soft-painting tree sprites. Measure overdraw; add distance-based density/LOD only if scene scale requires it. The existing batch's conservative bounding sphere can render offscreen instances.
4. **Improve scheduler** — distinguish input, intentional low-FPS animation and idle; compare stable windows rather than one frame. Preserve visible response to touch; never run hidden rAF loops. Avoid reallocation on repeated resize or no effective resolution change.
5. **Heavy scenes only** — optional BVH for complex pickable mesh geometry, optimized GLB import, worker decoding when supported. No mandatory dependencies or host changes.

## Regression gate

For each change, run the targeted Node tests and test the affected demo on actual WebGL. For mobile performance changes, compare 30 seconds of static view, rotation/zoom, room switching, repeated opening/closing, and background/foreground behavior. The static scene should use no new animation frames after settling; resource counts should return to baseline after scene disposal, excluding Three.js internal caches. Report actual observations with device/browser and quality. Do not claim steady FPS or GPU savings from unit tests.
