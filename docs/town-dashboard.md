# Interactive Town Dashboard

## Current Experience

Home is a full-bleed Three.js settlement, not the previously generated background picture. Seven independently modelled landmarks open the existing Empire, Portfolio, HQ, Crime, Army, Legal and dashboard-overview screens. The underlying navigator keeps its existing route names and feature state; its visible tab strip is replaced by Return to Town on destination screens. The drawer remains available from the existing HUD.

The town contains a watermill, castle, bank, market, tavern, courthouse and barracks. Its landscape uses deterministic terrain, a lowered river channel, winding paths, stone paving, a bridge, gardens, mixed woodland and hills. Models have tiled roofs, timber details, windows and lanterns. Day/night lighting, cached environment shadows and warm night lights share the player's existing skin preference.

Building signs are projected from the camera rather than positioned over a flat picture. Building meshes also support raycast navigation. Signs retain translated names, notification counts, keyboard access and tutorial targets. Dragging turns the camera; zoom and recenter controls have translated accessible names. Physical world coordinates do not mirror for Arabic or Urdu.

The transparent HUD overlays identity, actions, XP and three resource values directly on the landscape. A noninteractive top fade and text shadows preserve contrast without a solid rectangular board or dividing border. Its measured height reserves camera space for buildings and offsets the zoom controls; the world still renders behind the header. Its small text uses the already bundled Nunito family, with system fonts retained for the relevant scripts. Notification badges cap visually at 9+ so they do not crowd the top edge. World is available inside the scene and drawer rather than duplicated in the top action row. Nameplates use smaller visible faces inside fixed, accessible touch areas; labels are not rendered into the 3D texture or translated as player data.

## Runtime Boundaries

- Web uses a native canvas and Three.js WebGLRenderer.
- Android/iOS use the same scene through Expo GL. A new native build is required to include the added `expo-gl` module; this is not an OTA-only feature for an older binary.
- If graphics initialization fails, a scrollable destination menu keeps the existing game reachable. It does not pretend a static image is the live scene.
- Reduced motion renders a still scene while preserving camera controls. Render loops pause on screen blur, app backgrounding and web page hiding.
- Scene geometry, materials, textures and the renderer are disposed when replaced or unmounted. Pixel density is capped on web. Static geometry is batched by material, and static shadows are cached; animated details do not leave frozen shadows behind.
- The town is presentation/navigation only. It does not change business ownership, balances, troops, cloud saves or multiplayer visibility.

## Maintenance

`src/components/town/townModel.ts` owns geometry; `townEngine.ts` owns the camera, picking, animation and disposal. Platform scene components own graphics contexts and input. `src/data/townLandscape.ts` owns deterministic geography. `TownHub.tsx` owns accessible signs, resource counters and controls.

`node scripts/test-town-scene.cjs` checks real Three.js geometry, navigation raycasts, camera bounds, reset, reduced-motion rendering and disposal without requiring a GPU. Jest covers terrain invariants, translations, sign navigation and tutorial registration. Browser QA must additionally inspect screenshots and nonblank canvas pixels at mobile, desktop and landscape sizes, and exercise building navigation, rotation, zoom, reduced motion and context loss.

Native device rendering, temperature/battery behaviour and low-end Android performance still require physical-device testing before release. Passing browser checks is not a substitute for this.

The generated town image in `assets/town/empire-town.webp` is retained as an unused concept asset. `game-emblems.webp` is the original illustrated icon atlas used by the shared game skin. No reference-image watermark or UI text is included in these assets.
