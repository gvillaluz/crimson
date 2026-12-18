import { FaStar } from "react-icons/fa";
import './MovieCard.css'
import { useAppNavigation } from '../hooks/useAppNavigation';

const MovieCard = ({ content, showType = true }) => {
    const { go } = useAppNavigation();
    const imageUrl = `https://image.tmdb.org/t/p/w200${content.poster_path}`;
    const title = !content.title ? content.name : content.title;
    const releaseDate = content.release_date || content.first_air_date;
    const year = releaseDate ? releaseDate.split("-")[0] : "TBA";
    const type = content.media_type === "tv" || content.name ? "series" : "movie";
    const typeLabel = type === "series" ? "Series" : "Movie";
    const rating = content.vote_average ? content.vote_average.toFixed(1) : null;

    return (
        <div 
            className="movie-card" 
            role="link"
            aria-label={`${title}, ${typeLabel}, ${year}${rating ? `, rated ${rating}` : ""}`}
            tabIndex="0"
            onClick={() => {
                    go(`/${type}/${content.id}/${title.replaceAll(/\s+/g, "").toLowerCase()}`);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                }
            }
            onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    go(`/${type}/${content.id}/${title.replaceAll(/\s+/g, "").toLowerCase()}`);
                }
            }}
        >
            <img src={imageUrl} alt="" className="poster" loading="lazy" />
            {showType && <span className="type-badge" aria-hidden="true">{typeLabel}</span>}
            <div className="movie-details">
                <span className="card-title" title={title}>{title}</span>
                <div className="movie-meta">
                    <span className="meta-year">{year}</span>
                    {rating && <span className="meta-rating"><FaStar aria-hidden="true" /> {rating}</span>}
                </div>
            </div>
        </div>
    )
}

export default MovieCard;