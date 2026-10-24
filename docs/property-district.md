# Interactive Property District

Properties now opens in a full-width, selectable Three.js district. All twelve catalog types have procedural models, including apartments, offices, malls, hotels, casinos, airports, orbital facilities, yachts, islands and industrial sites. No new art downloads or database changes are required.

The district uses the entire screen, with a fixed camera and safe-area-aware HUD over the scenery. Its own Back, Home and List controls replace the outer Empire header and return dock while this view is open. Tall towers occupy the back row; the skyscraper has a substantially taller stepped glass silhouette, while the mall has a broad atrium, storefronts, awnings and parking. Continuous rolling terrain, river edges, planted sidewalks, benches, lamps and illuminated entrances provide the surroundings. Dragging and wheel input do not move this view.

## Gameplay Integration

Each plot represents one property type, not one unit. Its label shows the owned count or the next purchase price. Search matches both the selected language and the English catalog name. The Owned filter and district pagination keep large empires usable; normal screens draw six types, narrow phones draw four, and short screens draw three. The List control retains bulk buying, discounts, market events and district management. Active tutorials stay in List so existing coachmarks continue to work.

Selecting either a building mesh or its accessible label opens the existing management dialog. The district version adds a focused 3D preview and a prominent refurbishment control. Buying, upgrading, repairs, prices, work queues and completion timers still use the existing property store actions. There is no separate 3D economy or ownership state.

Early upgrade levels add floors to tower-style buildings, capped for camera framing. Low condition changes the facade, and active purchase, upgrade or refurbishment jobs add scaffolding. Counts remain labels rather than spawning thousands of meshes. Visual state refreshes after existing jobs finish.

## Rendering And Safety

Web uses Three.js WebGL; Android/iOS use the existing Expo GL integration. Repeated windows, trees and building parts use instanced geometry. Lighting and shadows render on demand, not in an idle animation loop. Only visual changes rebuild models; cash and income updates do not. Models dispose their geometry, instance buffers and materials when replaced. Background/focus changes pause scene activity, and graphics failures offer Retry and List without touching progress.

All district labels, filtering, paging and accessibility commands follow the game language. Physical scene coordinates remain LTR under Arabic/Urdu, while text retains the language's reading direction. Theme colors use the existing light/dark setting.

## Verification

```powershell
node scripts/test-property-scene.cjs
npx jest --runInBand --silent propertyDistrict PropertyDistrict propertyWork Localization
npx tsc --noEmit
```

The renderer checks cover all twelve model types, both themes, portrait/wide layouts, geometry budgets, relative building proportions, resource disposal, camera framing, raycast selection and live model replacement. Browser checks use disposable guest saves, never the user's current browser data. Physical Android/iOS performance, touch selection and GL recovery remain device-test requirements.
