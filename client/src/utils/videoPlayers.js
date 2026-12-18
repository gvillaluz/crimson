export const SERVERS = [
    { id: 'vidrift', label: 'Server 1', origin: 'https://embed.vidrift.net' },
    { id: 'vidora', label: 'Server 2', origin: 'https://vidora.ac' },
    { id: 'vidlink', label: 'Server 3', origin: 'https://vidlink.pro' },
];

export function getServer(id) {
    return SERVERS.find(server => server.id === id) ?? SERVERS[0];
}

// VidRift reports selectable audio IDs asynchronously. Prefer a dedicated English
// track, then an English-first label, then a multilingual option listing English.
function englishTrack(tracks) {
    const english = /\b(?:english|eng|en)\b/i;
    const choices = tracks.filter(t => t && /^\d+$/.test(t.value) && typeof t.label === 'string' && english.test(t.label));
    return choices.find(t => !t.label.includes(',')) ??
        choices.find(t => english.test(t.label.split(',')[0])) ?? choices[0];
}

export function createPlayer(server, { id, category, season, episode }, entry) {
    const series = category === 'tv';
    const path = series ? `tv/${id}/${season}/${episode}` : `movie/${id}`;
    const matches = entry && (!series || (entry.season === season && entry.episode === episode));
    const time = matches && Number.isFinite(entry.time) ? Math.floor(entry.time) : 0;

    if (server.id === 'vidrift') {
        let audioChosen = false;
        let retryAfterClick = false;
        let triedAlternate = false;
        let qualityChosen = false;
        return {
            src: `${server.origin}/embed/${path}?sub=en`,
            onLoad(frame) {
                audioChosen = false;
                retryAfterClick = false;
                triedAlternate = false;
                qualityChosen = false;
                frame.contentWindow.postMessage({ type: 'vidrift:get-state' }, server.origin);
                if (time > 0) {
                    frame.contentWindow.postMessage({ type: 'vidrift:resume', currentTime: time }, server.origin);
                }
            },
            onMessage(data, source) {
                // Wait for playback so audio/source changes settle before setting quality.
                if (!qualityChosen && data?.type === 'vidrift:state' && data.paused === false &&
                    Array.isArray(data.qualities)) {
                    const hd = data.qualities.find(q => q?.label === '1080p');
                    if (hd) {
                        qualityChosen = true;
                        if (data.quality === 'auto') {
                            source.postMessage({ type: 'vidrift:set', quality: hd.value }, server.origin);
                        }
                    }
                }
                // Some sessions require a real interaction before accepting commands.
                if (data?.type === 'vidrift:command-error' && data.command === 'set' &&
                    data.reason === 'click-required' && audioChosen && !retryAfterClick) {
                    retryAfterClick = true;
                    audioChosen = false;
                    return;
                }
                if (audioChosen || data?.type !== 'vidrift:state' || !Array.isArray(data.audios) ||
                    (retryAfterClick && data.paused !== false)) return;
                const track = englishTrack(data.audios);
                if (!track) {
                    // Orion can expose only its Hindi stream until the audio menu opens.
                    // Try VidRift's multi-audio source once, before playback starts.
                    const current = data.sources?.[data.source]?.label;
                    if (!triedAlternate && data.server === 'orion' && data.paused && data.duration > 0 &&
                        data.audios.length === 0 && /\bhindi\b/i.test(current) &&
                        Array.isArray(data.servers) && data.servers.some(s => s?.value === 'bigbang')) {
                        triedAlternate = true;
                        source.postMessage({ type: 'vidrift:set', server: 'bigbang' }, server.origin);
                    }
                    return;
                }

                // Apply once per load so a viewer can subsequently choose any language.
                audioChosen = true;
                if (String(data.audio) !== String(track.value)) {
                    source.postMessage({ type: 'vidrift:set', audio: track.value }, server.origin);
                }
            },
        };
    }

    if (server.id === 'vidlink') {
        const options = new URLSearchParams({ autoplay: 'false' });
        if (series) options.set('nextbutton', 'true');
        if (time > 0) options.set('startAt', String(time));
        return { src: `${server.origin}/${path}?${options}` };
    }

    const start = time > 0 ? `?startAt=${time}` : '';
    return { src: `${server.origin}/${path}${start}` };
}
