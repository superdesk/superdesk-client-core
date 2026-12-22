import {test, expect, Page, Request} from '@playwright/test';
import {AIActionsWidget, openSportsArticle} from './page-object-models/ai-actions-widget';
import {restoreDatabaseSnapshot} from './utils';
import {seedAIActions} from './utils/ai-api';
import {IFakeAIProvider, startFakeAIProvider} from './utils/fake-ai-provider';

const ARTICLE = 'test sports story';

const ANSWERS = [
    'Sports desk wins the championship',
    'Championship goes to the sports desk',
    'A title for the sports desk',
];

function isOutcomeReport(request: Request): boolean {
    return request.method() === 'PATCH' && new URL(request.url()).pathname.includes('/ai_events/');
}

async function runHeadlineIdeas(page: Page, widget: AIActionsWidget): Promise<string> {
    const run = page.waitForResponse((response) =>
        response.request().method() === 'POST' && new URL(response.url()).pathname.endsWith('/run'),
    );

    await widget.runAction('Headline ideas');
    await expect(widget.suggestions).toHaveCount(ANSWERS.length);

    return (await (await run).json()).event_id;
}

test.describe('AI Actions widget: what the editor did with an answer', () => {
    let fakeProvider: IFakeAIProvider;

    // Copy writes to the clipboard, which headless Chromium refuses without the permission
    test.use({permissions: ['clipboard-read', 'clipboard-write']});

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

    test('reports an applied answer and which one it was', async ({page}) => {
        const widget = new AIActionsWidget(page);

        await openSportsArticle(page, ARTICLE, 'Edit');
        await widget.open();
        const eventId = await runHeadlineIdeas(page, widget);

        const report = page.waitForRequest(isOutcomeReport);

        await widget.apply(1);

        const request = await report;

        expect(new URL(request.url()).pathname).toContain(`/ai_events/${eventId}`);
        expect(request.postDataJSON()).toEqual({outcome: 'accepted', applied_index: 1, user_action: 'apply'});
    });

    test('reports a copied answer as used', async ({page}) => {
        const widget = new AIActionsWidget(page);

        await openSportsArticle(page, ARTICLE, 'Edit');
        await widget.open();
        const eventId = await runHeadlineIdeas(page, widget);

        const report = page.waitForRequest(isOutcomeReport);

        await widget.copy(0);

        const request = await report;

        expect(new URL(request.url()).pathname).toContain(`/ai_events/${eventId}`);
        expect(request.postDataJSON()).toEqual({outcome: 'accepted', applied_index: 0, user_action: 'copy'});
    });
});
