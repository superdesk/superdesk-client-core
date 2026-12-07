import {test, expect, Locator, Page} from '@playwright/test';
import {Monitoring} from './page-object-models/monitoring';
import {restoreDatabaseSnapshot, s} from './utils';

async function multiSelect(item: Locator): Promise<void> {
    await item.locator(s('item-type-and-multi-select')).hover();
    const checkbox = item.locator(s('multi-select-checkbox'));

    await checkbox.click();
    await expect(checkbox).toHaveAttribute('aria-checked', 'true');
}

async function clickBulkAction(page: Page, action: string): Promise<void> {
    const container = page.locator(s('multi-actions'));

    await expect(container).toBeVisible({timeout: 30000});

    const inline = container.locator(s(action));
    const overflowToggle = container.locator(s('multi-actions--indicator'));

    // Auto overflow keeps the items that did not fit mounted but hidden, and shows all of them for a
    // moment while it re-measures, so retry until the action is clicked where it ends up.
    await expect(async () => {
        if (await inline.isVisible()) {
            await inline.click({timeout: 2000});
        } else {
            await overflowToggle.click({timeout: 2000});

            // The popover is portalled to document.body, so it is not nested under the bar.
            await page.locator(s('multi-actions--popover', action)).click({timeout: 2000});
        }
    }).toPass();
}

function packageGroupItems(page: Page, groupId: string): Locator {
    return page.locator(s('authoring', `package-group=${groupId}`, 'package-items'));
}

test.describe('package', () => {
    test('increment package version', {
        annotation: [
            {type: 'confluence', description: '1310294142 partial'}, // Add single item to existing package (AUTOMATED)
        ],
    }, async ({page}) => {
        const monitoring = new Monitoring(page);

        await restoreDatabaseSnapshot();
        await page.goto('/#/workspace/monitoring');
        await monitoring.selectDeskOrWorkspace('Sports');

        await monitoring.executeActionOnMonitoringItem(
            page.locator(s('article-item=Package Highlight 1')),
            'Edit',
        );
        await expect(page.locator(s('authoring'))).toBeVisible();

        await monitoring.executeSubmenuAction(
            page.locator(s('monitoring-group=Sports / Working Stage', 'article-item=test sports story')),
            'Add to current',
            'main',
            {innerByTestId: 'add-to-package-group=main'},
        );

        await page.locator(s('authoring-topbar', 'save')).click();
        await expect(
            page.locator(s('authoring-topbar', 'save')).locator(s('loading-indicator')),
        ).not.toBeVisible();

        await page.locator(s('navigation-tabs', 'authoring-widget=Versions/History')).click();
        await expect(
            page.locator(s('authoring-widget-panel=Versions/History', 'article-version')),
        ).toHaveCount(2);
    });

    test('add to current package removed after adding an item', async ({page}) => {
        const monitoring = new Monitoring(page);

        await restoreDatabaseSnapshot();
        await page.goto('/#/workspace/monitoring');
        await monitoring.selectDeskOrWorkspace('Sports');

        await monitoring.executeActionOnMonitoringItem(
            page.locator(s('article-item=Package Highlight 1')),
            'Edit',
        );
        await expect(page.locator(s('authoring'))).toBeVisible();

        const targetItem = page.locator(
            s('monitoring-group=Sports / Working Stage', 'article-item=test sports story'),
        );

        await monitoring.executeSubmenuAction(
            targetItem,
            'Add to current',
            'main',
            {innerByTestId: 'add-to-package-group=main'},
        );

        await targetItem.hover();
        await targetItem.locator(s('context-menu-button')).click();

        await expect(page.locator(s('context-menu'))).toBeVisible();
        await expect(
            page.locator(s('context-menu')).getByRole('button', {name: 'Add to current'}),
        ).toHaveCount(0);
    });

    test('create package from multiple items via bulk action', {
        annotation: [
            {type: 'confluence', description: '1308524947 partial'}, // Create package from multiple items
        ],
    }, async ({page}) => {
        const monitoring = new Monitoring(page);

        await restoreDatabaseSnapshot();
        await page.goto('/#/workspace/monitoring');
        await monitoring.selectDeskOrWorkspace('Sports');

        await multiSelect(
            page.locator(s('monitoring-group=Sports / Working Stage', 'article-item=test sports story')),
        );
        await multiSelect(
            page.locator(s('monitoring-group=Sports / Working Stage', 'article-item=story 2')),
        );

        await clickBulkAction(page, 'Create Package');

        await expect(page.locator(s('authoring'))).toBeVisible();
        await expect(packageGroupItems(page, 'main')).toHaveCount(2);
    });

    test('create package by combining an item with the currently open item', async ({page}) => {
        const monitoring = new Monitoring(page);

        await restoreDatabaseSnapshot();
        await page.goto('/#/workspace/monitoring');
        await monitoring.selectDeskOrWorkspace('Sports');

        await page
            .locator(s('monitoring-group=Sports / Working Stage', 'article-item=story 2'))
            .dblclick();
        await expect(page.locator(s('authoring'))).toBeVisible();

        await monitoring.executeActionOnMonitoringItem(
            page.locator(s('monitoring-group=Sports / Working Stage', 'article-item=test sports story')),
            'Combine with current',
        );

        await expect(packageGroupItems(page, 'main')).toHaveCount(2);
    });

    test('add multiple items to the currently open package via bulk action', {
        annotation: [
            // Add multiple items to existing package (AUTOMATED)
            {type: 'confluence', description: '1310294139 partial'},
        ],
    }, async ({page}) => {
        const monitoring = new Monitoring(page);

        await restoreDatabaseSnapshot();
        await page.goto('/#/workspace/monitoring');
        await monitoring.selectDeskOrWorkspace('Sports');

        await monitoring.executeActionOnMonitoringItem(
            page.locator(s('article-item=Package Highlight 1')),
            'Edit',
        );
        await expect(page.locator(s('authoring'))).toBeVisible();

        await multiSelect(
            page.locator(s('monitoring-group=Sports / Working Stage', 'article-item=test sports story')),
        );
        await multiSelect(
            page.locator(s('monitoring-group=Sports / Working Stage', 'article-item=story 2')),
        );

        await clickBulkAction(page, 'Add to Current Package');

        await expect(packageGroupItems(page, 'main')).toHaveCount(3);
        await expect(page.locator(s('authoring', 'package-items=test sports story'))).toBeVisible();
        await expect(page.locator(s('authoring', 'package-items=story 2'))).toBeVisible();
    });

    test('create package from a published item via global search', {
        annotation: [
            {type: 'confluence', description: '1310294136 partial'}, // Create a package from a single item
        ],
    }, async ({page}) => {
        await restoreDatabaseSnapshot();
        await page.goto('/#/search?repo=published');

        const publishedItem = page.locator(s('article-item=Story 5'));

        await expect(publishedItem).toBeVisible();

        await publishedItem.hover();
        await publishedItem.locator(s('context-menu-button')).click();
        await page.locator(s('context-menu'))
            .getByRole('button', {name: 'Create package', exact: true})
            .click();

        await expect(page.locator(s('authoring'))).toBeVisible();
        await expect(packageGroupItems(page, 'main')).toHaveCount(1);
        await expect(page.locator(s('authoring', 'package-items=Story 5'))).toBeVisible();
    });
});
