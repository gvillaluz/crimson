import { NavLink, useLocation } from "react-router-dom";
import { FiFilm, FiHeart, FiHome, FiTv } from "react-icons/fi";
import SearchBar from "./SearchBar";
import brandIcon from "../assets/crimson-navbar.png";
import "./NavBar.css";

const pages = [
    ["/", "Home", <FiHome aria-hidden="true" />],
    ["/movie", "Movies", <FiFilm aria-hidden="true" />],
    ["/series", "TV Series", <FiTv aria-hidden="true" />],
    ["/favorites", "Favorites", <FiHeart aria-hidden="true" />],
];

export default function NavBar() {
    const { pathname } = useLocation();
    return (
        <header className="navbar">
            <NavLink to="/" className="brand">
                <img src={brandIcon} alt="" width="30" height="32" />
                Crimson
            </NavLink>
            <div className="navbar-right">
                {/* Underlined tabs on wide screens; a floating bottom bar at 1024px and below. */}
                <nav aria-label="Main" className="navbar-tabs">
                    {pages.map(([path, label, icon]) => (
                        <NavLink key={path} to={path} end className="link">
                            {icon}
                            <span>{label}</span>
                        </NavLink>
                    ))}
                </nav>
                <SearchBar key={pathname} />
            </div>
        </header>
    );
}
