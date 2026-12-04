import React from 'react';
import {Input} from './';

interface IProps {
    // Also the input's name, which planning's e2e selects by (`contact_email[N]`).
    field: string;
    value: string;
    label: string;
    type?: string;
    readOnly: boolean;
    error?: string;
    onChange(field: string, value: string, event: React.ChangeEvent<HTMLInputElement>): void;
    onBlur?(): void;
}

/**
 * One text row of an InputArray. The label is hidden; the array's header shows it once.
 */
export const MultiTextInput: React.FunctionComponent<IProps> = ({
    field,
    value,
    label,
    type = 'text',
    readOnly,
    error,
    onChange,
    onBlur,
}) => (
    <Input
        field={field}
        label={label}
        labelHidden
        value={value}
        onChange={onChange}
        onBlur={onBlur}
        type={type}
        readOnly={readOnly}
        invalid={error != null && error.length > 0}
        message={error}
    />
);
