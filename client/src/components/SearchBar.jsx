import { useContext, useEffect, useId, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { FaArrowRight, FaHistory, FaSearch, FaStar, FaTimes } from "react-icons/fa";
import { SearchContext } from "../context/searchContext";
import { useAppNavigation } from "../hooks/useAppNavigation";
import { search } from "../services/serviceAPI";
import "./SearchBar.css";

const RECENT_KEY = "recent_searches";
const MAX_RECENT = 6;
const MAX_SUGGESTIONS = 6;

const readRecent = () => {
    try {
        const stored = JSON.parse(localStorage.getItem(RECENT_KEY));
        return Array.isArray(stored) ? stored.filter((q) => typeof q === "string") : [];
    } catch {
        return [];
    }
};

const titleOf = (item) => item.title || item.name;
const yearOf = (item) => (item.release_date || item.first_air_date || "").slice(0, 4);

const SearchBar = () => {
    const { searchQuery, setSearchQuery, handleSearch, clearListSearch } = useContext(SearchContext);
    const { go } = useAppNavigation();
    const { pathname } = useLocation();
    const [open, setOpen] = useState(false);
    const [sheet, setSheet] = useState(false); // phone: full-screen search
    const [results, setResults] = useState([]);
    const [loading, setLoading] = useState(false);
    const [active, setActive] = useState(-1);
    const [recent, setRecent] = useState(readRecent);
    const inputRef = useRef(null);
    const rootRef = useRef(null);
    const listId = useId();

    const query = searchQuery.trim();
    // Movies and TV Series search only their own kind, like their in-place list does
    const kind = pathname === "/movie" ? "movie" : pathname === "/series" ? "series" : null;

    // Debounced suggestions; responses for an older query are dropped
    useEffect(() => {
        setActive(-1);
        setResults([]);
        if (!open || query.length < 2) {
            setLoading(false);
            return;
        }
        let ignore = false;
        setLoading(true);
        const timer = setTimeout(() => {
            search(query, pathname)
                .then((data) => { if (!ignore) setResults(data.filter((item) => item.poster_path && titleOf(item)).slice(0, MAX_SUGGESTIONS)); })
                .catch(() => { if (!ignore) setResults([]); })
                .finally(() => { if (!ignore) setLoading(false); });
        }, 250);
        return () => { ignore = true; clearTimeout(timer); };
    }, [open, query, pathname]);

    useEffect(() => {
        if (active >= 0) document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: "nearest", behavior: "instant" });
    }, [active, listId]);

    // "/" or Ctrl/Cmd+K focuses search from anywhere
    useEffect(() => {
        const onKey = (e) => {
            const typing = e.target.closest?.("input,textarea,select,[contenteditable]");
            if ((e.key === "/" && !typing) || (e.key.toLowerCase() === "k" && (e.ctrlKey || e.metaKey))) {
                e.preventDefault();
                if (window.matchMedia("(max-width: 1024px)").matches) setSheet(true);
                inputRef.current?.focus();
                setOpen(true);
            }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, []);

    // Close when focus or a click leaves the search
    useEffect(() => {
        if (!open) return;
        const onDown = (e) => { if (!rootRef.current?.contains(e.target)) close(); };
        document.addEventListener("pointerdown", onDown);
        return () => document.removeEventListener("pointerdown", onDown);
    }, [open]);

    useEffect(() => { if (sheet) inputRef.current?.focus(); }, [sheet]);

    function close() {
        setOpen(false);
        setSheet(false);
        setActive(-1);
    }

    const saveRecent = (next) => {
        setRecent(next);
        try {
            localStorage.setItem(RECENT_KEY, JSON.stringify(next));
        } catch { /* Search still works with storage disabled. */ }
    };

    const remember = (text) => {
        const next = [text, ...recent.filter((q) => q.toLowerCase() !== text.toLowerCase())].slice(0, MAX_RECENT);
        saveRecent(next);
    };

    const forget = (text) => {
        const next = recent.filter((q) => q !== text);
        saveRecent(next);
    };

    const openTitle = (item) => {
        remember(query || titleOf(item));
        const type = kind || (item.media_type === "tv" ? "series" : "movie");
        close();
        inputRef.current?.blur();
        go(`/${type}/${item.id}/${encodeURIComponent(titleOf(item).replaceAll(/\s+/g, "").toLowerCase())}`);
    };

    // Movies and TV Series filter their own list, other pages open /search
    const searchAll = (e) => {
        if (query) remember(query);
        handleSearch(e);
        close();
        inputRef.current?.blur();
    };

    const submit = (e) => {
        if (active >= 0 && results[active]) {
            e.preventDefault();
            openTitle(results[active]);
        } else {
            searchAll(e);
        }
    };

    const clearQuery = () => {
        if (kind) clearListSearch();
        else setSearchQuery("");
        inputRef.current?.focus();
    };

    const runRecent = (text) => {
        setSearchQuery(text);
        inputRef.current?.focus();
    };

    const onKeyDown = (e) => {
        if (e.key === "Escape") {
            close();
            inputRef.current?.blur();
        } else if (e.key === "ArrowDown" && results.length) {
            e.preventDefault();
            setOpen(true);
            setActive((i) => (i + 1) % results.length);
        } else if (e.key === "ArrowUp" && results.length) {
            e.preventDefault();
            setActive((i) => (i <= 0 ? results.length - 1 : i - 1));
        }
    };

    const showRecent = query.length < 2 && recent.length > 0;
    const panel = open && (showRecent || query.length >= 2);
    const scope = kind === "movie" ? "movies" : kind === "series" ? "series" : "movies and series";

    return (
        <div ref={rootRef} className={`live-search${sheet ? " sheet" : ""}${panel ? " open" : ""}`}>
            <button type="button" className="live-search-trigger" aria-label="Open search" onClick={() => { setSheet(true); setOpen(true); }}>
                <FaSearch aria-hidden="true" />
            </button>
            <form role="search" onSubmit={submit} className="live-search-form" onBlur={(event) => {
                if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) close();
            }}>
                <div className="live-search-field">
                    <FaSearch className="live-search-glass" aria-hidden="true" />
                    <input
                        ref={inputRef}
                        type="text"
                        role="combobox"
                        aria-expanded={panel && !showRecent}
                        aria-controls={panel && !showRecent ? listId : undefined}
                        aria-autocomplete="list"
                        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
                        aria-label={`Search ${scope}`}
                        placeholder={`Search ${scope}`}
                        value={searchQuery}
                        onChange={(e) => { setSearchQuery(e.target.value); setOpen(true); }}
                        onFocus={() => setOpen(true)}
                        onKeyDown={onKeyDown}
                    />
                    {searchQuery ? (
                        <button type="button" className="live-search-clear" aria-label="Clear search" onClick={clearQuery}>
                            <FaTimes aria-hidden="true" />
                        </button>
                    ) : (
                        <kbd className="live-search-hint" aria-hidden="true">/</kbd>
                    )}
                </div>
                <button type="button" className="live-search-cancel" onClick={close}>Cancel</button>

                {panel && (
                    <div className="live-search-panel">
                        {showRecent ? (
                            <>
                                <p className="live-search-label">Recent searches</p>
                                <ul className="live-search-recent">
                                    {recent.map((text) => (
                                        <li key={text}>
                                            <button type="button" onClick={() => runRecent(text)}><FaHistory aria-hidden="true" /> {text}</button>
                                            <button type="button" className="live-search-forget" aria-label={`Remove ${text}`} onClick={() => forget(text)}><FaTimes aria-hidden="true" /></button>
                                        </li>
                                    ))}
                                </ul>
                            </>
                        ) : (
                            <>
                                <ul id={listId} role="listbox" aria-label="Suggestions" className="live-search-results">
                                    {results.map((item, i) => (
                                        <li
                                            key={`${item.media_type}-${item.id}`}
                                            id={`${listId}-${i}`}
                                            role="option"
                                            aria-selected={i === active}
                                            className={i === active ? "active" : ""}
                                            onPointerMove={() => setActive(i)}
                                            onClick={() => openTitle(item)}
                                        >
                                            <img src={`https://image.tmdb.org/t/p/w92${item.poster_path}`} alt="" loading="lazy" />
                                            <span className="live-search-text">
                                                <strong>{titleOf(item)}</strong>
                                                <small>{[yearOf(item), (kind || (item.media_type === "tv" ? "series" : "movie")) === "series" ? "Series" : "Movie"].filter(Boolean).join(" · ")}</small>
                                            </span>
                                            {item.vote_average > 0 && <span className="live-search-rating"><FaStar aria-hidden="true" /> {item.vote_average.toFixed(1)}</span>}
                                        </li>
                                    ))}
                                </ul>
                                {!loading && results.length === 0 && <p className="live-search-empty">No quick matches. Press Enter to search {scope}.</p>}
                                {loading && results.length === 0 && <p className="live-search-empty">Searching...</p>}
                                <button type="button" className="live-search-all" onClick={searchAll}>
                                    See all results for "{query}" <FaArrowRight aria-hidden="true" />
                                </button>
                            </>
                        )}
                    </div>
                )}
            </form>
        </div>
    );
};

export default SearchBar;
