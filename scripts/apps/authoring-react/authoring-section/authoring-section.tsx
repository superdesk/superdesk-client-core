import React, {RefObject} from 'react';
import {
    IAuthoringFieldV2,
    IAuthoringSectionTheme,
    IFieldsV2,
    IVocabularyItem,
    IAuthoringValidationErrors,
} from 'superdesk-api';
import {Map} from 'immutable';
import classNames from 'classnames';
import {IToggledFields} from '../authoring-react';
import {AuthoringSectionField} from './authoring-section-field';
import {IGetFieldContainerOptions} from './get-field-container';
import {IEditorTheme} from 'apps/authoring/authoring/editor-themes';

export interface IPropsAuthoringSection<T> {
    fieldRefs: {[fieldId: string]: RefObject<HTMLDivElement>};
    language: string;
    fieldsData: Map<string, unknown>;
    fields: IFieldsV2;
    onChange(fieldId: string, value: unknown): void;
    reinitialize(item: T): void;
    readOnly: boolean;
    userPreferencesForFields: {[fieldId: string]: unknown};
    useHeaderLayout?: boolean;
    toggledFields: IToggledFields;
    toggleField(fieldId: string): void;
    setUserPreferencesForFields(userPreferencesForFields: {[fieldId: string]: unknown}): void;
    getVocabularyItems(vocabularyId: string): Array<IVocabularyItem>;
    validationErrors: IAuthoringValidationErrors;
    uiTheme?: IAuthoringSectionTheme;

    // the keys `uiTheme` was built from, exposed on the section for e2e tests
    editorTheme?: IEditorTheme;
    item: T;
    computeLatestEntity(options?: {preferIncomplete?: boolean}): any;
    fieldTemplate: IGetFieldContainerOptions['fieldTemplate'];
}

// Fields fill a row in order until the next one would take it past 100%, then start a new row.
function groupItemsToRows<T>(items: Array<T>, getWidth: (item: T) => number): Array<Array<T>> {
    const rows: Array<Array<T>> = [];
    let rowWidth = 100; // so the first field opens a row

    for (const item of items) {
        const width = getWidth(item);

        if (rowWidth + width > 100.01) { // tolerance for thirds
            rows.push([]);
            rowWidth = 0;
        }

        rows[rows.length - 1].push(item);
        rowWidth += width;
    }

    return rows;
}

// A field with no configured width takes the whole row. `getContentProfile` defaults it that way
// too, but profiles built in code (packages, the description field on media items) leave it unset.
// Content fields are full or half: a third or quarter a profile still has is shown as half.
function getFieldWidth(field: IAuthoringFieldV2, useHeaderLayout: boolean): number {
    const width = field.fieldConfig.width ?? 100;

    return useHeaderLayout || width >= 100 ? width : 50;
}

/**
 * A variable is needed in order to use the same object reference
 * and allow PureComponent to skip re-renders.
 */
const defaultUserPreferences = {};

export class AuthoringSection<T> extends React.PureComponent<IPropsAuthoringSection<T>> {
    constructor(props: IPropsAuthoringSection<T>) {
        super(props);

        this.onEditorPreferencesChange = this.onEditorPreferencesChange.bind(this);
    }

    onEditorPreferencesChange(fieldId: string, preferences: unknown) {
        this.props.setUserPreferencesForFields({
            ...(this.props.userPreferencesForFields ?? {}),
            [fieldId]: preferences,
        });
    }

    render() {
        const {toggledFields} = this.props;
        const themeApplies: boolean
            = this.props.fields.find((field) => this.props.uiTheme?.fieldTheme[field.id] != null) != null;
        const useHeaderLayout = this.props.useHeaderLayout === true;
        const grouped = groupItemsToRows(this.props.fields.toArray(), (field) => getFieldWidth(field, useHeaderLayout));
        const {editorTheme} = this.props;

        return (
            <div
                // `sd-editor--theme-*` sets the editor3 border and toolbar colours, as in angular
                className={classNames(
                    'authoring-section',
                    useHeaderLayout ? 'authoring-section--header' : 'authoring-section--content',
                    editorTheme != null && `sd-editor--theme-${editorTheme.theme}`,
                )}
                data-test-id={editorTheme == null ? undefined : 'authoring-theme-container'}
                data-editor-theme={editorTheme?.theme}
                data-editor-font={editorTheme?.font}
                data-editor-headline={editorTheme?.headline}
                data-editor-abstract={editorTheme?.abstract}
                data-editor-body={editorTheme?.body}
            >
                {
                    grouped.map((row, index) => (
                        <div key={index} className="authoring-row">
                            {
                                row.map((field) => (
                                    <AuthoringSectionField
                                        key={field.id}
                                        width={getFieldWidth(field, useHeaderLayout)}
                                        fieldRef={this.props.fieldRefs[field.id]}
                                        uiTheme={themeApplies ? this.props.uiTheme : undefined}
                                        field={field}
                                        fieldsData={this.props.fieldsData}
                                        onChange={this.props.onChange}
                                        reinitialize={this.props.reinitialize}
                                        readOnly={this.props.readOnly}
                                        language={this.props.language}
                                        canBeToggled={toggledFields[field.id] != null}
                                        toggledOn={toggledFields[field.id]}
                                        toggleField={this.props.toggleField}
                                        editorPreferences={
                                            this.props.userPreferencesForFields[field.id]
                                                ?? defaultUserPreferences
                                        }
                                        onEditorPreferencesChange={this.onEditorPreferencesChange}
                                        useHeaderLayout={this.props.useHeaderLayout}
                                        getVocabularyItems={this.props.getVocabularyItems}
                                        validationError={this.props.validationErrors[field.id]}
                                        item={this.props.item}
                                        computeLatestEntity={this.props.computeLatestEntity}
                                        fieldTemplate={this.props.fieldTemplate}
                                    />
                                ))
                            }
                        </div>
                    ))
                }
            </div>
        );
    }
}
