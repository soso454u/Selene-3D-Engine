# Changelog

## 0.2.2

- Prepare watercolor sprites, cutout edges and texture sizes offline. Keep the source paintings and ship ready-to-use WebP files. Only rebuilding artwork requires Sharp.
- Select files by object and quality before download, share individual textures across scenes and replace four-way canvas duplication with mirrored sampling. Adjust meadow foliage tint and cutout edges.
- Add asset regressions and a standalone WebGL camera, idle and disposal check. Record local Chrome results and remaining device checks in docs/PERFORMANCE.md.
- Preserve SSF v1 and the public engine API. No new runtime dependencies.

## 0.2.1

- Avoid duplicate WebGL drawing-buffer reallocations and redundant ResizeObserver renders.
- Add focused performance reference and mobile-device regression criteria.

## 0.2.0

- Deterministic continuous height fields with matching chunk boundary normals, texture coordinates and paint masks.
- Watercolor terrain texture blending via Three.js standard materials; organic soil and pond patches.
- Instanced undergrowth, quality-specific texture sizes, atlas-group lazy loading.
- Mobile quality profiles, pixel-budget cap, adaptive DPR, animation-only FPS cap, and render diagnostics.
- Preserve SSF v1; abort scene signal on unload and replacement; fix illustration object scaling.
- Automated checks for seam continuity, patch normals, shader integration, batch disposal and adaptive resolution.

Limitations: actual WebGL shader compilation and iPhone Safari performance require device testing. Demo does not include full farm game or dynamic expansion UI.

## 0.1.0

- Scene registry, transactional asynchronous scene switching, reference-counted assets, scoped resources, orbit controls and strict SSF v1.
- Watercolor farm and room examples.
