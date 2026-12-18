import { FaBars, FaTimes } from "react-icons/fa";
import SearchBar from "./SearchBar";
import './NavBar.css';
import { Link, useLocation } from "react-router-dom";
import { useState } from "react";

const NavBar = () => {
    const [isOpen, setIsOpen] = useState(false);
    const location = useLocation();

    const reloadPage = () => {
        setIsOpen(false);
    }

    return (
        <div className="navbar">
            <h2 role="presentation">
                <img src="/logo.png" alt="" aria-hidden="true" />
                <span>Movie Stream</span>
            </h2>

            <div className="navbar-right">
                <button 
                    className="hamburger"
                    onClick={() => setIsOpen(!isOpen)}
                    aria-label={isOpen ? "Close navigation menu" : "Open navigation menu"}
                    aria-expanded={isOpen}
                >
                    {isOpen ? <FaTimes aria-hidden="true" /> : <FaBars aria-hidden="true" />}
                </button>
                <div className={`navbar-tabs ${isOpen ? 'open' : ''}`}>
                    <ul>
                        <Link to="/" className={`link ${location.pathname === "/" ? "active" : ""}`} onClick={() => reloadPage("/")}>
                            <li>Home</li>
                        </Link>
                        <Link to="/movie" className={`link ${location.pathname === "/movie" ? "active" : ""}`} onClick={() => reloadPage("/movie")}>
                            <li>Movies</li>
                        </Link>
                        <Link to="/series" className={`link ${location.pathname === "/series" ? "active" : ""}`} onClick={() => reloadPage("/series")}>
                            <li>TV Series</li>
                        </Link>
                        <Link to="/favorites" className={`link ${location.pathname === "/favorites" ? "active" : ""}`} onClick={() => reloadPage("/favorites")}>
                            <li>Favorites</li>
                        </Link>
                    </ul>
                </div>
                <SearchBar />
            </div>
        </div>
    )
}

export default NavBar;