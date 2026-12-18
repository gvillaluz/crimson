import MovieCard from "../../../components/MovieCard";
import ScrollRow from "../../../components/ScrollRow";
import { SkeletonGrid } from "../../../components/Skeletons";
import useSimilarContent from "../../../hooks/useSimilarContent";
import { mediaTypeOf } from "../../../utils/filters";

// Fewer recommendations than this reads as a broken row, so it's left out
const MIN_ITEMS = 4;

/**
 * "Since you watched X" / "More like X": TMDB recommendations for one title the viewer watched or saved.
 * `seed` is { id, category: "movie" | "tv", title, reason: "watched" | "favorite" }.
 * `media` ("", "movie" or "tv") keeps only that kind of title.
 */
const RecommendationRow = ({ seed, media = "" }) => {
    const { items: similar, loading, error } = useSimilarContent(seed.category, seed.id);
    const items = media ? similar.filter((item) => mediaTypeOf(item) === media) : similar;

    if (!loading && (error || items.length < MIN_ITEMS)) return null;

    const fromFavorite = seed.reason === "favorite";
    const title = fromFavorite ? `More like ${seed.title}` : `Since you watched ${seed.title}`;

    return (
        <section className="home-section">
            <div className="section-heading">
                <div>
                    <h2>{title}</h2>
                </div>
            </div>
            {loading ? (
                <SkeletonGrid className="skeleton-row" count={8} label={`Loading picks like ${seed.title}...`} />
            ) : (
                <ScrollRow label={title}>
                    {items.slice(0, 20).map((content) => <MovieCard key={content.id} content={content} showType={false} />)}
                </ScrollRow>
            )}
        </section>
    );
};

export default RecommendationRow;
