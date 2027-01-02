import { test, expect } from '@playwright/test';

const film = { id: 42, title: 'Test Movie', release_date: '2020-01-01', runtime: 100, genres: [], media_type: 'movie' };
const show = { id: 42, name: 'Test Show', number_of_seasons: 2, genres: [] };
const episodes = [1, 2].map(n => ({
    episode_number: n, name: 'A long episode name for testing narrow screens ' + n,
    air_date: '2020-01-01', runtime: 50,
}));

test.beforeEach(async ({ page }) => {
    await page.route('https://**/*', route => {
        const { hostname, pathname } = new URL(route.request().url());
        if (hostname === 'api.themoviedb.org') {
            const json = pathname === '/3/movie/42' ? film
                : pathname === '/3/tv/42' ? show
                : pathname.includes('/season/') ? { episodes }
                : { results: [film], cast: [], crew: [] };
            return route.fulfill({ json });
        }
        // Keep the real cross-origin boundary without loading third-party scripts.
        return route.fulfill({ contentType: 'text/html', body: '<body>Test player</body>' });
    });
});

const home = page => page.getByRole('link', { name: 'Home', exact: true });
const frame = page => page.locator('iframe.video');
const sandbox = 'allow-scripts allow-same-origin allow-presentation';
const vidriftSandbox = sandbox + ' allow-popups';
const server = (page, n) => page.getByRole('button', { name: 'Server ' + n, exact: true });

async function expectVidora(page) {
    await expect(page.getByText(/Server 2 may open pop-up ads/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Load Vidora' })).toHaveCount(0);
    await expect(frame(page)).toHaveAttribute('src', /vidora\.ac\//);
    expect(await frame(page).getAttribute('sandbox')).toBeNull();
}

async function goHome(page, keyboard = false) {
    await expect(home(page)).toHaveAttribute('href', '/');
    if (keyboard) await home(page).press('Enter');
    else await home(page).click();
    await expect(page).toHaveURL('/');
    await expect(page.locator('.home-page')).toBeVisible();
    await expect(frame(page)).toHaveCount(0);
}

for (const category of ['movie', 'tv']) {
    for (const width of [320, 390, 768, 1024, 1440]) {
        test(category + ' direct to Home at ' + width, async ({ page }) => {
            await page.setViewportSize({ width, height: 900 });
            await page.goto('/watch/' + category + '/42');
            await expect(frame(page)).toHaveAttribute('src', /^https:\/\/embed\.vidrift\.net\//);
            await expect(frame(page)).toHaveAttribute('sandbox', vidriftSandbox);
            if (category === 'tv') await expect(page.locator('.watch-label')).toContainText('A long');
            await expect(home(page)).toBeInViewport({ ratio: 1 });
            await expect(server(page, 3)).toBeInViewport({ ratio: 1 });
            expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
            await goHome(page, width === 1024);
        });
    }
}

test('Home while details are pending', async ({ page }) => {
    await page.route('**/movie/42?*', () => {});
    await page.goto('/watch/movie/42', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('Loading player details...')).toBeVisible();
    await goHome(page);
});

test('Home after a details failure', async ({ page }) => {
    await page.route('**/movie/42?*', route => route.abort());
    await page.goto('/watch/movie/42');
    await expect(page.getByText("Couldn't load details")).toBeVisible();
    await goHome(page);
});

test('switch both ways and reload the selected episode', async ({ page }) => {
    await page.goto('/watch/tv/42');
    const reminder = page.getByText('Server 1 may open pop-up ads.', { exact: false });
    await expect(reminder).toBeVisible();
    await expect(frame(page)).toHaveAttribute('sandbox', vidriftSandbox);
    await page.getByText('Season 1').click();
    await page.getByText('Season 2').click();
    await page.locator('.series').nth(1).click();
    for (const n of [2, 1, 2]) {
        await server(page, n).click();
        if (n === 2) await expectVidora(page);
        else await expect(frame(page)).toHaveAttribute('sandbox', vidriftSandbox);
        await expect(reminder).toBeVisible({ visible: n === 1 });
        await expect(frame(page)).toHaveAttribute('src', n === 2 ? /vidora.ac\/tv\/42\/2\/2/ : /vidrift.net\/embed\/tv\/42\/2\/2/);
    }
    await page.reload();
    await expectVidora(page);
    await expect(frame(page)).toHaveAttribute('src', /vidora.ac\/tv\/42\/2\/2/);
    await goHome(page);
});

test('Server 3 keeps the sandbox, validates progress and resumes a saved episode', async ({ page }) => {
    await page.clock.install();
    await page.goto('/watch/tv/42');
    await server(page, 3).click();
    const src = 'https://player.embedheaven.st/tv/42/1/1?autoplay=1&autoSubs=1&subLang=en';
    await expect(frame(page)).toHaveAttribute('src', src);
    await expect(frame(page)).toHaveAttribute('sandbox', sandbox);
    const player = frame(page).contentFrame().locator('body');
    const send = patch => player.evaluate((_, patch) => parent.postMessage({
        type: 'embedheaven:state', id: 42, mediaType: 'tv', season: 1, episode: 1,
        position: 128, duration: 3000, ...patch,
    }, '*'), patch);
    const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('continue_watching') || '[]')[0]?.time);
    await send({ id: 43 });
    await send({ episode: 2 });
    await send({ season: 2 });
    await send({ duration: 6000 });
    await expect(page.getByText(/much longer than expected/)).toBeVisible();
    expect(await saved()).toBeUndefined();
    await send({});
    await expect.poll(saved).toBe(128);
    await page.reload();
    await expect(frame(page)).toHaveAttribute('src', src + '&progress=128');
    await send({ position: 15 });
    await page.clock.fastForward(23000);
    await expect(page.getByText('Try Server 1')).toBeVisible();
    await send({ position: 128 });
    await expect(page.getByText('Try Server 1')).toBeHidden();
    await server(page, 2).click();
    await expectVidora(page);
    await expect(frame(page)).toHaveAttribute('src', /startAt=128/);
    await server(page, 3).click();
    await expect(frame(page)).toHaveAttribute('src', src + '&progress=128');
    await server(page, 1).click();
    await expect(frame(page)).toHaveAttribute('sandbox', vidriftSandbox);
    await goHome(page);
});

test('details trail and direct Home remain independent', async ({ page }) => {
    await page.goto('/movie/42/original');
    await expect(home(page)).toBeVisible();
    await page.getByText('Watch now').click();
    await page.getByText('Back to details').click();
    await expect(page).toHaveURL('/movie/42/original');
    await page.getByText('Watch now').click();
    await goHome(page);
});

async function progress(page, overrides = {}) {
    await page.frameLocator('iframe.video').getByText('Test player').evaluate((_, data) => {
        window.parent.postMessage(data, '*');
    }, { type: 'vidrift:progress', tmdbId: 42, mediaType: 'movie', currentTime: 600, duration: 6000, ...overrides });
}

test('continue watching survives Home and ignores premature progress', async ({ page }) => {
    await page.goto('/watch/movie/42');
    await progress(page);
    await goHome(page);
    await page.getByRole('link', { name: /Continue watching Test Movie.*10%/ }).click();
    await progress(page, { currentTime: 15 });
    await server(page, 2).click();
    await expectVidora(page);
    await expect(frame(page)).toHaveAttribute('src', /startAt=600/);
    await goHome(page);
});

test('wrong title and suspicious duration cannot write progress', async ({ page }) => {
    await page.goto('/watch/movie/42');
    await progress(page, { tmdbId: 77 });
    await progress(page, { duration: 10000 });
    await expect(page.getByText(/much longer than expected/)).toBeVisible();
    await expect(server(page, 1)).toHaveAttribute('aria-pressed', 'true');
    await page.getByText('Try Server 2').click();
    await expectVidora(page);
    await page.reload();
    await expect(frame(page)).toHaveAttribute('src', /vidrift.net/);
    await goHome(page);
    await expect(page.locator('.continue-card')).toHaveCount(0);
});

test('startup delay offers a manual switch', async ({ page }) => {
    await page.clock.install();
    await page.goto('/watch/movie/42');
    await expect(frame(page)).toBeVisible();
    await page.clock.fastForward(23000);
    await expect(page.getByText('Try Server 2')).toBeVisible();
    await expect(server(page, 1)).toHaveAttribute('aria-pressed', 'true');
    await page.getByText('Try Server 2').click();
    await expectVidora(page);
    await page.clock.fastForward(23000);
    await expect(page.getByText('Try Server 1')).toBeVisible();
    await expect(server(page, 2)).toHaveAttribute('aria-pressed', 'true');
    expect(await page.evaluate(() => localStorage.getItem('player_server'))).not.toBe('vidora');
    await server(page, 2).click();
    await page.reload();
    await expect(server(page, 2)).toHaveAttribute('aria-pressed', 'true');
    await goHome(page);
});

test.describe('touch screens', () => {
    test.use({ hasTouch: true });
    test('Server 3 keeps its settings menu usable after rotation and server switches', async ({ page }) => {
        await page.goto('/watch/tv/42');
        await server(page, 3).click();
        const video = frame(page);
        await expect(video).toHaveAttribute('src', /player\.embedheaven\.st/);
        for (const [width, height] of [[320, 568], [390, 844], [480, 320], [568, 320], [844, 390]]) {
            await page.setViewportSize({ width, height });
            await expect(video).toBeInViewport({ ratio: 0.99 });
            const menu = await video.contentFrame().locator('body').evaluate(() => [innerWidth, innerHeight]);
            expect(menu[0]).toBeGreaterThanOrEqual(450);
            expect(menu[1]).toBeGreaterThanOrEqual(width < height ? 370 : 235);
            const box = await video.boundingBox();
            expect(box.width).toBeLessThanOrEqual(width + 1);
            expect(box.height).toBeLessThanOrEqual(height);
        }
        await page.setViewportSize({ width: 390, height: 844 });
        await server(page, 1).click();
        await expect(video).toHaveCSS('transform', 'none');
        expect((await video.boundingBox()).height).toBeLessThan(225);
    });

    for (const [width, height] of [[480, 320], [568, 320], [640, 360], [667, 375], [844, 390]]) {
        test('landscape player fits at ' + width, async ({ page }) => {
            await page.setViewportSize({ width, height });
            await page.goto('/watch/tv/42');
            await expect(page.locator('.watch-label')).toContainText('A long');
            await expect(frame(page)).toBeInViewport({ ratio: 0.99 });
            await goHome(page);
        });
    }
});

test('unreadable episode bookmark', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('progress_42', '{'));
    await page.goto('/watch/tv/42');
    await expect(frame(page)).toHaveAttribute('src', /tv\/42\/1\/1/);
    await goHome(page);
});

for (const path of ['/movie/42/testmovie', '/series/42/testshow']) {
    test('mobile navigation from ' + path, async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        await page.goto(path);
        const nav = page.locator('.navbar');
        const bar = nav.getByRole('navigation', { name: 'Main' });
        await expect(bar).toHaveCSS('position', 'fixed');
        for (const [name, href] of [['Home', '/'], ['Movies', '/movie'], ['TV Series', '/series'], ['Favorites', '/favorites']]) {
            await expect(nav.getByRole('link', { name, exact: true })).toHaveAttribute('href', href);
        }
        await nav.getByRole('link', { name: 'Home', exact: true }).click();
        await expect(page.locator('.home-page')).toBeVisible();
        await expect(bar.getByRole('link', { name: 'Home', exact: true })).toHaveClass(/active/);
        await expect(bar).toBeInViewport();
    });
}
