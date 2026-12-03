import {test, expect} from '@playwright/test';
import {AIActionsWidget, openSportsArticle} from './page-object-models/ai-actions-widget';
import {AuthoringReact} from './page-object-models/authoring-react';
import {restoreDatabaseSnapshot} from './utils';
import {seedAIActions} from './utils/ai-api';
import {IFakeAIProvider, startFakeAIProvider} from './utils/fake-ai-provider';
import {getStorageState} from './utils/storage-state';

const ARTICLE = 'test sports story';

const ANSWERS = [
    'Sports desk wins the championship',
    'Championship goes to the sports desk',
    'A title for the sports desk',
];

test.describe('AI Actions widget in authoring-react', () => {
    test.use({storageState: getStorageState({}, {authoringReact: true})});

    let fakeProvider: IFakeAIProvider;

    test.beforeAll(async () => {
        fakeProvider = await startFakeAIProvider(ANSWERS);
    });

    test.afterAll(async () => {
        await fakeProvider.close();
    });

    test.beforeEach(async () => {
        await restoreDatabaseSnapshot();
        await seedAIActions(fakeProvider.baseUrl, fakeProvider.model);
    });

    // the editor's saved state of a field used to win over the applied text
    test('applies an answer to the headline and to the abstract', async ({page}) => {
        const authoring = new AuthoringReact(page);
        const widget = new AIActionsWidget(page);

        await openSportsArticle(page, ARTICLE, 'Edit');
        await authoring.waitUntilOpen();
        await widget.openInAuthoringReact();

        await widget.runAction('Headline ideas');
        await expect(widget.suggestions.getByTestId('ai-actions-suggestion-text')).toHaveText(ANSWERS);
        await widget.apply(1);

        await expect(authoring.fieldContainer('headline')).toContainText(ANSWERS[1]);

        await widget.backToList();
        await widget.runAction('Abstract summary');
        await widget.apply(0);

        await expect(authoring.fieldContainer('abstract')).toContainText(ANSWERS[0]);
        await expect(authoring.saveButtonReact).toBeEnabled();
    });
});
