import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { FaExclamationTriangle } from "react-icons/fa";
import FeaturedHero from "../../components/FeaturedHero";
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
import { arrangeHomeRows, featuredTitles } from "../../utils/catalogRows";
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

const HomePage = () => {
    const { favorites } = useContext(SearchContext);
    const [feed, setFeed] = useState(null);
    const [error, setError] = useState("");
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

    const rows = useMemo(() => feed && arrangeHomeRows(SECTIONS, feed, matchesMedia), [feed, matchesMedia]);
    const heroSlides = featuredTitles(rows?.trending);

    const load = useCallback(() => {
        setError("");
        setFeed(null);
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

    const shownContinue = continueWatching.filter((entry) => !media || entry.category === media);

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
        <main className={`home-page${heroSlides.length ? "" : " no-hero"}`}>
            {heroSlides.length > 0 && <FeaturedHero key={media} slides={heroSlides} />}
            <div className="home-content">
                <MediaToggle value={media} onChange={setMedia} />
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
