# movieStreamer

## Video players

VidRift is the default. Vidora is Server 2 and [EmbedHeaven](https://www.embedheaven.st/docs/) is Server 3.
VidRift and EmbedHeaven are sandboxed with scripts, same-origin access and presentation.
VidRift also gets `allow-popups` for its playback check. New tabs inherit its sandbox.
Vidora refuses sandboxed playback. It loads without a sandbox only after **Load Vidora**
approval for the selected title or episode. It may open ads or redirect the page.
EmbedHeaven requests English captions automatically. Quality and audio depend on the source.
The player reports `embedheaven:state` with a position in seconds. The app passes a matching
bookmark back as `progress` and uses the current episode when validating TV progress.

## VidLink integration history

VidLink was Server 1 and later Server 3. It refused playback under the strict sandbox and opened
extra tabs in unrestricted tests. Its origin is no longer trusted and a saved `vidlink` preference
falls back to VidRift.

- Movies used `https://vidlink.pro/movie/{tmdbId}?autoplay=false&startAt={seconds}`.
- TV used `https://vidlink.pro/tv/{tmdbId}/{season}/{episode}?autoplay=false&nextbutton=true&startAt={seconds}`.
- Omit `startAt` without a matching bookmark. Resume was inconsistent and some anime lacked captions.
- The `PLAYER_EVENT` payload nested the fields in `data`. The TMDB ID came from `mtmdbId ?? tmdbId ?? id`.
  Other fields were `mediaType`, `season`, `episode`, `currentTime`, `duration` and `event`.
- The former unsandboxed version required explicit **Load VidLink** approval before creating the frame.
  A saved preference, a return from another server, a reload or a fallback could never bypass the warning.
  Keep the current strict sandbox and recheck compatibility before considering reactivation.

## React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react/README.md) uses [Babel](https://babeljs.io/) for Fast Refresh
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react-swc) uses [SWC](https://swc.rs/) for Fast Refresh

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript and enable type-aware lint rules. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.
