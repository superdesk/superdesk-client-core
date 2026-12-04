import {IContact, IContactType} from 'superdesk-api';
import {validateContact} from './validation';

const TWITTER = /^@([A-Za-z0-9_]{1,15}$)/;
const TYPES: Array<IContactType> = [
    {qcode: 'staff', name: 'Staff', assignable: true},
    {qcode: 'external', name: 'External', assignable: false},
];

function fields(contact: Partial<IContact>): Array<string> {
    return validateContact(contact as IContact, TYPES, TWITTER).map((error) => error.field);
}

describe('validateContact', () => {
    it('accepts a person with both names and one contact method', () => {
        expect(fields({first_name: 'Ada', last_name: 'Lovelace', contact_email: ['ada@example.com']})).toEqual([]);
    });

    it('needs both names once either is filled in', () => {
        expect(fields({first_name: 'Ada', contact_email: ['ada@example.com']})).toEqual(['last_name']);
        expect(fields({last_name: 'Lovelace', contact_email: ['ada@example.com']})).toEqual(['first_name']);
    });

    it('treats a contact without names as an organisation', () => {
        expect(fields({contact_email: ['info@example.com']})).toEqual(['organisation']);
        expect(fields({organisation: 'Example', contact_email: ['info@example.com']})).toEqual([]);
    });

    it('needs at least one contact method, ignoring empty rows', () => {
        expect(fields({organisation: 'Example'})).toEqual(['contact_methods']);
        expect(fields({organisation: 'Example', contact_email: [''], mobile: [{number: ' '}]}))
            .toEqual(['contact_methods']);
        expect(fields({organisation: 'Example', mobile: [{number: '+44 20 7946 0000'}]})).toEqual([]);
    });

    it('flags each invalid email by its row, and skips empty rows', () => {
        expect(fields({organisation: 'Example', contact_email: ['ok@example.com', '', 'not-an-email']}))
            .toEqual(['contact_email[2]']);
    });

    it('needs an email for an assignable contact type', () => {
        expect(fields({organisation: 'Example', contact_type: 'staff', twitter: '@example'}))
            .toEqual(['contact_email']);
        expect(fields({organisation: 'Example', contact_type: 'external', twitter: '@example'})).toEqual([]);
    });

    it('checks the twitter handle only when one is given', () => {
        expect(fields({organisation: 'Example', twitter: 'example'})).toEqual(['twitter']);
        expect(fields({organisation: 'Example', twitter: '@example'})).toEqual([]);
    });

    it('lists errors in form order', () => {
        expect(fields({first_name: 'Ada', contact_type: 'staff', twitter: 'nope'}))
            .toEqual(['last_name', 'contact_email', 'twitter']);
    });
});
