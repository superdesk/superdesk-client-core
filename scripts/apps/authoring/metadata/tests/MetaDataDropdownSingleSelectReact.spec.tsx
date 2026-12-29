import React from 'react';
import {mount} from 'enzyme';
import {noop} from 'lodash';
import {IVocabularyItem} from 'superdesk-api';
import {MetaDataDropdownSingleSelectReact} from '../views/MetaDataDropdownSingleSelectReact';

describe('MetaDataDropdownSingleSelectReact', () => {
    it('renders before the options are loaded, and selects the value once they are', () => {
        const wrapper = mount(
            <MetaDataDropdownSingleSelectReact
                selectedItemLabel="en"
                options={undefined}
                onChange={noop}
                tabIndex={0}
                disabled={false}
                language="en"
            />,
        );

        expect(wrapper.find('option').length).toBe(1);

        wrapper.setProps({
            selectedItemLabel: 'English',
            options: [{name: 'English', qcode: 'en'}, {name: 'German', qcode: 'de'}] as Array<IVocabularyItem>,
        });

        expect(wrapper.find('option').length).toBe(3);
        expect(wrapper.find('select').prop('value')).toBe('en');

        wrapper.unmount();
    });
});
