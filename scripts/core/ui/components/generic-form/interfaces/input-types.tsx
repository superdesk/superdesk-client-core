import {IFormField} from 'superdesk-api';

export interface IInputType<T> {
    // required for composite inputs operating on more than one field
    readonly formValues: {readonly [key: string]: any};

    readonly formField: IFormField<any>;

    // true when the form is shown but not being edited (e.g. the details panel of a list page);
    // render the field read-only, so the value stays readable, rather than disabled
    readonly disabled: boolean;
    readonly value: T;

    // used to display html fields without formatting
    readonly showAsPlainText?: boolean;

    // below issues only apply to primary field defined in IFormField['field']
    readonly issues: Array<string>;

    // renders a minimal representation of the value without any editing controls
    // used for rendering selected filters
    readonly previewOutput: boolean;

    // fieldName is only passed by components which can change multiple fields
    readonly onChange: (nextValue: T, fieldName?: string) => void;
}
