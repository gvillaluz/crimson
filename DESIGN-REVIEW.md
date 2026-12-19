# Crimson

The approved design study is saved on the local branch **prototype/crimson-approved** at **631beef**. It compares the earlier concepts with the chosen Charcoal and Ice design.

- Charcoal anchors the glass surfaces. Ice marks navigation, focus, ratings and discovery controls. Crimson marks the logo, Watch action and playback progress.
- Home, Movies and TV Series share a fixed rotating backdrop and full-width rows. Scrolling fades the copy and dims the artwork. Desktop also blends in blur. Favorites keeps its grid.
- The main navigation stays visible during a 240 ms page fade. Reduced motion disables that fade.
- Search suggests titles after two characters. Movies and TV Series search their own catalogs. Other pages search across both.

## Compact navigation

At 1024px and below, keep Crimson and Search at the top. Move Home, Movies, TV Series and Favorites into a floating bar that stays visible during browsing and on Details. Hide the bar during full-screen search and playback. Keep desktop navigation unchanged.

On Details at 576px and below, restore the poster sizing from commit `8098d68`. Use the full available width with a 520px height cap, and a 420px image box at 375px and below. Keep the full artwork visible even if Watch moves below the fold.

Implemented (Option B). Only the current destination expands to show its name. A single Ice Blue highlight slides between destinations and moves instantly when reduced motion is enabled.

## Details page

Cinematic, implemented. There is no panel. The title's backdrop spans the full width behind the navbar and the title, darkened on the reading side, and fades into charcoal before the trailer. The title is larger, the tagline is Ice, the facts are muted and "More like this" has a Crimson marker.
