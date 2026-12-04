import React from 'react';
import PropTypes from 'prop-types';
import {Select} from './';
import {get} from 'lodash';

export const SelectInput: React.StatelessComponent<any> = ({
    field,
    label,
    value,
    options,
    keyField,
    labelField,
    onChange,
    readOnly,
    clearable,
    hint,
    invalid,
    message,
    required,
}) => {
    const key = clearable ?
        get(value, keyField, '') :
        get(value, keyField, get(options, `[0].${keyField}`));

    const opts = options.map((opt) => ({
        key: get(opt, keyField),
        label: get(opt, labelField),
    }));

    // The caller stores the whole option, not its key.
    const onChangeHandler = (_field, _key) => {
        const _value = options.find(
            (option) => get(option, keyField) === _key,
        ) || null;

        onChange(_field, _value);
    };

    return (
        <Select
            field={field}
            label={label}
            value={key}
            onChange={onChangeHandler}
            options={opts}
            readOnly={readOnly}
            clearable={clearable}
            hint={hint}
            invalid={invalid}
            message={message}
            required={required}
        />
    );
};

SelectInput.propTypes = {
    field: PropTypes.string,
    label: PropTypes.string,
    value: PropTypes.oneOfType([
        PropTypes.string,
        PropTypes.object,
    ]),
    onChange: PropTypes.func.isRequired,

    required: PropTypes.bool,
    invalid: PropTypes.bool,
    readOnly: PropTypes.bool,
    hint: PropTypes.node,
    message: PropTypes.node,

    options: PropTypes.arrayOf(PropTypes.shape({
        key: PropTypes.string,
        label: PropTypes.string,
        value: PropTypes.oneOfType([
            PropTypes.string,
            PropTypes.object,
            PropTypes.number,
        ]),
    })).isRequired,
    keyField: PropTypes.string,
    labelField: PropTypes.string,
    clearable: PropTypes.bool,
};

SelectInput.defaultProps = {
    required: false,
    invalid: false,
    readOnly: false,
    keyField: 'qcode',
    labelField: 'label',
    clearable: false,
};
