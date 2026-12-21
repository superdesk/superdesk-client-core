import React from 'react';
import {PlainText} from './input-types/plain-text';
import {assertNever} from 'core/helpers/typescript-helpers';
import {isIFormGroup, isIFormField, GenericFormFieldType} from './interfaces/form';
import {VocabularySingleValue} from './input-types/vocabulary-single-value';
import {TextEditor3} from './input-types/text-editor3';
import {noop} from 'lodash';
import {CheckboxInput} from './input-types/checkbox';
import {ContentFilterSingleValue} from './input-types/content-filter-single-value';
import {IInputType} from './interfaces/input-types';
import {DeskSingleValue} from './input-types/desk-single-value';
import {StageSingleValue} from './input-types/stage-single-value';
import {getMacroSingleValue} from './input-types/macro-single-value';
import {YesNo} from './input-types/yes-no';
import {IFormField, IFormGroup} from 'superdesk-api';
import {SelectMultipleValues} from './input-types/select-multiple-values';
import {NumberComponent} from './input-types/number';
import {Select} from './input-types/select';
import {SelectAsync, SelectMultipleAsync} from './input-types/select-async';
import {DurationComponent} from './input-types/duration';
import {AlertInput} from './input-types/alert';
import {ButtonInput} from './input-types/button';
import {ReadonlyCopyableText} from './input-types/readonly-copiable-text';

export function getFormFieldComponent(type: GenericFormFieldType): React.ComponentType<IInputType<any>> {
    switch (type) {
        case GenericFormFieldType.plainText:
            return PlainText;
        case GenericFormFieldType.textEditor3:
            return TextEditor3;
        case GenericFormFieldType.number:
            return NumberComponent;
        case GenericFormFieldType.duration:
            return DurationComponent;
        case GenericFormFieldType.vocabularySingleValue:
            return VocabularySingleValue;
        case GenericFormFieldType.checkbox:
            return CheckboxInput;
        case GenericFormFieldType.contentFilterSingleValue:
            return ContentFilterSingleValue;
        case GenericFormFieldType.deskSingleValue:
            return DeskSingleValue;
        case GenericFormFieldType.stageSingleValue:
            return StageSingleValue;
        case GenericFormFieldType.macroSingleValue:
            return getMacroSingleValue();
        case GenericFormFieldType.yesNo:
            return YesNo;
        case GenericFormFieldType.select:
            return Select;
        case GenericFormFieldType.selectAsync:
            return SelectAsync;
        case GenericFormFieldType.selectMultipleAsync:
            return SelectMultipleAsync;
        case GenericFormFieldType.selectMultiple:
            return SelectMultipleValues;
        case GenericFormFieldType.alert:
            return AlertInput;
        case GenericFormFieldType.button:
            return ButtonInput;
        case GenericFormFieldType.readonlyCopyableText:
            return ReadonlyCopyableText;
        default:
            assertNever(type);
    }
}

export function getFormFieldPreviewComponent(
    item: {readonly [key: string]: any},
    formFieldConfig: IFormField<typeof item>,
    options: { showAsPlainText?: boolean } = {},
): JSX.Element {
    const Component = getFormFieldComponent(formFieldConfig.type);

    return (
        <Component
            showAsPlainText={!!options.showAsPlainText}
            formValues={item}
            previewOutput={true}
            value={item[formFieldConfig.field]}
            formField={formFieldConfig}
            disabled={false}
            issues={[]}
            onChange={noop}
        />
    );
}

export function getFormFieldsRecursive<T extends object>(
    form: Array<IFormField<T> | IFormGroup<T>>,
): Array<IFormField<T>> {
    let result: Array<IFormField<T>> = [];

    form.forEach((item) => {
        if (isIFormGroup(item)) {
            result = result.concat(getFormFieldsRecursive(item.form));
        } else if (isIFormField(item)) {
            result.push(item);
        } else {
            assertNever(item);
        }
    });

    return result;
}
