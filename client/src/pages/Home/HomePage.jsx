import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { FaStar, FaExclamationTriangle } from "react-icons/fa";
import { useAppNavigation } from "../../hooks/useAppNavigation";
import EmptyState from "../../components/EmptyState";
import ScrollRow from "../../components/ScrollRow";
import ContinueCard from "../../components/ContinueCard";
import ContentRow from "../../components/ContentRow";
import { MediaToggle } from "../../components/FilterBar";
import { isSameTitle, mediaTypeOf } from "../../utils/filters";
import RecommendationRow from "./components/RecommendationRow";
import { getContinueWatching, getRecentlyWatched, removeEntry } from "../../utils/watchHistory";
import { HomeSkeleton } from "../../components/Skeletons";
import { loadHomeContent } from "../../services/serviceAPI";
import { SearchContext } from "../../context/searchContext";
import { arrangeHomeRows } from "../../utils/catalogRows";
import "./HomePage.css";

/*
 * Row order. `personal: n` is a slot for the viewer's nth recommendation row ("Since you watched",
 * "More like" a favorite); slots with no history behind them are skipped. `to` adds an Explore link
 * only where a list page really shows more of the same. `ranked` shows the row as a numbered Top 10.
 */
const SECTIONS = [
    { key: "trending", title: "Top 10 this week", ranked: true },
    { personal: 0 },
    { key: "trendingToday", title: "Trending today" },
    { key: "newMovies", title: "New movies", to: "/movie" },
    { key: "kdramas", title: "Korean dramas" },
    { personal: 1 },
    { key: "newSeries", title: "New TV series", to: "/series" },
    { key: "popularMovies", title: "Popular movies", to: "/movie" },
    { key: "anime", title: "Anime" },
    { personal: 2 },
    { key: "topRatedMovies", title: "Top rated movies" },
    { key: "popularSeries", title: "Popular series", to: "/series" },
    { key: "actionMovies", title: "Action & adventure" },
    { key: "comedyMovies", title: "Comedy" },
    { key: "horrorMovies", title: "Horror" },
    { key: "comingSoon", title: "Coming soon", upcoming: true },
];

const MAX_WATCHED_ROWS = 2;

/** Titles to base recommendation rows on: the latest things watched, then the newest favorite not already used. */
const getPersonalSeeds = (favorites) => {
    const seeds = getRecentlyWatched()
        .slice(0, MAX_WATCHED_ROWS)
        .map(({ id, category, title }) => ({ id, category, title, reason: "watched" }));

    const favorite = [...favorites].reverse().find((fav) => !seeds.some((seed) => isSameTitle(fav, { id: seed.id, media_type: seed.category })));
    if (favorite && (favorite.title || favorite.name)) {
        seeds.push({
            id: favorite.id,
            // Older favorites were saved without media_type; series have `name`, movies `title`
            category: favorite.media_type || (favorite.name && !favorite.title ? "tv" : "movie"),
            title: favorite.title || favorite.name,
            reason: "favorite",
        });
    }
    return seeds;
};

const HERO_SLIDES = 6;
const HERO_INTERVAL = 8000;
const heroImage = (item) => item.backdrop_path || item.poster_path;
// Portrait screens (phones, tablets held upright) get the poster: a wide backdrop stretched to cover a tall screen looks zoomed in
const heroTallImage = (item) => item.poster_path || item.backdrop_path;
const tmdb = (size, path) => `url(https://image.tmdb.org/t/p/${size}${path})`;

const HomePage = () => {
    const { go } = useAppNavigation();
    const { favorites } = useContext(SearchContext);
    const [feed, setFeed] = useState(null);
    const [error, setError] = useState("");
    const [heroIndex, setHeroIndex] = useState(0);
    const [heroPaused, setHeroPaused] = useState(false);
    // All / Movies / Series: "", "movie" or "tv"
    const [media, setMedia] = useState("");
    const matchesMedia = useCallback((item) => !media || mediaTypeOf(item) === media, [media]);
    // Titles the viewer started but didn't finish (kept in localStorage by the watch page)
    const [continueWatching, setContinueWatching] = useState(getContinueWatching);

    // Picked once per visit, so rows don't reshuffle when a favorite is toggled elsewhere
    const [personalSeeds] = useState(() => getPersonalSeeds(favorites));

    const removeFromContinue = (entry) => {
        removeEntry(entry.id, entry.category);
        setContinueWatching(getContinueWatching());
    };

    const heroSlides = useMemo(
        () => (feed?.trending || []).filter((item) => heroImage(item) && (item.title || item.name) && matchesMedia(item)).slice(0, HERO_SLIDES),
        [feed, matchesMedia]
    );

    const rows = useMemo(() => feed && arrangeHomeRows(SECTIONS, feed, matchesMedia), [feed, matchesMedia]);

    const changeMedia = (value) => {
        setMedia(value);
        setHeroIndex(0);
    };

    // Rotate the featured title on a timer (paused while hovered/focused or when the tab is hidden).
    // heroIndex is a dependency so a manual dot click restarts the countdown.
    useEffect(() => {
        if (heroSlides.length < 2 || heroPaused) return;
        const timer = setInterval(() => {
            if (!document.hidden) setHeroIndex((i) => (i + 1) % heroSlides.length);
        }, HERO_INTERVAL);
        return () => clearInterval(timer);
    }, [heroSlides.length, heroPaused, heroIndex]);

    const load = useCallback(() => {
        setError("");
        setFeed(null);
        setHeroIndex(0);
        loadHomeContent()
            .then(setFeed)
            .catch((err) => setError(err.message || "Please check your connection and try again."));
    }, []);

    useEffect(() => { load(); }, [load]);

    if (error) {
        return (
            <EmptyState
                tone="error"
                icon={<FaExclamationTriangle />}
                title="Couldn't load Home"
                message={error}
                action={{ label: "Try again", onClick: load }}
            />
        );
    }

    if (!feed) {
        return <HomeSkeleton label="Loading Home..." />;
    }

    const featured = heroSlides[heroIndex];
    const shownContinue = continueWatching.filter((entry) => !media || entry.category === media);
    const featuredTitle = featured?.title || featured?.name;
    const featuredType = featured?.media_type === "tv" ? "series" : "movie";

    const renderSection = ({ personal, key, ...section }) => {
        if (personal !== undefined) {
            const seed = personalSeeds[personal];
            return seed ? <RecommendationRow key={`${seed.category}-${seed.id}`} seed={seed} media={media} /> : null;
        }
        const items = rows[key];
        // A movies-only row has nothing to show under "Series" (and the other way round), so it's left out
        if (media && items.length === 0) return null;
        return <ContentRow key={key} {...section} items={items} />;
    };

    return (
        <main className={`home-page${featured ? "" : " no-hero"}`}>
            {featured && (
                <div className="hero-backdrop" aria-hidden="true">
                    {/* Soft, enlarged copy behind the sharp image: fills the sides when the screen is wider than the 16:9 backdrop, so the sharp image never needs cropping */}
                    <div className="hero-backdrop-fill">
                        {heroSlides.map((slide, i) => (
                            <div
                                key={slide.id}
                                className={`hero-backdrop-slide${i === heroIndex ? " active" : ""}`}
                                style={{ "--slide-wide": tmdb("w300", heroImage(slide)) }}
                            />
                        ))}
                    </div>
                    {heroSlides.map((slide, i) => (
                        <div
                            key={slide.id}
                            className={`hero-backdrop-slide${i === heroIndex ? " active" : ""}`}
                            style={{
                                "--slide-wide": tmdb("w1280", heroImage(slide)),
                                "--slide-tall": tmdb("w780", heroTallImage(slide)),
                            }}
                        />
                    ))}
                    {/* Pre-blurred copy (small image, fixed blur) that fades in as the page scrolls; desktop only */}
                    <div className="hero-backdrop-blur">
                        {heroSlides.map((slide, i) => (
                            <div
                                key={slide.id}
                                className={`hero-backdrop-slide${i === heroIndex ? " active" : ""}`}
                                style={{
                                    "--slide-wide": tmdb("w300", heroImage(slide)),
                                    "--slide-tall": tmdb("w342", heroTallImage(slide)),
                                }}
                            />
                        ))}
                    </div>
                    <div className="hero-backdrop-dim" />
                </div>
            )}
            {featured && (
                <section
                    className="hero"
                    onMouseEnter={() => setHeroPaused(true)}
                    onMouseLeave={() => setHeroPaused(false)}
                    onFocus={() => setHeroPaused(true)}
                    onBlur={() => setHeroPaused(false)}
                >
                    <div className="hero-copy">
                        <div className="hero-slide" key={featured.id}>
                            <h1>{featuredTitle}</h1>
                            {featured.overview && <p>{featured.overview}</p>}
                            <div className="hero-actions">
                                <button
                                    className="primary-button"
                                    onClick={() => go(`/${featuredType}/${featured.id}/${featuredTitle.replaceAll(/\s+/g, "").toLowerCase()}`)}
                                >
                                    View details
                                </button>
                                {featured.vote_average > 0 && (
                                    <span className="rating-pill"><FaStar aria-label="Rating" /> {featured.vote_average.toFixed(1)}</span>
                                )}
                            </div>
                        </div>
                        {heroSlides.length > 1 && (
                            <div className="hero-dots" role="group" aria-label="Choose featured title">
                                {heroSlides.map((slide, i) => (
                                    <button
                                        key={slide.id}
                                        type="button"
                                        className={`hero-dot${i === heroIndex ? " active" : ""}`}
                                        aria-label={`Show ${slide.title || slide.name}`}
                                        aria-current={i === heroIndex}
                                        onClick={() => setHeroIndex(i)}
                                    />
                                ))}
                            </div>
                        )}
                    </div>
                </section>
            )}
            <div className="home-content">
                <MediaToggle value={media} onChange={changeMedia} />
                {shownContinue.length > 0 && (
                    <section className="home-section">
                        <div className="section-heading">
                            <div>
                                <h2>Continue watching</h2>
                            </div>
                        </div>
                        <ScrollRow label="Continue watching">
                            {shownContinue.map((entry) => (
                                <ContinueCard key={`${entry.category}-${entry.id}`} entry={entry} onRemove={removeFromContinue} />
                            ))}
                        </ScrollRow>
                    </section>
                )}
                {SECTIONS.map(renderSection)}
            </div>
        </main>
    );
};

export default HomePage;
