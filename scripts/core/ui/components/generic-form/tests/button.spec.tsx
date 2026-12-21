import React from 'react';
import {mount} from 'enzyme';
import {getFormFieldComponent} from '../form-field';
import {GenericFormFieldType} from '../interfaces/form';
import {IButtonFieldParameters} from '../input-types/button';

function mountButton(
    componentParameters: IButtonFieldParameters,
    value: number | undefined,
    onChange: (value: number) => void,
    formValues: {[key: string]: any} = {},
) {
    const Component = getFormFieldComponent(GenericFormFieldType.button);

    return mount(
        <Component
            formField={{type: GenericFormFieldType.button, field: 'load', component_parameters: componentParameters}}
            formValues={formValues}
            disabled={false}
            value={value}
            issues={[]}
            previewOutput={false}
            onChange={onChange}
        />,
    );
}

function getButton(wrapper: ReturnType<typeof mountButton>) {
    return wrapper.find('button[data-test-id="gform-button--load"]');
}

describe('button form field', () => {
    it('counts the clicks in its value', () => {
        const onChange = jasmine.createSpy('onChange');

        getButton(mountButton({text: 'Load'}, undefined, onChange)).simulate('click');
        expect(onChange).toHaveBeenCalledWith(1);

        getButton(mountButton({text: 'Load'}, 1, onChange)).simulate('click');
        expect(onChange).toHaveBeenCalledWith(2);
    });

    it('is disabled while `isEnabled` says so for the form values', () => {
        const parameters: IButtonFieldParameters = {
            text: 'Load',
            isEnabled: (formValues) => formValues.ready === true,
        };

        const isDisabled = (ready: boolean) => (
            getButton(mountButton(parameters, undefined, jasmine.createSpy(), {ready}))
                .getDOMNode<HTMLButtonElement>().disabled
        );

        expect(isDisabled(false)).toBe(true);
        expect(isDisabled(true)).toBe(false);
    });
});
