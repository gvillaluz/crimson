import { convertRuntime } from "../../../utils/DurationUtils";
import { formatCount, formatRelease } from "../../../utils/titleMetadata";
import { useContext } from "react";
import { FaHeart, FaRegHeart, FaPlay, FaStar } from "react-icons/fa";
import { SearchContext } from "../../../context/searchContext";
import { isComingSoon } from "../../../utils/releaseStatus";
import { isSameTitle } from "../../../utils/filters";

const Details = ({content, category, handleWatchNow}) =>  {
    const { favorites, addToFavorites } = useContext(SearchContext);
    const isFavorite = favorites.some(fav => isSameTitle(fav, { id: content.id, media_type: category }));
    const name = content.title ? content.title : content.name;
    const comingSoon = isComingSoon(content);

    // Keep only what a card needs, so the saved list stays small
    const toggleFavorite = () => addToFavorites({
        id: content.id,
        title: content.title,
        name: content.name,
        poster_path: content.poster_path,
        vote_average: content.vote_average,
        popularity: content.popularity,
        genre_ids: content.genres?.map((genre) => genre.id),
        release_date: content.release_date,
        first_air_date: content.first_air_date,
        media_type: category,
    });

    // Series remember the last episode picked on the watch page (see WatchPage.jsx)
    let progress = null;
    if (category === "tv") {
        try {
            const saved = JSON.parse(localStorage.getItem(`progress_${content.id}`));
            if (saved?.season && saved?.episode) progress = saved;
        } catch { /* ignore unreadable progress */ }
    }

    const facts = [
        formatRelease(content.release_date || content.first_air_date) || "Date TBA",
        category === "tv" ? formatCount(content.number_of_seasons, "season") : content.runtime > 0 && convertRuntime(content.runtime),
        category === "tv" && formatCount(content.number_of_episodes, "episode"),
    ].filter(Boolean);
    const languages = content.spoken_languages?.map(lang => lang.english_name).filter(Boolean);
    const votes = formatCount(content.vote_count, "vote");
    const imageUrl = `https://image.tmdb.org/t/p/${window.innerWidth < 768 ? 'w342' : 'w500'}${content.poster_path}`;
    
    return (
        <>
            <div className="description-section">
                <h1 className="title mobile">{name}</h1>
                {content.poster_path && <img src={imageUrl} alt="" />}
                <div className="text-container">
                    <h1 className="title desktop">{name}</h1>
                    {content.tagline && <p className="tagline"><em>{content.tagline}</em></p>}
                    <p>{facts.join(" \u00b7 ")}</p>
                    {content.genres?.length > 0 && <p>{content.genres.map(gen => gen.name).join(", ")}</p>}
                    {languages?.length > 0 && <p>{languages.join(", ")}</p>}
                    {content.overview && <p className="overview-text">{content.overview}</p>}
                    {content.vote_average > 0 && (
                        <p><FaStar aria-label="Rating" /> {content.vote_average.toFixed(1)} {votes && `(${votes})`}</p>
                    )}
                    <div className="detail-actions">
                        {comingSoon ? (
                            <button type="button" className="watch-btn coming-soon" disabled aria-disabled="true">
                                Coming soon
                            </button>
                        ) : (
                            <button type="button" className="watch-btn" onClick={handleWatchNow}>
                                <FaPlay aria-hidden="true" /> {progress ? `Continue S${progress.season} E${progress.episode}` : "Watch now"}
                            </button>
                        )}
                        <button
                            type="button"
                            className={`fav-btn${isFavorite ? " active" : ""}`}
                            onClick={toggleFavorite}
                            aria-pressed={isFavorite}
                            aria-label={isFavorite ? `Remove ${name} from favorites` : `Add ${name} to favorites`}
                        >
                            {isFavorite ? <FaHeart aria-hidden="true" /> : <FaRegHeart aria-hidden="true" />}
                            {isFavorite ? "In favorites" : "Add to favorites"}
                        </button>
                    </div>
                </div>
            </div>
        </>
    )
}

export default Details;