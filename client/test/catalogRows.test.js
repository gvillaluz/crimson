import test from "node:test";
import assert from "node:assert/strict";
import { arrangeHomeRows, rowTitles } from "../src/utils/catalogRows.js";
import { formatCount, formatRelease } from "../src/utils/titleMetadata.js";
import { mediaTypeOf } from "../src/utils/filters.js";

const movie = id => ({ id, title: String(id), poster_path: "/poster", release_date: "2010-07-15" });
const series = { id: 1, name: "Series", poster_path: "/poster", first_air_date: "2008-01-20" };
const sections = [{ key: "top", ranked: true }, { personal: 0 }, { key: "new" }, { key: "popular" }];

test("Home keeps ranked order, promotes fresh titles and retains every repeat", () => {
    const top = Array.from({ length: 12 }, (_, i) => movie(i + 1));
    const feed = { top, new: [top[0], series, top[10], top[1]], popular: [series, top[10], movie(13)] };
    const rows = arrangeHomeRows(sections, feed, () => true);
    assert.deepEqual(rowTitles(rows.top, sections[0]), top.slice(0, 10));
    assert.deepEqual(rows.new, [series, top[10], top[0], top[1]]);
    assert.deepEqual(rows.popular, [movie(13), series, top[10]]);
    assert.equal(feed.new[0], top[0]);
});

test("Home respects media filters and only counts displayable titles", () => {
    const upcoming = { ...movie(2), release_date: "2999-01-01" };
    const feed = { top: [series, upcoming, { ...movie(3), poster_path: null }], new: [movie(3), series, movie(4)], popular: [] };
    const rows = arrangeHomeRows(sections, feed, item => mediaTypeOf(item) === "movie");
    assert.deepEqual(rowTitles(rows.top, sections[0]), []);
    assert.deepEqual(rowTitles(rows.top, { upcoming: true }), [upcoming]);
    assert.deepEqual(rows.new, [movie(3), movie(4)]);
});

test("Details show readable dates and correctly pluralized counts", () => {
    assert.equal(formatRelease("2010-07-15"), "July 15, 2010");
    assert.equal(formatRelease(null), "");
    assert.equal(formatCount(1, "season"), "1 season");
    assert.equal(formatCount(41049, "vote"), "41,049 votes");
    assert.equal(formatCount(undefined, "episode"), "");
});
