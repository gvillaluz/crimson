import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
    await page.route('https://**/*', route => {
        const { hostname, pathname } = new URL(route.request().url());
        if (hostname !== 'api.themoviedb.org') return route.abort();
        const tv = pathname.includes('/tv');
        const item = {
            id: 42, poster_path: '/poster.jpg', backdrop_path: '/wide.jpg', vote_average: 8,
            ...(tv ? { name: 'Test Show', first_air_date: '2020-01-01', media_type: 'tv' }
                : { title: 'Test Movie', release_date: '2020-01-01', media_type: 'movie' }),
        };
        return route.fulfill({ json: { page: 1, total_pages: 1, results: [item] } });
    });
});

for (const width of [390, 1920]) {
    test('catalog pages share the hero and row layout at ' + width, async ({ page }) => {
        await page.setViewportSize({ width, height: 850 });
        await page.goto('/');
        const row = page.locator('.ranked-section .scroll-row');
        const measure = () => row.evaluate(el => {
            const { x, width } = el.getBoundingClientRect();
            return { x, width };
        });
        const home = await measure();
        for (const label of ['Movies', 'TV Series']) {
            await page.evaluate(() => window.scrollTo({ top: 900, behavior: 'instant' }));
            await expect(page.locator('.hero-copy')).toHaveCSS('opacity', '0');
            const link = page.getByRole('navigation').getByRole('link', { name: label, exact: true });
            await link.click();
            await expect(page.locator('.browse-page .page-heading h1')).toHaveText(label);
            await expect(page.locator('.hero-copy')).toHaveCSS('opacity', '1');
            await expect(page.locator('.hero-backdrop')).toHaveCSS('position', 'fixed');
            expect(await measure()).toEqual(home);
            expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
        }
    });
}

for (const reducedMotion of ['reduce', 'no-preference']) {
    test('page transitions with motion set to ' + reducedMotion, async ({ page }) => {
        await page.emulateMedia({ reducedMotion });
        await page.goto('/');
        await page.evaluate(() => {
            const animate = Element.prototype.animate;
            window.fades = [];
            Element.prototype.animate = function (frames, timing) {
                if (frames[0].opacity === 0 && frames[1].opacity === 1) window.fades.push(location.pathname);
                return animate.call(this, frames, timing);
            };
        });
        await page.getByRole('link', { name: 'Favorites' }).click();
        await expect(page).toHaveURL('/favorites');
        await expect(page.locator('.hero')).toHaveCount(0);
        await page.goBack();
        await expect(page.locator('.hero')).toBeVisible();
        expect(await page.evaluate(() => window.fades)).toEqual(reducedMotion === 'reduce' ? [] : ['/favorites', '/']);
    });
}

test('keyboard suggestions and scoped search show series results above the fold', async ({ page }) => {
    await page.goto('/series');
    await expect(page.locator('.hero')).toBeVisible();
    await page.keyboard.press('/');
    const field = page.getByRole('combobox', { name: 'Search series' });
    await expect(field).toBeFocused();
    await field.fill('Test');
    await expect(page.getByRole('option', { name: /Test Show/ })).toBeVisible();
    await field.press('ArrowDown');
    await expect(page.getByRole('option', { selected: true, name: /Test Show/ })).toBeVisible();
    await field.press('Escape');
    await expect(page.getByRole('listbox')).toHaveCount(0);
    await field.press('Enter');
    await expect(page.getByRole('heading', { name: "Results for 'Test'" })).toBeInViewport();
    await page.getByRole('button', { name: 'Clear results' }).click();
    await expect(field).toHaveValue('');
    await expect(page.locator('.hero')).toBeVisible();
});

test('phone search opens and submits a global query', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.getByRole('button', { name: 'Open search' }).click();
    const field = page.getByRole('combobox', { name: 'Search movies and series' });
    await expect(field).toBeFocused();
    await field.fill('Test');
    await field.press('Enter');
    await expect(page).toHaveURL('/search?q=Test');
    await expect(page.getByRole('button', { name: 'Open search' })).toBeVisible();
});
