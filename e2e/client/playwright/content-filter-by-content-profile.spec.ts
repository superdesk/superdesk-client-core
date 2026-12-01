import {test, expect, Locator} from '@playwright/test';
import {Monitoring} from './page-object-models/monitoring';
import {Authoring} from './page-object-models/authoring';
import {ContentFiltersSettings} from './page-object-models/content-filters-settings';
import {restoreDatabaseSnapshot} from './utils';

// The `profile-filter-operators` record carries a second content profile,
// "Beta Story", with "story 2" moved onto it, and one filter-condition /
// filter / product / subscriber chain per operator, all keyed on that profile.
const SNAPSHOT = {snapshotName: 'profile-filter-operators'};

const BETA_PROFILE = 'Beta Story';

const BETA_ITEM = 'story 2'; // on the Beta Story profile
const STORY_ITEM = 'test sports story'; // on the Story profile

// Ships in `main`; its product blocks only the Football/Basketball sluglines,
// so it receives both items, which proves each publish actually went out.
const CONTROL_SUBSCRIBER = 'Subscriber 1';

test.describe('content filtering by content profile', () => {
    test('a new filter condition offers the Profile field, its operators and the active profiles', async ({page}) => {
        const settings = new ContentFiltersSettings(page);

        await restoreDatabaseSnapshot(SNAPSHOT);

        await settings.openFilterConditionsTab();
        await settings.openNewFilterConditionModal();

        await expect(settings.fieldSelect.locator('option').filter({hasText: /^Profile$/})).toHaveCount(1);
        await settings.fieldSelect.selectOption({label: 'Profile'});

        // the leading blank is Angular's placeholder for the not-yet-set model
        await expect(settings.operatorSelect.locator('option')).toHaveText(['', 'in', 'nin', 'eq', 'ne']);

        // list operators offer the active profiles in a multi-select
        await settings.operatorSelect.selectOption({label: 'in'});

        await settings.openValuesTermDropdown();

        await expect(settings.valuesTermOption(BETA_PROFILE)).toBeVisible();
        await expect(settings.valuesTermOption('Story')).toBeVisible();

        // comparison operators offer the same profiles in a single select
        await settings.operatorSelect.selectOption({label: 'eq'});
        await expect(settings.valueSelect.locator('option').filter({hasText: BETA_PROFILE})).toHaveCount(1);
        await expect(settings.valueSelect.locator('option').filter({hasText: /^Story$/})).toHaveCount(1);

        // "eq Beta Story" would collide with the record's seeded condition
        // (identical settings are rejected), so save against the Story profile
        await settings.nameInput.fill('Story profile condition');
        await settings.valueSelect.selectOption({label: 'Story'});
        await settings.saveButton.click();

        await expect(settings.filterConditionRow('Story profile condition')).toBeVisible();
        await expect(settings.filterConditionRow('Story profile condition'))
            .toContainText('(Profile eq Story)');
    });

    test('publishing routes items to subscribers per the in/eq/nin/ne profile filters', async ({page}) => {
        test.setTimeout(90000);

        const monitoring = new Monitoring(page);
        const authoring = new Authoring(page);

        await restoreDatabaseSnapshot(SNAPSHOT);

        const publishItem = async (itemName: string) => {
            await page.goto('/#/workspace/monitoring');
            await monitoring.executeActionOnMonitoringItem(
                page.getByTestId('article-item').filter({hasText: itemName}),
                'Edit',
            );

            // No target subscribers, so routing is decided only by the products' filters.
            await authoring.publish({subscribers: []});
        };

        await publishItem(STORY_ITEM);
        await expect(page.getByText('Item published', {exact: false})).toBeVisible();
        await publishItem(BETA_ITEM);

        const queueItem = (article: string, subscriber: string): Locator =>
            page.getByTestId('publish-queue-item').filter({hasText: article}).filter({hasText: subscriber});

        // The queue is only read on page load and a row can land just after
        // publishing, so reload until the control rows show. Both items reaching
        // the control subscriber proves both publishes went out, so the
        // absence assertions below cannot pass vacuously.
        await expect(async () => {
            await page.goto('/#/publish_queue');
            await expect(queueItem(STORY_ITEM, CONTROL_SUBSCRIBER)).toBeVisible({timeout: 2000});
            await expect(queueItem(BETA_ITEM, CONTROL_SUBSCRIBER)).toBeVisible({timeout: 2000});
        }).toPass({timeout: 25000});

        // the item on the named profile is sent by the inclusion operators only
        await expect(queueItem(BETA_ITEM, 'Profile in subscriber')).toBeVisible();
        await expect(queueItem(BETA_ITEM, 'Profile eq subscriber')).toBeVisible();
        await expect(queueItem(BETA_ITEM, 'Profile nin subscriber')).toHaveCount(0);
        await expect(queueItem(BETA_ITEM, 'Profile ne subscriber')).toHaveCount(0);

        // the item on the other profile is sent by the exclusion operators only
        await expect(queueItem(STORY_ITEM, 'Profile nin subscriber')).toBeVisible();
        await expect(queueItem(STORY_ITEM, 'Profile ne subscriber')).toBeVisible();
        await expect(queueItem(STORY_ITEM, 'Profile in subscriber')).toHaveCount(0);
        await expect(queueItem(STORY_ITEM, 'Profile eq subscriber')).toHaveCount(0);
    });
});
