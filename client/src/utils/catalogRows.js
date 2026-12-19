import { mediaTypeOf } from "./filters.js";
import { isComingSoon } from "./releaseStatus.js";

const titleKey = item => `${mediaTypeOf(item)}-${item.id}`;

export const featuredTitles = (items = []) => items
    .filter(item => (item?.backdrop_path || item?.poster_path) && (item.title || item.name))
    .slice(0, 6);

export const rowTitles = (items, { ranked = false, upcoming = false }) => items
    .filter(item => item?.poster_path && (item.title || item.name) && isComingSoon(item) === upcoming)
    .slice(0, ranked ? 10 : 20);

// Keep every title. Give the first screen of each unranked row a different selection.
export function arrangeHomeRows(sections, feed, matchesMedia) {
    const featured = new Set();
    const rows = {};
    for (const section of sections) {
        if (!section.key) continue; // Personalized rows fetch their own recommendations.
        const items = feed[section.key].filter(matchesMedia);
        if (!section.ranked) {
            items.sort((a, b) => Number(featured.has(titleKey(a))) - Number(featured.has(titleKey(b))));
        }
        rows[section.key] = items;
        const visible = rowTitles(items, section);
        for (const item of visible.slice(0, section.ranked ? 10 : 6)) {
            featured.add(titleKey(item));
        }
    }
    return rows;
}
