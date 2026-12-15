import React, {RefObject} from 'react';
import {IAuthoringFieldV2, IAuthoringSectionTheme, IFieldsData} from 'superdesk-api';
import {getField} from 'apps/fields';
import {getFieldContainer, IGetFieldContainerOptions} from './get-field-container';
import {IPropsAuthoringSection} from './authoring-section';
import classNames from 'classnames';
import memoizeOne from 'memoize-one';
import {shallowEqualObjects} from 'shallow-equal';

interface IProps<T> {
    field: IAuthoringFieldV2;
    width: number; // percent of the row
    fieldsData: IFieldsData;
    onChange: IPropsAuthoringSection<T>['onChange'];
    reinitialize(item: T): void;
    readOnly: boolean;
    language: string;
    canBeToggled: boolean;
    toggledOn: boolean;
    toggleField: IPropsAuthoringSection<T>['toggleField'];
    editorPreferences: unknown;
    onEditorPreferencesChange: (fieldId: string, preferences: unknown) => void;
    useHeaderLayout: IPropsAuthoringSection<T>['useHeaderLayout'];
    getVocabularyItems: IPropsAuthoringSection<T>['getVocabularyItems'];
    validationError?: string;
    uiTheme?: IAuthoringSectionTheme;
    fieldRef: RefObject<HTMLDivElement>;
    item: T;
    computeLatestEntity(options?: {preferIncomplete?: boolean}): any;
    fieldTemplate: IGetFieldContainerOptions['fieldTemplate'];
}

// 100 is the default and needs no class
function getWidthClass(width: number): string | null {
    if (width >= 100) {
        return null;
    } else if (width >= 50) {
        return 'authoring-field--half';
    } else if (width >= 33) {
        return 'authoring-field--third';
    } else {
        return 'authoring-field--quarter';
    }
}

export class AuthoringSectionField<T> extends React.PureComponent<IProps<T>> {
    private getFieldContainer: typeof getFieldContainer;

    constructor(props: IProps<T>) {
        super(props);

        this.getFieldContainer = memoizeOne(getFieldContainer, ([a], [b]) => shallowEqualObjects(a, b));
    }

    render() {
        const {field, fieldsData, canBeToggled, toggledOn} = this.props;
        const FieldEditorConfig = getField(field.fieldType);

        if (FieldEditorConfig == null) {
            return null;
        }

        const Container = this.getFieldContainer({
            useHeaderLayout: this.props.useHeaderLayout,
            canBeToggled: canBeToggled,
            field: field,
            toggledOn: toggledOn,
            toggleField: this.props.toggleField,
            readOnly: this.props.readOnly,
            validationError: this.props.validationError,
            fieldTemplate: this.props.fieldTemplate,
        });

        const toggledOff = canBeToggled && toggledOn === false;

        // The field id is a class as well as a test id: a few fields are styled by name, see the
        // `authoring-field--*` rules in authoring-react.scss.
        return (
            <div
                ref={this.props.fieldRef}
                className={classNames(
                    'authoring-field',
                    'authoring-field--' + field.id,
                    getWidthClass(this.props.width),
                )}
                data-test-id="authoring-field"
                data-test-value={field.id}
                data-editor-type={toggledOff ? undefined : field.fieldType}
            >
                {toggledOff ? (
                    <Container key={field.id} />
                ) : (
                    <FieldEditorConfig.editorComponent
                        uiTheme={this.props.uiTheme == null ? undefined : {
                            backgroundColor: this.props.uiTheme.backgroundColor,
                            backgroundColorSecondary: this.props.uiTheme.backgroundColorSecondary,
                            textColor: this.props.uiTheme.textColor,
                            fontSize: this.props.uiTheme.fieldTheme[field.id]?.fontSize,
                            fontFamily: this.props.uiTheme.fontFamily,
                        }}
                        key={field.id}
                        editorId={field.id}
                        container={Container}
                        language={this.props.language}
                        value={fieldsData.get(field.id)}
                        fieldsData={fieldsData}
                        onChange={(val) => {
                            this.props.onChange(field.id, val);
                        }}
                        reinitialize={this.props.reinitialize}
                        readOnly={this.props.readOnly}
                        config={field.fieldConfig}
                        fieldId={field.id}
                        editorPreferences={this.props.editorPreferences}
                        onEditorPreferencesChange={(fieldPreferences) => {
                            this.props.onEditorPreferencesChange(field.id, fieldPreferences);
                        }}
                        getVocabularyItems={this.props.getVocabularyItems}
                        item={this.props.item}
                        computeLatestEntity={this.props.computeLatestEntity}
                    />
                )}
            </div>
        );
    }
}
