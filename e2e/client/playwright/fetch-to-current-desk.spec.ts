import {test, expect} from '@playwright/test';
import {Monitoring} from './page-object-models/monitoring';
import {restoreDatabaseSnapshot} from './utils';
import {assertOk, withApiContext} from './utils/api';
import {setUserPreference} from './utils/preferences-api';
import {TreeSelectDriver} from './utils/tree-select-driver';

const ingestHeadline = 'Indonesia opens pasteurized milk facility to back free meals program';

function getDeskId(name: string): Promise<string> {
    return withApiContext(async (api) => {
        const response = await api.get('desks', {params: {where: JSON.stringify({name})}});

        await assertOk(response, `finding desk ${name}`);

        return (await response.json())._items[0]._id;
    });
}

test('Fetch To preselects the current desk, not the last Send to destination', async ({page}) => {
    await restoreDatabaseSnapshot();

    // the preference Send to stores after sending to Education
    await setUserPreference('destination:active', {type: 'desk', desk: await getDeskId('Education'), stage: null});

    const monitoring = new Monitoring(page);

    await page.goto('/#/workspace/monitoring');
    await monitoring.selectDeskOrWorkspace('Finance');

    await page.goto('/#/search?repo=ingest');
    await monitoring.executeActionOnMonitoringItem(
        page.getByTestId('article-item').filter({hasText: ingestHeadline}),
        'Fetch To',
    );

    const destination = new TreeSelectDriver(
        page,
        page.getByTestId('interactive-actions-panel').getByTestId('destination-select'),
    );

    await expect.poll(() => destination.getValues()).toEqual(['Finance']);
});
