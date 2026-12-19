import './App.css'
import NavBar from './components/NavBar'
import HomePage from './pages/Home/HomePage'
import { Routes, Route, useLocation, useNavigationType } from 'react-router-dom'
import { useLayoutEffect, useRef } from 'react'
import TvSeriesPage from './pages/Series/TvSeriesPage'
import MoviePage from './pages/Movie/MoviePage'
import FavoritesPage from './pages/Favorites/FavoritesPage'
import { SearchProvider } from './context/SearchProvider'
import DescriptionPage from './pages/Description/DescriptionPage'
import WatchPage from './pages/Watch/WatchPage'
import SearchPage from './pages/Search/SearchPage'

function App() {
  const { pathname, search } = useLocation();
  const navigationType = useNavigationType();
  const page = useRef(null);
  const destination = pathname === '/search' ? pathname + search : pathname;
  const previous = useRef(destination);

  useLayoutEffect(() => {
    if (previous.current === destination) return;
    previous.current = destination;
    if (navigationType !== 'POP') window.scrollTo({ top: 0, behavior: 'instant' });

    // Opacity keeps fixed artwork anchored and leaves the player mounted.
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const fade = page.current.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: 240, easing: 'cubic-bezier(.22, .61, .36, 1)',
    });
    return () => fade.cancel();
  }, [destination, navigationType]);

  return (
    <SearchProvider>
      {!pathname.startsWith('/watch/') && <NavBar />}
      <div ref={page}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/movie" element={<MoviePage />} />
          <Route path="/series" element={<TvSeriesPage />} />
          <Route path="/favorites" element={<FavoritesPage />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/:category/:id/:content" element={<DescriptionPage />} />
          <Route path="/watch/:category/:id" element={<WatchPage />} />
          <Route path="*" element={<HomePage />} />
        </Routes>
      </div>
    </SearchProvider>
  )
}

export default App
