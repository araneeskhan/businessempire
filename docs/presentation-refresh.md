# Shared Presentation Refresh

The town's scenery-first treatment extends to Empire, Portfolio, HQ, Crime,
Legal and the local/online Army hubs, plus Settings and its language page.
District backgrounds are decorative Three.js views with native text and
controls above them. Only the focused district creates its graphics view;
decorative district scenes render a still frame rather than a continuous loop.

## Shared Components

- Nunito supplies readable headings, body text, numbers and control labels.
  Script-specific font fallbacks and literal player text remain intact.
- Cards use lighter neutral surfaces, inset bevels and a thin edge. Corner
  hardware is opt-in, reserved for framed dialogs rather than every card.
- Panel headers use a small material accent and an icon socket instead of a
  full saturated title bar. Button materials keep their semantic colours;
  bright gold/orange surfaces use dark primary ink.
- Buttons preserve press depth and reduced-motion behaviour. Text can increase
  a control's minimum height rather than overflowing. Icon controls get touch
  slop, web titles and keyboard focus outlines without changing face size.
- Tabs use an open track with one raised selection, retaining translated labels,
  badges and tab semantics.
- Modal3D bounds its content using viewport height, safe areas and measured
  footer height. Long content scrolls while the footer remains pinned. Required
  dialogs ignore system Back; explicit dismissible close actions are preserved.

## Profile

The identity section is unframed, with a larger literal empire name, avatar,
rank and compact XP track. Financial and career statistics use open layouts.
Account actions, authentication, cloud-save conflict safeguards and reset
confirmations keep their original logic. The editor keeps its keyboard-safe
footer; character choices switch to two columns on narrow phones.

## Verification Boundaries

Jest covers control semantics, dialog sizing, ornaments, contrast, localization,
district focus and existing navigation. Playwright captures fresh isolated guest
sessions rather than altering the user's preview save or preferences. Native
keyboard behaviour, screen readers and low-end device rendering still require
physical-device testing. This shared pass does not claim bespoke new artwork or
an individually redesigned layout for every older custom screen and modal.
