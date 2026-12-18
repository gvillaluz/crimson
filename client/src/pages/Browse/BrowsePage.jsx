import { useContext, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { FaExclamationTriangle } from "react-icons/fa";
import ContentRow from "../../components/ContentRow";
import EmptyState from "../../components/EmptyState";
import MovieList from "../../components/MovieList";
import PageBackButton from "../../components/PageBackButton";
import { RowsSkeleton } from "../../components/Skeletons";
import { SearchContext } from "../../context/searchContext";
import { loadBrowseContent } from "../../services/serviceAPI";
import { FilterBar } from "../../components/FilterBar";
import { BROWSE_SORTS, MOVIE_GENRES, NO_FILTERS, TV_GENRES } from "../../utils/filters";
import "./BrowsePage.css";

// Row order. Each key matches a row in serviceAPI's movieRows / seriesRows.
const MOVIE_SECTIONS = [
    { key: "top10", title: "Top 10 movies this week", ranked: true },
    { key: "nowPlaying", title: "In theaters" },
    { key: "topRated", title: "Top rated" },
    { key: "comingSoon", title: "Coming soon", upcoming: true },
    { key: "action", title: "Action" },
    { key: "comedy", title: "Comedy" },
    { key: "scifi", title: "Science fiction" },
    { key: "horror", title: "Horror" },
    { key: "drama", title: "Drama" },
    { key: "thriller", title: "Thriller" },
    { key: "romance", title: "Romance" },
    { key: "animation", title: "Animation" },
    { key: "family", title: "Family" },
    { key: "crime", title: "Crime" },
    { key: "documentary", title: "Documentary" },
];

const SERIES_SECTIONS = [
    { key: "top10", title: "Top 10 series this week", ranked: true },
    { key: "onTheAir", title: "New episodes" },
    { key: "topRated", title: "Top rated" },
    { key: "kdramas", title: "Korean dramas" },
    { key: "anime", title: "Anime" },
    { key: "drama", title: "Drama" },
    { key: "comedy", title: "Comedy" },
    { key: "crime", title: "Crime" },
    { key: "scifiFantasy", title: "Sci-fi & fantasy" },
    { key: "actionAdventure", title: "Action & adventure" },
    { key: "mystery", title: "Mystery" },
    { key: "animation", title: "Animation" },
    { key: "documentary", title: "Documentary" },
    { key: "family", title: "Family" },
];

/**
 * Movies or TV Series (`type` is "movies" or "series"): grouped rows like Home, then the full list below.
 * A search or a filter hides the rows, and the list below shows the results instead.
 */
const BrowsePage = ({ type, title }) => {
    const { listSearch } = useContext(SearchContext);
    const location = useLocation();
    const searching = listSearch.path === location.pathname && listSearch.query !== "";
    const sections = type === "series" ? SERIES_SECTIONS : MOVIE_SECTIONS;
    const [filters, setFilters] = useState(NO_FILTERS);
    const filtering = filters.genre !== "" || filters.sort !== "";

    const [feed, setFeed] = useState(null);
    const [error, setError] = useState("");
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        setFeed(null);
        setError("");
        loadBrowseContent(type)
            .then(setFeed)
            .catch((err) => setError(err.message));
    }, [type, attempt]);

    let rows;
    if (error) {
        rows = (
            <EmptyState
                compact
                tone="error"
                icon={<FaExclamationTriangle />}
                title="Could not load these rows"
                message={error}
                action={{ label: "Try again", onClick: () => setAttempt((n) => n + 1) }}
            />
        );
    } else if (!feed) {
        rows = <RowsSkeleton count={2} label={`Loading ${type}...`} />;
    } else {
        rows = sections.map(({ key, ...section }) => <ContentRow key={key} {...section} items={feed[key]} />);
    }

    return (
        <main className="page-content browse-page">
            <div className="page-heading">
                <PageBackButton />
                <h1>{title}</h1>
                <FilterBar
                    genres={type === "series" ? TV_GENRES : MOVIE_GENRES}
                    sorts={BROWSE_SORTS}
                    filters={filters}
                    onChange={setFilters}
                />
            </div>
            {!searching && !filtering && <div className="browse-rows">{rows}</div>}
            <MovieList type={type} filters={filters} />
        </main>
    );
};

export default BrowsePage;
