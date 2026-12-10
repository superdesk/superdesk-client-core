import React from 'react';
import PropTypes from 'prop-types';
import classNames from 'classnames';
import {InputWrapper} from 'superdesk-ui-framework/react';

// The label/input pairing needs an id that is unique per instance; the contact form renders the
// same fields in the editor and in planning's modal.
let instanceCount = 0;

export const Input: React.StatelessComponent<any> = ({
    field,
    type,
    value,
    onChange,
    placeholder,
    onBlur,
    onClick,
    readOnly,
    required,
    refNode,
    className,
    autoFocus,
    label,
    labelHidden,
    hint,
    invalid,
    message,
}) => {
    const htmlId = React.useMemo(() => `contacts-input-${instanceCount++}`, []);

    const onInputChanged = (e) => {
        let data = e.target.value;

        if (type === 'file') {
            data = e.target.files;
        }

        onChange(field, data, e);
    };

    return (
        <InputWrapper
            label={label}
            labelHidden={labelHidden}
            htmlId={htmlId}
            required={required}
            readonly={readOnly}
            invalid={invalid}
            error={message}
            info={hint}
        >
            <input
                className={classNames('sd-input__input', className)}
                id={htmlId}
                aria-invalid={invalid ? true : undefined}
                aria-describedby={invalid && message ? htmlId + 'message' : undefined}
                type={type}
                name={field}
                value={value}
                placeholder={placeholder}
                onChange={onInputChanged}
                onBlur={onBlur}
                onClick={onClick}
                readOnly={readOnly}
                required={required}
                ref={refNode}
                autoFocus={autoFocus}
            />
        </InputWrapper>
    );
};

Input.propTypes = {
    field: PropTypes.string,
    type: PropTypes.string,
    value: PropTypes.oneOfType([
        PropTypes.string,
        PropTypes.number,
        PropTypes.bool,
    ]),
    onChange: PropTypes.func.isRequired,
    onBlur: PropTypes.func,
    onClick: PropTypes.func,
    placeholder: PropTypes.string,
    readOnly: PropTypes.bool,
    required: PropTypes.bool,
    refNode: PropTypes.func,
    className: PropTypes.string,
    autoFocus: PropTypes.bool,
    label: PropTypes.string,
    labelHidden: PropTypes.bool,
    hint: PropTypes.node,
    invalid: PropTypes.bool,
    message: PropTypes.node,
};

Input.defaultProps = {
    type: 'text',
    readOnly: false,
    required: false,
};
