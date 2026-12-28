import test from "node:test";
import assert from "node:assert/strict";
import { createPlayer, getServer, SERVERS } from "../src/utils/videoPlayers.js";
import { isLongVideo, parsePlayerMessage, resumeGuard } from "../src/utils/watchHistory.js";

const [vidrift, vidora, embedheaven] = SERVERS;
const show = { id: "1396", category: "tv", season: 1, episode: 2 };
const entry = { season: 1, episode: 2, time: 301 };
const progress = { tmdbId: "1396", mediaType: "tv", season: 1, episode: 2, currentTime: 301, duration: 3480 };

test("server selection uses only the saved choice, defaulting to Server 1", () => {
    assert.equal(getServer(null), vidrift);
    assert.equal(vidrift.label, "Server 1");
    assert.equal(vidora.label, "Server 2");
    for (const server of SERVERS) assert.equal(getServer(server.id), server);
});

test("resume protects a matching bookmark until playback catches up", () => {
    const canSave = resumeGuard(entry, "tv", 1, 2);
    assert.equal(canSave({ time: 11 }), false);
    assert.equal(canSave({ time: 12, episode: 3 }), true);
    assert.equal(canSave({ time: 300 }), false);
    assert.equal(canSave({ time: 302 }), true);
    assert.equal(canSave({ time: 45 }), true);
    assert.equal(resumeGuard(entry, "movie")({ time: 11 }), false);
    assert.equal(resumeGuard(null, "movie")({ time: 11 }), true);
});

test("runtime checks tolerate minor edits and missing metadata", () => {
    assert.equal(isLongVideo(3921, 24), true);
    assert.equal(isLongVideo(1478, 24), false);
    assert.equal(isLongVideo(3921, null), false);
    assert.equal(isLongVideo(540, 5), false);
});

test("VidRift sets 1080p once after playback, leaving manual choices alone", () => {
    const calls = [];
    const source = { postMessage: (...args) => calls.push(args) };
    const state = { type: "vidrift:state", quality: "auto", paused: false,
        qualities: [{ label: "1080p", value: "2" }] };
    const player = createPlayer(vidrift, show);
    player.onMessage({ ...state, paused: true }, source);
    player.onMessage({ ...state, qualities: [] }, source);
    createPlayer(vidrift, show).onMessage({ ...state, quality: "1" }, source);
    assert.deepEqual(calls, []);
    player.onMessage(state, source);
    player.onMessage(state, source);
    assert.deepEqual(calls, [[{ type: "vidrift:set", quality: "2" }, vidrift.origin]]);
});

test("retired preferences fall back to VidRift without trusting old players", () => {
    for (const [name, host] of [["vidlink", "vidlink.pro"], ["vidzee", "player.vidzee.wtf"], ["vsembed", "vsembed.ru"]]) {
        assert.equal(getServer(name).id, "vidrift");
        assert.equal(parsePlayerMessage({ origin: "https://" + host, data: { type: "PLAYER_EVENT", data: progress } }), null);
    }
    assert.equal(getServer("vidrift"), vidrift);
});

test("EmbedHeaven is third and resumes only the matching movie or episode", () => {
    assert.equal(getServer("embedheaven"), embedheaven);
    assert.equal(embedheaven.label, "Server 3");
    assert.equal(createPlayer(embedheaven, show, entry).src,
        "https://player.embedheaven.st/tv/1396/1/2?autoplay=1&autoSubs=1&subLang=en&progress=301");
    assert.equal(createPlayer(embedheaven, { ...show, episode: 3 }, entry).src,
        "https://player.embedheaven.st/tv/1396/1/3?autoplay=1&autoSubs=1&subLang=en");
    assert.equal(createPlayer(embedheaven, { id: 27205, category: "movie" }, { time: 67.9 }).src,
        "https://player.embedheaven.st/movie/27205?autoplay=1&autoSubs=1&subLang=en&progress=67");
});

test("Vidora embeds the saved position only for the matching episode", () => {
    assert.equal(createPlayer(vidora, show, entry).src, "https://vidora.ac/tv/1396/1/2?startAt=301");
    assert.equal(createPlayer(vidora, { ...show, season: 2 }, entry).src, "https://vidora.ac/tv/1396/2/2");
    assert.equal(createPlayer(vidora, { id: 27205, category: "movie" }, { time: 67 }).src,
        "https://vidora.ac/movie/27205?startAt=67");
});

test("VidRift receives resume on load only for the matching episode and exact origin", () => {
    const calls = [];
    const frame = { contentWindow: { postMessage: (...args) => calls.push(args) } };
    const player = createPlayer(vidrift, show, entry);
    assert.equal(player.src, "https://embed.vidrift.net/embed/tv/1396/1/2?sub=en");
    player.onLoad(frame);
    createPlayer(vidrift, { ...show, episode: 3 }, entry).onLoad(frame);
    assert.deepEqual(calls, [
        [{ type: "vidrift:get-state" }, vidrift.origin],
        [{ type: "vidrift:resume", currentTime: 301 }, vidrift.origin],
        [{ type: "vidrift:get-state" }, vidrift.origin],
    ]);
});

test("all provider formats yield the same progress and reject mismatched messages", () => {
    const nested = { type: "PLAYER_EVENT", data: { ...progress, event: "timeupdate" } };
    const flat = { type: "vidrift:progress", ...progress };
    const expected = { tmdbId: "1396", mediaType: "tv", season: 1, episode: 2, time: 301, duration: 3480, ended: false };
    assert.deepEqual(parsePlayerMessage({ origin: vidora.origin, data: JSON.stringify(nested) }), expected);
    const state = { type: "embedheaven:state", id: "1396", mediaType: "tv", season: 1, episode: 2,
        position: 301, duration: 3480 };
    assert.deepEqual(parsePlayerMessage({ origin: embedheaven.origin, data: state }), expected);
    for (const data of [flat, nested, { ...state, type: "embedheaven:seeked" },
        { ...state, episode: undefined }, { ...state, position: -1 }]) {
        assert.equal(parsePlayerMessage({ origin: embedheaven.origin, data }), null);
    }
    assert.equal(parsePlayerMessage({ origin: vidora.origin, data: state }), null);
    assert.deepEqual(parsePlayerMessage({ origin: vidrift.origin, data: flat }), expected);
    assert.equal(parsePlayerMessage({ origin: vidora.origin, data: flat }), null);
    assert.equal(parsePlayerMessage({ origin: vidrift.origin, data: nested }), null);
    assert.equal(parsePlayerMessage({ origin: vidrift.origin, data: { ...flat, duration: 0 } }), null);
});

test("VidRift waits for English, prefers a dedicated track and respects later manual choices", () => {
    const calls = [];
    const source = { postMessage: (...args) => calls.push(args) };
    const player = createPlayer(vidrift, show);
    const state = { type: "vidrift:state", audio: "5", audios: [{ value: "5", label: "Hindi" }] };
    player.onMessage(state, source);
    assert.equal(calls.length, 0);
    state.audios.push({ value: "2", label: "Japanese, English" }, { value: "0", label: "English (US)" });
    player.onMessage(state, source);
    player.onMessage(state, source);
    assert.deepEqual(calls, [[{ type: "vidrift:set", audio: "0" }, vidrift.origin]]);
    const alreadyEnglish = createPlayer(vidrift, show);
    alreadyEnglish.onMessage({ ...state, audio: "0" }, source);
    alreadyEnglish.onMessage(state, source);
    assert.equal(calls.length, 1);
});

test("VidRift tries its alternate source once for Hindi-only Orion before playback", () => {
    const calls = [];
    const source = { postMessage: message => calls.push(message) };
    const player = createPlayer(vidrift, show);
    const state = {
        type: "vidrift:state", server: "orion", servers: [{ value: "bigbang" }],
        source: "0", sources: [{ label: "Orion Hindi" }], audios: [], duration: 3600, paused: true,
    };
    player.onMessage({ ...state, paused: false }, source);
    player.onMessage({ ...state, sources: [{ label: "Orion English" }] }, source);
    assert.equal(calls.length, 0);
    player.onMessage(state, source);
    player.onMessage(state, source);
    player.onMessage({ ...state, server: "bigbang", audio: "0", audios: [{ value: "1", label: "English, French" }] }, source);
    assert.deepEqual(calls, [{ type: "vidrift:set", server: "bigbang" }, { type: "vidrift:set", audio: "1" }]);
});
