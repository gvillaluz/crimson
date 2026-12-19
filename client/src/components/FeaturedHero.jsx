import { useEffect, useState } from "react";
import { FaStar } from "react-icons/fa";
import { useAppNavigation } from "../hooks/useAppNavigation";

const HERO_INTERVAL = 8000;
const heroImage = (item) => item.backdrop_path || item.poster_path;
// Portrait screens (phones, tablets held upright) get the poster: a wide backdrop stretched to cover a tall screen looks zoomed in
const heroTallImage = (item) => item.poster_path || item.backdrop_path;
const tmdb = (size, path) => `url(https://image.tmdb.org/t/p/${size}${path})`;

/**
 * Rotating featured title over a fixed, scroll-dimmed backdrop. Styles live in HomePage.css and need a
 * `.home-page` ancestor. `slides` need a title and an image; `category` overrides the details route
 * ("movie" or "series") for feeds without media_type.
 */
const FeaturedHero = ({ slides: heroSlides, category }) => {
    const { go } = useAppNavigation();
    const [heroIndex, setHeroIndex] = useState(0);
    const [heroPaused, setHeroPaused] = useState(false);

    // Rotate the featured title on a timer (paused while hovered/focused or when the tab is hidden).
    // heroIndex is a dependency so a manual dot click restarts the countdown.
    useEffect(() => {
        if (heroSlides.length < 2 || heroPaused) return;
        const timer = setInterval(() => {
            if (!document.hidden) setHeroIndex((i) => (i + 1) % heroSlides.length);
        }, HERO_INTERVAL);
        return () => clearInterval(timer);
    }, [heroSlides.length, heroPaused, heroIndex]);

    const featured = heroSlides[heroIndex] || heroSlides[0];
    const featuredTitle = featured.title || featured.name;
    const featuredType = category || (featured.media_type === "tv" ? "series" : "movie");

    return (
        <>
            <div className="hero-backdrop" aria-hidden="true">
                {/* Soft, enlarged copy behind the sharp image: fills the sides when the screen is wider than the 16:9 backdrop, so the sharp image never needs cropping */}
                <div className="hero-backdrop-fill">
                    {heroSlides.map((slide, i) => (
                        <div
                            key={`${slide.media_type}-${slide.id}`}
                            className={`hero-backdrop-slide${i === heroIndex ? " active" : ""}`}
                            style={{ "--slide-wide": tmdb("w300", heroImage(slide)) }}
                        />
                    ))}
                </div>
                {heroSlides.map((slide, i) => (
                    <div
                        key={`${slide.media_type}-${slide.id}`}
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
                            key={`${slide.media_type}-${slide.id}`}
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
            <section
                className="hero"
                onMouseEnter={() => setHeroPaused(true)}
                onMouseLeave={() => setHeroPaused(false)}
                onFocus={() => setHeroPaused(true)}
                onBlur={() => setHeroPaused(false)}
            >
                <div className="hero-copy">
                    <div className="hero-slide" key={`${featuredType}-${featured.id}`}>
                        <h1>{featuredTitle}</h1>
                        {featured.overview && <p>{featured.overview}</p>}
                        <div className="hero-actions">
                            <button
                                className="primary-button"
                                onClick={() => go(`/${featuredType}/${featured.id}/${encodeURIComponent(featuredTitle.replaceAll(/\s+/g, "").toLowerCase())}`)}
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
                                    key={`${slide.media_type}-${slide.id}`}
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
        </>
    );
};

export default FeaturedHero;
