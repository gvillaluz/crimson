import { FaArrowRight, FaFilm } from "react-icons/fa";
import { useAppNavigation } from "../hooks/useAppNavigation";
import MovieCard from "./MovieCard";
import EmptyState from "./EmptyState";
import ScrollRow from "./ScrollRow";
import { rowTitles } from "../utils/catalogRows";
import { mediaTypeOf } from "../utils/filters";
import "./ContentRow.css";

/**
 * A titled, horizontally scrolling row of posters (Home, Movies, TV Series).
 * `ranked` turns it into a Top 10 row: the first ten titles, each with its big rank number.
 * `to` adds an Explore link to a page that really shows more of the same.
 * Unreleased titles only show in the row marked `upcoming` (Coming soon), and that row shows nothing else.
 */
const ContentRow = ({ title, items = [], to, ranked = false, upcoming = false }) => {
    const { go } = useAppNavigation();
    const shown = rowTitles(items, { ranked, upcoming });
    const mixed = shown.some(item => mediaTypeOf(item) !== mediaTypeOf(shown[0]));

    return (
        <section className={`home-section${ranked ? " ranked-section" : ""}`}>
            <div className="section-heading">
                <div>
                    <h2>{title}</h2>
                </div>
                {to && (
                    <button className="text-button" onClick={() => go(to)}>
                        Explore <FaArrowRight />
                    </button>
                )}
            </div>
            {shown.length ? (
                <ScrollRow label={title}>
                    {shown.map((content, i) => {
                        const key = `${content.id}-${mediaTypeOf(content)}`;
                        if (!ranked) return <MovieCard key={key} content={content} showType={mixed} />;
                        return (
                            <div className="top10-item" key={key}>
                                <span className="top10-rank" aria-label={`Number ${i + 1}`}>{i + 1}</span>
                                <MovieCard content={content} showType={mixed} />
                            </div>
                        );
                    })}
                </ScrollRow>
            ) : (
                <EmptyState
                    compact
                    icon={<FaFilm />}
                    title={`Nothing in ${title.toLowerCase()} yet`}
                />
            )}
        </section>
    );
};

export default ContentRow;
