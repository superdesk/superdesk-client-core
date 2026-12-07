import {IContact, IContactType} from 'superdesk-api';
import {gettext} from 'core/utils';
import {getContactType, getContactTypeObject, validateMinRequiredField} from './helpers';

export interface IContactError {
    // Where the error belongs: a contact field ('first_name'), one email row ('contact_email[1]'),
    // or the contact methods group ('contact_methods').
    field: string;

    // Shown under the field.
    message: string;

    // Shown in the summary above the form, so it has to name the field.
    summary: string;
}

// Same check a `type="email"` input applies.
function isValidEmail(email: string): boolean {
    const input = document.createElement('input');

    input.type = 'email';
    input.value = email;

    return !input.validity.typeMismatch;
}

/**
 * Every problem with the contact, in form order. An empty list means it can be saved.
 */
export function validateContact(
    contact: IContact,
    contactTypes: Array<IContactType>,
    twitterPattern: RegExp | string,
): Array<IContactError> {
    const errors: Array<IContactError> = [];
    const required = gettext('This field is required.');

    // A contact is a person once either name is filled in, and then needs both;
    // otherwise it is an organisation and needs that name instead.
    if (getContactType(contact) === 'person') {
        if (!(contact.first_name ?? '').trim()) {
            errors.push({field: 'first_name', message: required, summary: gettext('First name is required.')});
        }

        if (!(contact.last_name ?? '').trim()) {
            errors.push({field: 'last_name', message: required, summary: gettext('Last name is required.')});
        }
    } else if (!(contact.organisation ?? '').trim()) {
        errors.push({
            field: 'organisation',
            message: required,
            summary: gettext('Enter a first and last name, or an organisation.'),
        });
    }

    if (!validateMinRequiredField(contact)) {
        const message = gettext('Add at least one contact method.');

        errors.push({field: 'contact_methods', message, summary: message});
    }

    const contactType = getContactTypeObject(contactTypes, contact.contact_type);
    const emails = contact.contact_email ?? [];

    if (contactType?.assignable && !emails.some((email) => (email ?? '').trim())) {
        const message = gettext('Contact type "{{type}}" needs an email address.', {type: contactType.name});

        errors.push({field: 'contact_email', message, summary: message});
    }

    emails.forEach((email, index) => {
        if ((email ?? '').trim() && !isValidEmail(email)) {
            errors.push({
                field: `contact_email[${index}]`,
                message: gettext('Enter a valid email address.'),
                summary: gettext('Email {{number}} is not a valid address.', {number: index + 1}),
            });
        }
    });

    if ((contact.twitter ?? '').trim() && !new RegExp(twitterPattern).test(contact.twitter)) {
        errors.push({
            field: 'twitter',
            message: gettext('Enter a Twitter handle, like @username.'),
            summary: gettext('Twitter handle is not valid.'),
        });
    }

    return errors;
}
