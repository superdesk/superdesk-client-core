import React from 'react';
import PropTypes from 'prop-types';
import classNames from 'classnames';
import {InputWrapper} from 'superdesk-ui-framework/react';

// See Input.tsx: one id per instance.
let instanceCount = 0;

export const Select: React.StatelessComponent<any> = ({
    field,
    value,
    onChange,
    options,
    readOnly,
    clearable,
    className,
    label,
    hint,
    invalid,
    message,
    required,
}) => {
    const htmlId = React.useMemo(() => `contacts-select-${instanceCount++}`, []);

    return (
        <InputWrapper
            label={label}
            htmlId={htmlId}
            required={required}
            readonly={readOnly}
            invalid={invalid}
            error={message}
            info={hint}
        >
            <span className="sd-input__select-caret-wrapper">
                <select
                    className={classNames('sd-input__select', className)}
                    id={htmlId}
                    aria-describedby={htmlId + 'label'}
                    value={value}
                    onChange={(e) => onChange(field, e.target.value)}
                    name={field}
                    // a native select has no read-only state; the wrapper styles it as read-only
                    disabled={readOnly}
                >
                    {clearable && (
                        <option value="" />
                    )}
                    {options.map((opt, index) => (
                        <option
                            key={opt.key || index}
                            value={opt.key}
                        >
                            {opt.label}
                        </option>
                    ))}
                </select>
            </span>
        </InputWrapper>
    );
};

Select.propTypes = {
    field: PropTypes.string,
    value: PropTypes.oneOfType([
        PropTypes.string,
        PropTypes.number,
    ]),
    onChange: PropTypes.func.isRequired,
    options: PropTypes.arrayOf(PropTypes.shape({
        key: PropTypes.oneOfType([
            PropTypes.string,
            PropTypes.number,
        ]),
        label: PropTypes.string,
    })),
    readOnly: PropTypes.bool,
    clearable: PropTypes.bool,
    className: PropTypes.string,
    label: PropTypes.string,
    hint: PropTypes.node,
    invalid: PropTypes.bool,
    message: PropTypes.node,
    required: PropTypes.bool,
};

Select.defaultProps = {
    readOnly: false,
    clearable: false,
};
