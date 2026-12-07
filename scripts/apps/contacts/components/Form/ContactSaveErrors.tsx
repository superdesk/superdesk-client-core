import React from 'react';
import {gettext} from 'core/utils';
import {IContactError} from '../../validation';

interface IProps {
    errors: Array<IContactError>;
    onSelect(field: string): void;
}

/**
 * Shown after a save was stopped by errors. It lists what's left to fix and updates as the
 * user fixes it; each item moves focus to its field.
 */
export const ContactSaveErrors: React.FunctionComponent<IProps> = ({errors, onSelect}) => (
    <div
        className="sd-alert sd-alert--hollow sd-alert--alert sd-alert--small mb-0 contact-save-errors"
        role="alert"
        tabIndex={-1}
    >
        <div className="sd-alert__content">
            <p className="contact-save-errors__title font-medium">
                {gettext('The contact wasn\'t saved. Fix the following:')}
            </p>
            <ul className="contact-save-errors__list">
                {errors.map(({field, summary}) => (
                    <li key={field}>
                        <button type="button" className="contact-save-errors__link" onClick={() => onSelect(field)}>
                            {summary}
                        </button>
                    </li>
                ))}
            </ul>
        </div>
    </div>
);
