import {Locator, Page} from '@playwright/test';
import {Authoring} from './authoring';
import {AuthoringReact} from './authoring-react';
import {Monitoring} from './monitoring';

/** Opens an article from a Sports monitoring group, for editing or read-only */
export async function openSportsArticle(
    page: Page,
    title: string,
    action: 'Edit' | 'Open',
    group: string = 'Sports / Working Stage',
): Promise<void> {
    const monitoring = new Monitoring(page);

    await page.goto('/#/workspace/monitoring');
    await monitoring.selectDeskOrWorkspace('Sports');

    const monitoringGroup = page.getByTestId('monitoring-group')
        .and(page.locator(`[data-test-value="${group}"]`));

    await monitoring.executeActionOnMonitoringItem(
        monitoringGroup.getByTestId('article-item').filter({hasText: title}),
        action,
    );
}

export class AIActionsWidget {
    private readonly page: Page;
    private panel: Locator;

    constructor(page: Page) {
        this.page = page;
        this.panel = page.getByTestId('authoring-widget-panel');
    }

    async open(): Promise<void> {
        this.panel = await new Authoring(this.page).openWidget('AI Actions');
    }

    // authoring-react's tabs carry the widget id rather than its label
    async openInAuthoringReact(): Promise<void> {
        this.panel = await new AuthoringReact(this.page).openWidgetByIcon('ai-actions');
    }

    get groups(): Locator {
        return this.panel.getByTestId('ai-actions-group');
    }

    group(actionType: string): Locator {
        return this.groups.and(this.page.locator(`[data-test-value="${actionType}"]`));
    }

    action(name: string): Locator {
        return this.panel.getByTestId('ai-actions-action').and(this.page.locator(`[data-test-value="${name}"]`));
    }

    get suggestions(): Locator {
        return this.panel.getByTestId('ai-actions-suggestion');
    }

    applyButton(index: number): Locator {
        return this.suggestions.nth(index).getByTestId('ai-actions-apply');
    }

    async runAction(name: string): Promise<void> {
        await this.action(name).getByRole('button').click();
    }

    async apply(index: number): Promise<void> {
        await this.applyButton(index).click();
    }

    // IconButton takes no data-test-id, so it is found by its label like the other icon buttons here
    async copy(index: number): Promise<void> {
        await this.suggestions.nth(index).getByRole('button', {name: 'Copy'}).click();
    }

    async backToList(): Promise<void> {
        await this.panel.getByRole('button', {name: 'Back to AI actions'}).click();
    }

    // authoring-angular's header of a React widget
    async togglePin(): Promise<void> {
        await this.panel.getByRole('button', {name: 'Pin/Unpin'}).click();
    }
}
