# UI brief: faster, more beautiful, cooler (Home · Maps · Army)

I wrote this brief for myself before touching code. Every change in the
redesign has to answer to one of its rules, and every rule has a check you
can measure.

## The goal

Home, the maps and the Army should feel like a premium mobile strategy game.
The world is the hero, the chrome around it is thin and glassy, the numbers that
matter are big, and nothing stutters. A player should be able to read three
things in one second: **how much money I have, how fast it grows, and what to do
next.**

## Rules

1. **The world gets the screen.** On a map screen the top HUD takes at most
   ~20% of the height and the bottom dock at most ~15%. A floating element must
   earn its pixels. Two stacked cream cards over the scene are the main reason
   Home feels cramped today.
2. **One HUD material: glass.** Everything that floats over a 3D scene (balances,
   Boss's order, task card, camera tools) uses one dark translucent glass:
   a deep green-black at about 80%, a 1px light rim on top, radius 14, and
   light text. Cream "paper" cards are for content screens (lists and forms),
   never over the map. Mixing the two is what makes the HUD look pasted on.
3. **Hierarchy through size, not boxes.** Cash is the hero number (24–26px,
   gold). Income and net worth are secondary (14–15px). Labels are 10–11px
   captions. Don't draw a box around something a font size can separate.
4. **Command center, not a list.** The Army landing opens on a hero banner:
   army power as a big number on a deep military gradient, with troops, food and
   net food as chips. The five sections become a 2-column grid of tiles (large
   medallion, title, one status line, badge) that you can scan like a game menu.
   Rows of identical beige cards with truncated copy read as a settings page.
5. **Motion is feedback, never decoration.** Presses respond within 120ms.
   Screens and the 3D scene fade in (180–250ms opacity only). Never animate
   layout. Reduce-motion assigns the final state directly.
6. **First frame first.** The HUD, numbers and dock must paint in the first
   frame. The 3D town mounts *after* the first frame has been shown and
   interactions have settled. Until then a static illustrated backdrop sits
   behind the HUD, and the scene cross-fades in over it. Building a WebGL town
   in the same frame as the screen means a blank or frozen screen on a budget
   phone.
7. **Re-entry is free.** Coming back to Home must not visibly rebuild anything
   that could have been kept. If a rebuild is unavoidable, the backdrop covers it.
8. **Every number is honest.** No `1299.0/min`, no `$0.00` where "not started"
   is the truth. (Already enforced in rounds 35–37; keep it.)

## Checks

- Home: the top HUD height measured in the browser drops (target ≤ 165px at
  390×844 with the Boss's order shown). The HUD paints before the 3D scene does.
- Home boot: fewer long tasks *before the HUD is interactive*. The scene work
  moves after first paint.
- Army landing: the five sections fit on one screen at 390×844 without
  truncated copy.
- No new console errors, tsc clean, the full jest suite passes, the i18n audit
  doesn't regress, and every new string has 10 translations.
