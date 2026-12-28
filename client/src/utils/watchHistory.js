import { SERVERS } from "./videoPlayers.js";

/*
 * "Continue watching" storage.
 *
 * The video plays inside a third-party iframe, so the only way to know how far someone got is
 * the progress events the embed posts to the page (window.postMessage). Entries are kept in
 * localStorage, one per title, and removed once the title is (nearly) finished.
 */

const STORAGE_KEY = "continue_watching";
const MAX_ENTRIES = 20;
// Every title played, finished or not, for the home page's "Since you watched" rows
const LOG_KEY = "watch_log";
const MAX_LOG = 10;
const MIN_SECONDS = 10;      // ignore the first few seconds: probably an accidental click
const FINISHED_RATIO = 0.95; // past this the title counts as watched
const SHORT_VIDEO_RATIO = 0.6; // under this share of the real runtime, the video is incomplete
const MIN_REAL_VIDEO_SECONDS = 60;

// Embed origins we trust progress events from
export const PLAYER_ORIGINS = SERVERS.map(server => server.origin);

const readList = (key) => {
    try {
        const list = JSON.parse(localStorage.getItem(key));
        return Array.isArray(list) ? list : [];
    } catch {
        return [];
    }
};

const writeList = (key, list, max) => {
    try {
        localStorage.setItem(key, JSON.stringify(list.slice(0, max)));
    } catch { /* storage full or unavailable: history just isn't saved */ }
};

const read = () => readList(STORAGE_KEY);
const write = (list) => writeList(STORAGE_KEY, list, MAX_ENTRIES);

const sameTitle = (entry, id, category) => String(entry.id) === String(id) && entry.category === category;

/** Unfinished titles, most recently watched first. */
export const getContinueWatching = () =>
    read()
        .filter((e) => e && e.id && e.duration > 0 && e.time > 0)
        .sort((a, b) => b.updatedAt - a.updatedAt);

export const getEntry = (id, category) => read().find((e) => sameTitle(e, id, category)) ?? null;

export const removeEntry = (id, category) => write(read().filter((e) => !sameTitle(e, id, category)));

const logWatched = ({ id, category, title, poster_path }) => {
    const entry = { id, category, title, poster_path, updatedAt: Date.now() };
    writeList(LOG_KEY, [entry, ...readList(LOG_KEY).filter((e) => !sameTitle(e, id, category))], MAX_LOG);
};

/** Titles played recently, finished or not, newest first (one entry per title). */
export const getRecentlyWatched = () => {
    const byTitle = new Map();
    for (const e of [...readList(LOG_KEY), ...read()]) {
        if (!e?.id || !e.category || !e.title) continue;
        const key = `${e.category}-${e.id}`;
        if (!byTitle.has(key) || byTitle.get(key).updatedAt < e.updatedAt) byTitle.set(key, e);
    }
    return [...byTitle.values()].sort((a, b) => b.updatedAt - a.updatedAt);
};

/** Save (or drop, if finished) the playback position of a title. */
export const recordProgress = ({ id, category, title, poster_path, season, episode, time, duration, ended }) => {
    if (!id || !(duration > 0) || !(time >= 0)) return;

    const finished = ended || time / duration >= FINISHED_RATIO;
    if (!finished && time < MIN_SECONDS) return;

    logWatched({ id, category, title, poster_path });
    if (finished) {
        removeEntry(id, category);
        return;
    }

    const entry = {
        id,
        category,
        title,
        poster_path,
        season: category === "tv" ? season : undefined,
        episode: category === "tv" ? episode : undefined,
        time: Math.floor(time),
        duration: Math.floor(duration),
        updatedAt: Date.now(),
    };
    write([entry, ...read().filter((e) => !sameTitle(e, id, category))]);
};

/**
 * True when a player reports a video far shorter than TMDB's runtime (a cut-off copy from the provider).
 * Anything under a minute is ignored because it is more likely an ad than the title itself.
 */
export const isShortVideo = (durationSeconds, runtimeMinutes) =>
    durationSeconds >= MIN_REAL_VIDEO_SECONDS &&
    runtimeMinutes > 0 &&
    durationSeconds < runtimeMinutes * 60 * SHORT_VIDEO_RATIO;

export const isLongVideo = (durationSeconds, runtimeMinutes) =>
    runtimeMinutes > 0 && durationSeconds > runtimeMinutes * 60 * 1.5 &&
    durationSeconds > (runtimeMinutes + 10) * 60;

// Ignore startup progress from a player that ignored the resume request.
// Once it reaches the bookmark, intentional seeks can be saved again.
export function resumeGuard(entry, category, season, episode) {
    let pending = entry?.time ?? 0;
    return (msg) => {
        if (!pending || (category === 'tv' && (entry.season !== (msg.season ?? season) ||
            entry.episode !== (msg.episode ?? episode)))) return true;
        if (msg.time < pending && !msg.ended) return false;
        pending = 0;
        return true;
    };
}

const toNumber = (value) => {
    if (value === null || value === "") return undefined;
    const n = Number(value);
    return Number.isFinite(n) ? n : undefined;
};

// Only accept the message format emitted by the matching player origin.
export const parsePlayerMessage = (event) => {
    if (!PLAYER_ORIGINS.includes(event.origin)) return null;

    let msg = event.data;
    if (typeof msg === "string") {
        try { msg = JSON.parse(msg); } catch { return null; }
    }

    const server = SERVERS.find(s => s.origin === event.origin);
    let d;
    if (server.id === 'embedheaven' && msg?.type === 'embedheaven:state') {
        // Register and seeked messages can report a requested position before playback.
        if (msg.mediaType === 'tv' && !(toNumber(msg.season) > 0 && toNumber(msg.episode) > 0)) return null;
        d = { ...msg, tmdbId: msg.id, currentTime: msg.position };
    } else if (server.id === 'vidrift' && msg?.type === 'vidrift:progress') {
        d = msg;
    } else if (server.id === 'vidora' && msg?.type === 'PLAYER_EVENT') {
        d = msg.data;
    }
    if (!d || typeof d !== 'object') return null;

    const time = toNumber(d.currentTime);
    const duration = toNumber(d.duration);
    if (!(time >= 0) || !(duration > 0)) return null;

    return {
        tmdbId: d.tmdbId,
        mediaType: d.mediaType,
        season: toNumber(d.season),
        episode: toNumber(d.episode),
        time,
        duration,
        ended: d.event === 'ended',
    };
};
