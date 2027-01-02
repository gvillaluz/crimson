import { formatCount, formatRelease } from '../../utils/titleMetadata';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { useAppNavigation } from '../../hooks/useAppNavigation';
import './WatchPage.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import { getEpisodesBySeason, getVideoById } from '../../services/serviceAPI';
import { convertRuntime } from '../../utils/DurationUtils';
import { getEntry, isLongVideo, isShortVideo, parsePlayerMessage, recordProgress, resumeGuard } from '../../utils/watchHistory';
import WatchPageRelated from './components/WatchPageRelated';
import { FaExclamationTriangle, FaFilm, FaPlay, FaStar, FaArrowLeft, FaHome, FaChevronDown, FaChevronUp } from 'react-icons/fa';
import LoadingState from '../../components/LoadingState';
import EmptyState from '../../components/EmptyState';
import { SkeletonGrid } from '../../components/Skeletons';
import { createPlayer, getServer, SERVERS } from '../../utils/videoPlayers';

const playerSandbox = 'allow-scripts allow-same-origin allow-presentation';
// VidRift checks for popup support on interaction. New tabs inherit the sandbox.
const vidriftSandbox = playerSandbox + ' allow-popups';

const WatchPage = () => {
    const { id, category } = useParams();
    return <WatchTitle key={category + id} id={id} category={category} />;
};

const WatchTitle = ({ id, category }) => {
    const navigate = useNavigate();
    const { goBack, backStack } = useAppNavigation();
    const [detail, setDetail] = useState();
    const [episode, setEpisode] = useState(1);
    const [episodes, setEpisodes] = useState(null);
    const [season, setSeason] = useState(1);
    const [genres, setGenres] = useState(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState("");
    const [reloadKey, setReloadKey] = useState(0);
    const [isOpen, setIsOpen] = useState(false);
    const [isOpenOverview, setIsOpenOverview] = useState(false);
    const [selection, setSelection] = useState(() => {
        try {
            return localStorage.getItem('player_server');
        } catch {
            return null;
        }
    });
    const server = getServer(selection);

    const isSeries = category === 'tv' ? true : false;

    const playerRef = useRef(null);
    const lastSavedRef = useRef(0);
    // Incomplete videos: providers sometimes serve a cut-off copy, and a reload often gets the full one
    const [playerAttempt, setPlayerAttempt] = useState(0);
    const [notice, setNotice] = useState('');
    const startupTimer = useRef(null);
    const retriedRef = useRef(false);
    const reloadingRef = useRef(false);
    // Snapshot the saved position on a switch. Progress writes must not reload the iframe.
    const player = useMemo(() => {
        const entry = getEntry(id, category);
        return {
            ...createPlayer(server, { id, category, season, episode }, entry),
            canSave: resumeGuard(entry, category, season, episode),
        };
    }, [server, id, category, season, episode]);

    // Approval belongs to this player only, never to the saved server preference.
    const [approvedPlayer, setApprovedPlayer] = useState(null);
    const needsApproval = server.id === 'vidora' && approvedPlayer !== player;
    const sandbox = server.id === 'vidora' ? undefined
        : server.id === 'vidrift' ? vidriftSandbox : playerSandbox;

    useEffect(() => {
        if (loading || loadError || needsApproval) return;
        // Cross-origin players don't reliably expose failures. A paused viewer can ignore this.
        startupTimer.current = setTimeout(() => {
            setNotice(current => current || 'Having trouble starting the video?');
        }, 22000);
        return () => clearTimeout(startupTimer.current);
    }, [loading, loadError, player, playerAttempt, needsApproval]);

    useEffect(() => {
        const loadMovieDetail = async () => {
            setLoading(true);
            setLoadError("");
            let data;
            try {
                data = await getVideoById(id, category);
            } catch (err) {
                setLoadError(err.message || "Unable to load video details right now.");
                setLoading(false);
                return;
            }

            setDetail(data);
            setGenres(data.genres);

            if (isSeries) {
                try {
                    const saved = JSON.parse(localStorage.getItem(`progress_${id}`));
                    if (Number.isInteger(saved?.season) && saved.season > 0 &&
                        Number.isInteger(saved.episode) && saved.episode > 0) {
                        setSeason(saved.season);
                        setEpisode(saved.episode);
                    }
                } catch { /* Keep S1 E1 when the bookmark is unreadable. */ }
            }

            setLoading(false);
        }

        loadMovieDetail();
    }, [id, category, isSeries, reloadKey]);

    useEffect(() => {
        let cancelled = false;
        const getEpisodes = async () => {
            if (isSeries) {
                setEpisodes(null);
                try {
                    const episodesResult = await getEpisodesBySeason(id, season);
                    const today = new Date();

                    const episodeList = (episodesResult?.episodes ?? [])
                        .filter(ep =>
                            ep.air_date &&
                            new Date(ep.air_date) <= today
                        ).map((ep, index) => ({
                            ...ep,
                            vidsrcEpisode: index + 1
                        }));

                    if (!cancelled) setEpisodes(episodeList);
                } catch {
                    if (!cancelled) setEpisodes([]);
                }
            }
        }

        getEpisodes();
        return () => { cancelled = true; };
    }, [id, season, isSeries]);

    // Save how far the viewer got, from the progress events the embedded player posts to this page
    useEffect(() => {
        const onMessage = (event) => {
            if (!playerRef.current || event.source !== playerRef.current.contentWindow ||
                event.origin !== server.origin) return;
            player.onMessage?.(event.data, event.source);
            const msg = parsePlayerMessage(event);
            if (!msg || String(msg.tmdbId) !== id || msg.mediaType !== category) return;
            if (reloadingRef.current) return;
            if (server.id === 'embedheaven' && isSeries &&
                (msg.season !== season || msg.episode !== episode)) return;

            const sameSeason = (msg.season ?? season) === season;
            const runtime = isSeries
                ? (sameSeason ? episodes?.find(ep => ep.episode_number === (msg.episode ?? episode))?.runtime
                    ?? detail?.episode_run_time?.[0] : undefined)
                : detail?.runtime;

            if (isLongVideo(msg.duration, runtime)) {
                clearTimeout(startupTimer.current);
                setNotice('This video is much longer than expected. It may be the wrong title. Progress is paused.');
                return;
            }
            if (isShortVideo(msg.duration, runtime)) {
                if (retriedRef.current) {
                    setNotice(`${server.label} only has an incomplete copy of this video right now.`);
                } else {
                    retriedRef.current = true;
                    reloadingRef.current = true;
                    setPlayerAttempt((attempt) => attempt + 1);
                }
                // Never save progress from a cut-off copy: it would overwrite the real position
                return;
            }
            if (!player.canSave(msg)) return;
            if (msg.time > 0) {
                clearTimeout(startupTimer.current);
                setNotice('');
            }

            // Vidora sends frequent updates. EmbedHeaven may only report state on interaction.
            const now = Date.now();
            if (server.id === 'vidora' && !msg.ended && now - lastSavedRef.current < 5000) return;
            lastSavedRef.current = now;

            recordProgress({
                id,
                category,
                title: isSeries ? (detail?.name || detail?.original_name) : detail?.title,
                poster_path: detail?.poster_path,
                season: msg.season ?? season,
                episode: msg.episode ?? episode,
                time: msg.time,
                duration: msg.duration,
                ended: msg.ended,
            });
        };

        window.addEventListener('message', onMessage);
        return () => window.removeEventListener('message', onMessage);
    }, [id, category, isSeries, detail, season, episode, episodes, server, player]);

    // Bring the playing episode into view inside the list (without scrolling the page)
    useEffect(() => {
        if (!episodes?.length) return;
        const list = document.querySelector('.episode-container');
        const current = list?.querySelector('.series.current');
        if (!list || !current) return;
        list.scrollTo({
            top: current.offsetTop - list.offsetTop - (list.clientHeight - current.offsetHeight) / 2,
            behavior: 'smooth',
        });
    }, [episodes]);

    const handleEpisodeClick = (selectedEpisode) => {
        setEpisode(selectedEpisode);

        localStorage.setItem(`progress_${id}`, JSON.stringify({
            season,
            episode: selectedEpisode
        }));
    }

    const handleSeasonChange = (selectedSeason) => {
        if (selectedSeason !== season) setEpisodes(null);
        setSeason(selectedSeason);
        setEpisode(1);
        localStorage.setItem(`progress_${id}`, JSON.stringify({
            season: selectedSeason,
            episode: 1
        }));
    }

    const nextServer = server === SERVERS[0] ? SERVERS[1] : SERVERS[0];

    // Each title, episode and server gets its own reload attempt
    useEffect(() => {
        lastSavedRef.current = 0;
        retriedRef.current = false;
        reloadingRef.current = false;
        setNotice('');
    }, [id, category, season, episode, server]);

    const rememberServer = (selected) => {
        try {
            localStorage.setItem('player_server', selected.id);
        } catch { /* storage unavailable: the choice just won't persist */ }
    };

    const handleServerChange = (selected, remember = true) => {
        if (remember) rememberServer(selected);
        if (selected !== server) setSelection(selected.id);
    };

    // Go to this title's details page. history -1 is unreliable here: the embedded player
    // adds its own history entries, so "back" would just step through its episodes.
    // When the viewer came from the details page, return along the trail so the details page keeps
    // its own way back (to the list or search they started from). Otherwise (opened from "Continue
    // watching" or a direct link) open the details page and keep the trail, so Back there still works.
    const goToDetails = () => {
        const section = isSeries ? "series" : "movie";
        const name = (isSeries ? (detail?.name || detail?.original_name) : detail?.title) || "title";
        const slug = name.replaceAll(/\s+/g, "").toLowerCase();
        const target = `/${section}/${id}/${slug}`;
        if (backStack[backStack.length - 1]?.startsWith(`/${section}/${id}/`)) {
            goBack(target);
        } else {
            navigate(target, { state: { backStack } });
        }
        window.scrollTo({ top: 0 });
    };

    const info = (() => {
        if (!detail) return null;
        const title = isSeries ? (detail.name || detail.original_name) : detail.title;
        const origin = Array.isArray(detail.origin_country) ? detail.origin_country.join(", ") : detail.origin_country;
        const meta = isSeries
            ? [
                detail.first_air_date && `${detail.first_air_date.split('-')[0]}${detail.last_air_date ? `-${detail.last_air_date.split('-')[0]}` : ''}`,
                formatCount(detail.number_of_seasons, 'season'),
                origin,
            ]
            : [formatRelease(detail.release_date), detail.runtime ? convertRuntime(detail.runtime) : null, origin];

        return (
            <div className='watch-info'>
                <div className='title-and-ratings'>
                    <h1>{title}</h1>
                    {detail.vote_average > 0 && <p className="rating"><FaStar aria-label="Rating" /> {detail.vote_average.toFixed(1)}</p>}
                </div>
                <p className='sub-detail'>{meta.filter(Boolean).join(' | ')}</p>
                {genres?.length > 0 && (
                    <div className='badges-container'>
                        {genres.map((genre) => (
                            <div key={genre.id} className='badges'>{genre.name}</div>
                        ))}
                    </div>
                )}
                {detail.overview && (
                    <>
                        <div className={`overview-container ${isOpenOverview ? 'viewing' : ''}`}>
                            <p className='overview'>{detail.overview}</p>
                        </div>
                        <button
                            className='overview-toggle'
                            onClick={() => setIsOpenOverview(!isOpenOverview)}
                            aria-expanded={isOpenOverview}
                        >
                            {isOpenOverview ? <>Show less <FaChevronUp aria-hidden="true" /></> : <>Show more <FaChevronDown aria-hidden="true" /></>}
                        </button>
                    </>
                )}
            </div>
        );
    })();

    const currentEpisode = episodes?.find(ep => ep.episode_number === episode);
    const episodeLabel = [`S${season} E${episode}`, currentEpisode?.name].filter(Boolean).join(" \u00b7 ");

    const episodesPanel = isSeries && detail && (
        <aside className='watch-side'>
            <div className='season-container'>
                <h2>Episodes</h2>
                <div className="custom-select">
                    <button type='button' className="selected" onClick={() => setIsOpen(!isOpen)} aria-expanded={isOpen}>
                        <span>Season {season}</span>
                        {isOpen ? <FaChevronUp aria-hidden="true" /> : <FaChevronDown aria-hidden="true" />}
                    </button>
                    {isOpen && (
                        <div className="options">
                            {Array.from({ length: detail.number_of_seasons }, (_, i) => i + 1).map(num => (
                                <div
                                    key={num}
                                    className={`option ${num === season ? 'active' : ''}`}
                                    onClick={() => { handleSeasonChange(num); setIsOpen(false); }}
                                >
                                    Season {num}
                                </div>
                            ))}
                        </div>
                    )}
                </div>
                <div className='episode-container'>
                    {episodes === null && (
                        <SkeletonGrid className="episode-skeletons" count={4} label="Loading episodes..." />
                    )}
                    {episodes?.length === 0 && (
                        <EmptyState
                            compact
                            icon={<FaFilm />}
                            title="No episodes available"
                            message="No aired episodes were found for this season."
                        />
                    )}
                    {episodes?.map((ep, i) => (
                        <div
                            key={`${season}-${ep.episode_number}`}
                            className={`series ${ep.episode_number === episode ? 'current' : ""}`}
                            style={{ '--i': Math.min(i, 12) }}
                            onClick={() => handleEpisodeClick(ep.episode_number)}
                            role='button'
                            tabIndex={0}
                            aria-current={ep.episode_number === episode ? 'true' : undefined}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    handleEpisodeClick(ep.episode_number);
                                }
                            }}
                        >
                            <div className='episode-thumb'>
                                {ep.still_path
                                    ? <img src={`https://image.tmdb.org/t/p/w200${ep.still_path}`} className='episode-img' alt="" loading="lazy" />
                                    : <div className='episode-img placeholder' aria-hidden="true"><FaFilm /></div>}
                                <span className='episode-play' aria-hidden="true"><FaPlay /></span>
                            </div>
                            <div className='episode-detail'>
                                <div className='episode-count-container'>
                                    <h3 title={ep.name}>E{ep.episode_number}{ep.name && ` \u00b7 ${ep.name}`}</h3>
                                    {ep.runtime > 0 && <p>{convertRuntime(ep.runtime)}</p>}
                                </div>
                                <p className='episode-overview'>{ep.overview}</p>
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </aside>
    );

    return (
        <main className='watch-page'>
            <div className='watch-topbar'>
                <nav className="watch-nav" aria-label="Watch navigation">
                    <button className='back-btn' onClick={goToDetails}><FaArrowLeft aria-hidden="true" /> Back to details</button>
                    <Link className="back-btn" to="/"><FaHome aria-hidden="true" /> Home</Link>
                </nav>
                {isSeries && <span className="watch-label" title={episodeLabel}>{episodeLabel}</span>}
                <div className='watch-tools'>
                    <div className='server-switch' role='group' aria-label='Video server'>
                        {SERVERS.map(s => (
                            <button
                                key={s.id}
                                type='button'
                                className={`server-btn${server === s ? ' active' : ''}`}
                                aria-pressed={server === s}
                                onClick={() => handleServerChange(s)}
                            >
                                {s.label}
                            </button>
                        ))}
                    </div>
                </div>
            </div>
            <div className={`watch-layout${isSeries ? ' has-side' : ''}`}>
                <section className='watch-main'>
                    <div className='player-frame'>
                        {!loading && !loadError && needsApproval && (
                            <div className="player-notice vidora-warning">
                                <p>Vidora runs without sandbox protection. It may open ad tabs or redirect this page.</p>
                                <button type="button" onClick={() => setApprovedPlayer(player)}>Load Vidora</button>
                            </div>
                        )}
                        {!loading && !loadError && !needsApproval && (
                            <iframe
                                key={`${player.src}:${playerAttempt}`}
                                ref={playerRef}
                                className='video'
                                title='Video player'
                                src={player.src}
                                sandbox={sandbox}
                                onLoad={(event) => {
                                    reloadingRef.current = false;
                                    player.onLoad?.(event.currentTarget);
                                }}
                                allowFullScreen
                                allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
                                frameBorder={"0"}
                            />
                        )}
                    </div>
                    {server.id === 'vidrift' && (
                        <p className="server-ad-reminder" role="note">
                            <FaExclamationTriangle aria-hidden="true" />
                            Server 1 may open pop-up ads. Close any ad tabs to keep watching.
                        </p>
                    )}
                    {notice && (
                        <div className='player-notice' role='status'>
                            <p>{notice}</p>
                            {/* Not saved as the preferred server: this copy problem is specific to this title */}
                            <button type='button' onClick={() => handleServerChange(nextServer, false)}>
                                Try {nextServer.label}
                            </button>
                        </div>
                    )}
                    {loading ? (
                        <LoadingState label="Loading player details..." />
                    ) : loadError ? (
                        <EmptyState
                            compact
                            tone="error"
                            icon={<FaExclamationTriangle />}
                            title="Couldn't load details"
                            message={loadError}
                            action={{ label: "Try again", onClick: () => setReloadKey((k) => k + 1) }}
                        />
                    ) : (
                        <>
                            {info}
                            <div className='watch-related'>
                                <WatchPageRelated category={isSeries ? 'tv' : 'movie'} id={id} />
                            </div>
                        </>
                    )}
                </section>
                {!loading && !loadError && episodesPanel}
            </div>
        </main>
    )
}

export default WatchPage;
