# movieStreamer

React + Vite app in `client/`. Movies and TV come from TMDB; the video plays inside a third-party
embed iframe on the watch page (`client/src/pages/Watch/WatchPage.jsx`).

## Video servers

The watch page offers three providers. The last manual selection in `player_server`
wins. Without a valid preference, all titles open on VidRift. Never switch providers without a click.

| Label | Provider | Playback and resume |
|---|---|---|
| Server 1 | VidRift (`embed.vidrift.net`) | Uses `/embed/movie/{id}` or `/embed/tv/{id}/{season}/{episode}` with `?sub=en`. Requests `vidrift:get-state` to prefer English audio once per load via `vidrift:set`. Tries BigBang for Hindi-only Orion before playback. Requests 1080p once when available on Auto. Posts flat `vidrift:progress` events. Send `vidrift:resume` with `currentTime` to the exact origin on iframe load. |
| Server 2 | Vidora (`vidora.ac`) | Uses `/movie/{id}` or `/tv/{id}/{season}/{episode}` with `?startAt={seconds}` for resume. Posts `PLAYER_EVENT` with nested `data`. |
| Server 3 | VidLink (`vidlink.pro`) | Former Server 1. Uses `/movie/{id}` or `/tv/{id}/{season}/{episode}` with `autoplay=false`, optional `startAt` and TV `nextbutton=true`. Posts nested `PLAYER_EVENT`. Resume can be inconsistent and captions may be missing on some anime episodes. |

Keep Servers 1 and 2 sandboxed. All three providers opened extra tabs in unrestricted Chrome tests.
VidLink refuses the sandbox. Only load its unsandboxed iframe after explicit approval via Load VidLink.
A saved preference, returning from another server or an incomplete-video fallback must never skip the warning.
The sandbox allows scripts, same-origin access and presentation, with no popup or top-navigation permission.
Quality and audio tracks vary by title and source.

Offer a temporary switch between sandboxed providers after 22 seconds without progress or when the runtime looks wrong. A duration over 150% of the expected runtime and more than 10 minutes longer is suspicious. Skip progress writes for those streams. Protect a matching bookmark against early progress events until playback catches up.

`client/src/utils/videoPlayers.js` defines the active servers, their origins and how to resume.
`client/src/utils/watchHistory.js` derives `PLAYER_ORIGINS` from that list. A new provider must
report progress and have a matching parser in `parsePlayerMessage`. Check the frame source,
origin and TMDB ID before saving. Test switching both ways and reloading a saved episode.

## Retired servers

Keep these for reference only. They are no longer trusted message origins.

| Former label | Provider | Integration and reason for retirement |
|---|---|---|
| Server 2 | VidZee (`player.vidzee.wtf`) | Same paths under `/embed`. Former anime default for Japanese animated series (genre 16). Autoplay and browser-managed resume, fixed 720p on anime in earlier tests. The frame redirected to advertising pages in visible Chrome. |
| Server 3 | vsembed (`vsembed.ru`) | Same paths under `/embed` with `ds_lang=en` and optional `startAt`. Used `player_status`, `player_progress`, `player_duration` and `player_info` inside `PLAYER_EVENT.data`. No usable video or progress in the latest tests. |

## Old options

Providers that were used before or tested and dropped. Kept here so they are not re-tested by accident.

- **VidFast** (`vidfast.vc`; `vidfast.pro` redirects there). Was Server 2 until it was replaced by VidZee.
  Event shape is the same as VidLink's. Notes from when it was in use:
  - Load it from `vidfast.vc` directly: `vidfast.pro` redirects there, which adds a round trip and moves
    the player to an origin the iframe's `allow="fullscreen"` was not granted to, so fullscreen did nothing.
  - URL format: `https://vidfast.vc/movie/{tmdb}?autoPlay=false&theme=e50914&startAt={s}` and
    `https://vidfast.vc/tv/{tmdb}/{season}/{episode}?autoPlay=false&nextButton=true&theme=e50914&startAt={s}`.
  - No anime route.
  - Showed no `<video>` under automated Chrome (it may refuse to run under automation), so it was not
    measured in the provider tests.
  - To bring it back: add `{ id: 'vidfast', label: ... }` to `SERVERS`, a branch in `videoSourceLink`,
    and `https://vidfast.vc` and `https://vidfast.pro` to `PLAYER_ORIGINS`.

Tested in a provider comparison (movie, TV and anime, Inception / Breaking Bad S1E1 / Frieren S1E1) and
not adopted:

- **VidNest** (`vidnext.pro`): loaded all three at full length. Events are a flat
  `{ source: "vidnest-player" | "vidnext-player", event, currentTime, duration }` with no `type` wrapper
  and no TMDB id or episode, so `parsePlayerMessage` needs a branch for it. Resume works with `?t=1h5m30s`.
  Controls are small (about 23-25px targets).
- **Vidy** (`vidy.st`): played movie and TV, but no video for the anime episode.
- **vidsrc.mov**: plays, but sends no progress events, so "Continue watching" would not work.
- **BingeAPI** (`bingeapi.st`), **VidGold** (`player.vidgold.net`): no `<video>` found under automated Chrome.
- **Videasy** and **VidCore**: wrappers that nest the real player in a sandboxed iframe, which the player
  detects and refuses to run in.
