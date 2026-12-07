import {test, expect, Locator, Page} from '@playwright/test';
import {Monitoring} from './page-object-models/monitoring';
import {restoreDatabaseSnapshot} from './utils';
import {getStorageState} from './utils/storage-state';

/**
 * At the default 1280px viewport there is no room for a pinned widget beside the monitoring
 * list and a usable article, so pinning narrows the list and unpinning gives the width back.
 */

const ARTICLE = 'test sports story';

async function openArticleForEditing(page: Page): Promise<void> {
    const monitoring = new Monitoring(page);

    await page.goto('/#/workspace/monitoring');
    await monitoring.selectDeskOrWorkspace('Sports');

    const workingStage = page.getByTestId('monitoring-group')
        .and(page.locator('[data-test-value="Sports / Working Stage"]'));

    await monitoring.executeActionOnMonitoringItem(
        workingStage.getByTestId('article-item').filter({hasText: ARTICLE}),
        'Edit',
    );

    await expect(page.getByTestId('authoring')).toBeVisible();
}

async function width(locator: Locator): Promise<number> {
    const box = await locator.boundingBox();

    return Math.round(box?.width ?? 0);
}

/**
 * The splitter resizes over a CSS transition and stores the result after a delay, so a single
 * reading can land mid-way. The width counts once two readings in a row agree.
 */
async function settledWidth(locator: Locator): Promise<number> {
    let previous = -1;
    let current = -1;

    await expect.poll(async () => {
        previous = current;
        current = await width(locator);

        return current === previous;
    }, {intervals: [250]}).toBe(true);

    return current;
}

// pinning is only persisted once the preferences PATCH lands, and a reload has to come after it
function togglePin(page: Page, pinButton: Locator): Promise<unknown> {
    return Promise.all([
        page.waitForResponse((response) =>
            response.url().includes('/preferences/') && response.request().method() === 'PATCH'),
        pinButton.click(),
    ]);
}

async function checkPinnedLayout(
    page: Page,
    openWidget: () => Promise<void>,
    getPinButton: () => Locator,
): Promise<void> {
    const monitoring = page.getByTestId('monitoring-container');
    const authoring = page.getByTestId('authoring-container');

    await openArticleForEditing(page);

    const monitoringBefore = await settledWidth(monitoring);
    const authoringBefore = await settledWidth(authoring);

    await openWidget();
    await togglePin(page, getPinButton());

    const monitoringPinned = await settledWidth(monitoring);

    expect(monitoringPinned).toBeLessThan(monitoringBefore);
    expect(await settledWidth(authoring)).toBeGreaterThan(authoringBefore);

    // the reported bug: a widget already pinned when authoring opens took its room from the article
    await page.reload();
    await expect(page.getByTestId('authoring-widget-panel')).toBeVisible();

    expect(await settledWidth(monitoring)).toBe(monitoringPinned);

    await togglePin(page, getPinButton());

    // exactly, so repeated pinning can not creep the widths
    expect(await settledWidth(monitoring)).toBe(monitoringBefore);
    expect(await settledWidth(authoring)).toBe(authoringBefore);
}

test.describe('pinned widget layout in authoring-angular', () => {
    test.use({storageState: getStorageState({})});

    test('narrows monitoring on pin and on reopen, and restores it on unpin', async ({page}) => {
        await restoreDatabaseSnapshot();

        await checkPinnedLayout(
            page,
            async () => {
                await page.getByTestId('authoring-widget')
                    .and(page.locator('[data-test-value="Comments"]'))
                    .click();
            },
            () => page.getByTestId('authoring-widget-panel').getByTestId('pin-widget'),
        );
    });
});

test.describe('pinned widget layout in authoring-react', () => {
    test.use({storageState: getStorageState({}, {authoringReact: true})});

    test('narrows monitoring on pin and on reopen, and restores it on unpin', async ({page}) => {
        await restoreDatabaseSnapshot();

        await checkPinnedLayout(
            page,
            async () => {
                await page.getByTestId('widget-icon')
                    .and(page.locator('[data-test-value="comments"]'))
                    .click();
            },
            // the ui-framework IconButton renders no data-test-id, only the aria label
            () => page.getByTestId('authoring-widget-panel').getByRole('button', {name: 'Pin'}),
        );
    });
});
