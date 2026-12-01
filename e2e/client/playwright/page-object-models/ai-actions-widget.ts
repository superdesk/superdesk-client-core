import {Locator, Page} from '@playwright/test';
import {Authoring} from './authoring';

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

    async runAction(name: string): Promise<void> {
        await this.action(name).getByRole('button').click();
    }

    async apply(index: number): Promise<void> {
        await this.suggestions.nth(index).getByTestId('ai-actions-apply').click();
    }
}
