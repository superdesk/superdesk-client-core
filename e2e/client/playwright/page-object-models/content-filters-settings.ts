import {Locator, Page, expect} from '@playwright/test';

export class ContentFiltersSettings {
    private page: Page;

    constructor(page: Page) {
        this.page = page;
    }

    async openFilterConditionsTab(): Promise<void> {
        await this.page.goto('/#/settings/content-filters');
        await this.page.getByRole('button', {name: 'Filter Conditions'}).click();
        await expect(this.page.getByTestId('add-new-filter-condition')).toBeVisible();
    }

    get filterConditionModal(): Locator {
        return this.page.getByTestId('filter-condition-modal');
    }

    async openNewFilterConditionModal(): Promise<void> {
        await this.page.getByTestId('add-new-filter-condition').click();
        await expect(this.fieldSelect).toBeVisible();
    }

    get nameInput(): Locator {
        return this.filterConditionModal.locator('#filterCondition-name');
    }

    get fieldSelect(): Locator {
        return this.filterConditionModal.getByTestId('filter-condition-field');
    }

    get operatorSelect(): Locator {
        return this.filterConditionModal.getByTestId('filter-condition-operator');
    }

    // single-value select, rendered for comparison operators (eq, ne, ...)
    get valueSelect(): Locator {
        return this.filterConditionModal.getByTestId('filter-condition-value');
    }

    // multi-value term editor, rendered for list operators (in, nin)
    get valuesTermEditor(): Locator {
        return this.filterConditionModal.getByTestId('filter-condition-values');
    }

    /**
     * Opens the term editor's dropdown. Reading its option list is reliable;
     * committing a term through its typeahead is known to flake (see
     * content-filters.spec.ts), so specs assert on the list and build
     * list-valued conditions through fixtures instead.
     */
    async openValuesTermDropdown(): Promise<void> {
        await this.valuesTermEditor.getByTestId('meta-terms-toggle').click();
    }

    // The item text carries tree markup, so match the term button by its
    // accessible name rather than the list item's raw text.
    valuesTermOption(name: string): Locator {
        return this.valuesTermEditor
            .getByTestId('dropdown__item')
            .getByRole('button', {name: name, exact: true});
    }

    get saveButton(): Locator {
        return this.filterConditionModal.getByRole('button', {name: 'Save', exact: true});
    }

    filterConditionRow(name: string): Locator {
        return this.page.getByTestId('filter-condition-row').filter({hasText: name});
    }
}
