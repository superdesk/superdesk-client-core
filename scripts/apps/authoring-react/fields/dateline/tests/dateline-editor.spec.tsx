import React from 'react';
import {shallow} from 'enzyme';
import {DatePickerISO, TreeSelect} from 'superdesk-ui-framework/react';
import {IDatelineFieldConfig} from 'superdesk-api';
import {dateline} from 'apps/authoring-react/field-adapters/dateline';
import {Editor} from '../editor';

describe('dateline editor', () => {
    // `profileSettings` is the field's entry in the content profile
    function render(profileSettings: {hideDate?: boolean}) {
        const config = dateline.getFieldV2(profileSettings, {}, () => true).fieldConfig as IDatelineFieldConfig;
        const props = {
            config,
            value: null,
            language: 'en',
            readOnly: false,
            onChange: () => undefined,
            container: ({children}) => <div>{children}</div>,
        } as unknown as React.ComponentProps<typeof Editor>;

        return shallow(<Editor {...props} />);
    }

    it('shows the place and the date', () => {
        const wrapper = render({});

        expect(wrapper.find(TreeSelect).length).toBe(1);
        expect(wrapper.find(DatePickerISO).length).toBe(1);
    });

    it('shows only the place when the content profile hides the date', () => {
        const wrapper = render({hideDate: true});

        expect(wrapper.find(TreeSelect).length).toBe(1);
        expect(wrapper.find(DatePickerISO).length).toBe(0);
    });
});
