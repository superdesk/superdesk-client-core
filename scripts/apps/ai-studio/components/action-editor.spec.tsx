import React from 'react';
import {mount, ReactWrapper} from 'enzyme';
import {TreeSelect} from 'superdesk-ui-framework/react';
import type {IContentProfile} from 'superdesk-api';
import type {IAIProvider} from 'apps/ai-providers/interfaces';
import type {IAIAction, IAIActionOptions, IAIActionType} from '../interfaces';
import ng from 'core/services/ng';
import {ActionEditor, IActionEditorTab} from './action-editor';

const options: IAIActionOptions = {
    action_types: [
        {
            action_type: 'suggestion',
            user_actions: ['apply', 'copy'],
            uses_suggestions_count: true,
            writes_input_fields: false,
        },
        {
            action_type: 'summary',
            user_actions: ['apply', 'copy'],
            uses_suggestions_count: false,
            writes_input_fields: false,
        },
        {
            action_type: 'rewrite',
            user_actions: ['apply', 'copy', 'create_article', 'create_update'],
            uses_suggestions_count: false,
            writes_input_fields: true,
        },
        {
            action_type: 'translation',
            user_actions: ['apply', 'copy', 'create_article'],
            uses_suggestions_count: false,
            writes_input_fields: true,
        },
    ],
    built_in_text_fields: ['headline', 'abstract', 'body_html'],
};

const providers = [
    {_id: 'provider-1', name: 'OpenRouter', active: true, available_models: ['m-1', 'm-2'], default_model: 'm-1'},
    {_id: 'provider-2', name: 'Local', active: true, available_models: [], default_model: 'local-model'},
] as Array<IAIProvider>;

const profiles = [
    {_id: 'text', label: 'Text', enabled: true, editor: {headline: {order: 1}, abstract: {order: 2}, body_html: {}}},
] as unknown as Array<IContentProfile>;

const summary = {
    _id: 'action-1',
    _etag: 'etag-1',
    name: 'Abstracts',
    action_type: 'summary',
    active: true,
    input_fields: ['body_html'],
    output_field: 'abstract',
    content_profiles: [],
    provider: 'provider-1',
    model: 'm-2',
    parameters: {suggestions_count: 1, max_characters: 300},
} as IAIAction;

const rewrite = {
    ...summary,
    _id: 'action-2',
    name: 'Shorter',
    action_type: 'rewrite',
    input_fields: ['headline', 'body_html'],
    output_field: 'abstract',
    parameters: {max_characters: 2000},
} as IAIAction;

function render(
    action: IAIAction | null,
    actionType: IAIActionType,
    initialTab: IActionEditorTab = 'configuration',
    onConflict: () => Promise<void> = () => Promise.resolve(),
): ReactWrapper {
    return mount(
        <ActionEditor
            action={action}
            actionType={actionType}
            options={options}
            providers={providers}
            profiles={profiles}
            customFieldVocabularies={[]}
            initialTab={initialTab}
            onTabChange={() => undefined}
            onDirtyChange={() => undefined}
            onCancel={() => undefined}
            onSaved={() => undefined}
            onConflict={onConflict}
        />,
    );
}

const byTestId = (wrapper: ReactWrapper, id: string) => wrapper.find(`[data-test-id="${id}"]`).hostNodes();

function openAiSettings(wrapper: ReactWrapper) {
    byTestId(wrapper, 'ai-action-tabs').find('button').at(1).simulate('click');
}

describe('ai studio: action editor', () => {
    it('asks for the number of suggestions on a suggestion only', () => {
        expect(byTestId(render(null, 'suggestion'), 'ai-action-suggestions-count').exists()).toBe(true);
        expect(byTestId(render(summary, 'summary'), 'ai-action-suggestions-count').exists()).toBe(false);
    });

    it('shows what editors can do with the answers, from the type', () => {
        const userActions = render(summary, 'summary')
            .find(TreeSelect)
            .filterWhere((node) => node.prop('data-test-id') === 'ai-action-user-actions');

        expect(userActions.prop('readOnly')).toBe(true);
        expect(userActions.prop('value')).toEqual(['Apply', 'Copy']);
    });

    it('enables Save only once something changed', () => {
        const wrapper = render(summary, 'summary');

        expect(byTestId(wrapper, 'ai-action-save').prop('disabled')).toBe(true);

        byTestId(wrapper, 'ai-action-name').simulate('change', {target: {value: 'Short abstracts'}});

        expect(byTestId(wrapper, 'ai-action-save').prop('disabled')).toBe(false);
    });

    it('offers Close while nothing changed and Cancel once something did', () => {
        const wrapper = render(summary, 'summary');

        expect(byTestId(wrapper, 'ai-action-cancel').text()).toBe('Close');

        byTestId(wrapper, 'ai-action-name').simulate('change', {target: {value: 'Short abstracts'}});

        expect(byTestId(wrapper, 'ai-action-cancel').text()).toBe('Cancel');
    });

    it('shows the provider, model and extra instructions on the AI Settings tab', () => {
        const wrapper = render(summary, 'summary');

        openAiSettings(wrapper);

        expect(byTestId(wrapper, 'ai-action-provider').prop('value')).toBe('provider-1');
        expect(byTestId(wrapper, 'ai-action-model').prop('value')).toBe('m-2');
        expect(byTestId(wrapper, 'ai-action-extra-instructions').exists()).toBe(true);
        expect(byTestId(wrapper, 'ai-action-name').exists()).toBe(false);
    });

    it('falls back to the provider default model when the provider changes', () => {
        const wrapper = render(summary, 'summary');

        openAiSettings(wrapper);
        byTestId(wrapper, 'ai-action-provider').simulate('change', {target: {value: 'provider-2'}});

        expect(byTestId(wrapper, 'ai-action-model').prop('value')).toBe('');
        expect(byTestId(wrapper, 'ai-action-model').find('option').map((option) => option.text()))
            .toEqual(['Provider default (local-model)']);
    });

    it('opens on the tab it is given, so saving does not move the user to another tab', () => {
        const wrapper = render(summary, 'summary', 'ai-settings');

        expect(byTestId(wrapper, 'ai-action-provider').exists()).toBe(true);
    });

    it('moves to the tab with the errors when saving fails validation', () => {
        const wrapper = render(null, 'suggestion');

        openAiSettings(wrapper);
        byTestId(wrapper, 'ai-action-provider').simulate('change', {target: {value: 'provider-1'}});
        byTestId(wrapper, 'ai-action-save').simulate('click');

        expect(byTestId(wrapper, 'ai-action-name').exists()).toBe(true);
    });

    it('moves to the tab with a server error that arrives after the user changed tab', async () => {
        let respond: (response: Response) => void = () => undefined;

        spyOn(ng, 'getService').and.returnValue(Promise.resolve({token: 'token'}));
        spyOn(window, 'fetch').and.returnValue(new Promise<Response>((resolve) => {
            respond = resolve;
        }));

        const wrapper = render(summary, 'summary');

        byTestId(wrapper, 'ai-action-name').simulate('change', {target: {value: 'Short abstracts'}});
        byTestId(wrapper, 'ai-action-save').simulate('click');
        openAiSettings(wrapper);

        respond(new Response(JSON.stringify({_issues: {name: 'Name is taken'}}), {status: 400}));
        await new Promise((resolve) => setTimeout(resolve, 50));
        wrapper.update();

        expect(byTestId(wrapper, 'ai-action-name').exists()).toBe(true);
    });

    it('locks the fields while saving, so nothing typed meanwhile is lost when the form reloads', () => {
        spyOn(ng, 'getService').and.returnValue(Promise.resolve({token: 'token'}));
        spyOn(window, 'fetch').and.returnValue(new Promise<Response>(() => undefined));

        const wrapper = render(summary, 'summary');

        byTestId(wrapper, 'ai-action-name').simulate('change', {target: {value: 'Short abstracts'}});
        byTestId(wrapper, 'ai-action-save').simulate('click');

        expect(byTestId(wrapper, 'ai-action-name').prop('disabled')).toBe(true);
        expect(byTestId(wrapper, 'ai-action-cancel').prop('disabled')).toBe(true);
    });

    it('keeps the fields locked until a conflict reload is done', async () => {
        spyOn(ng, 'getService').and.returnValue(Promise.resolve({token: 'token'}));
        spyOn(window, 'fetch').and.returnValue(Promise.resolve(new Response('{}', {status: 412})));

        const wrapper = render(summary, 'summary', 'configuration', () => new Promise(() => undefined));

        byTestId(wrapper, 'ai-action-name').simulate('change', {target: {value: 'Short abstracts'}});
        byTestId(wrapper, 'ai-action-save').simulate('click');
        await new Promise((resolve) => setTimeout(resolve, 50));
        wrapper.update();

        expect(byTestId(wrapper, 'ai-action-name').prop('disabled')).toBe(true);
    });

    it('shows a note instead of the output field for the types that write each input field back', () => {
        (['rewrite', 'translation'] as Array<IAIActionType>).forEach((actionType) => {
            const wrapper = render(null, actionType);

            expect(byTestId(wrapper, 'ai-action-output-field').exists()).toBe(false);
            expect(byTestId(wrapper, 'ai-action-output-note').text()).toContain('in place.');
        });

        (['suggestion', 'summary'] as Array<IAIActionType>).forEach((actionType) => {
            const wrapper = render(null, actionType);

            expect(byTestId(wrapper, 'ai-action-output-field').exists()).toBe(true);
            expect(byTestId(wrapper, 'ai-action-output-note').exists()).toBe(false);
        });
    });

    it('explains what max. characters limits for a rewrite and a translation', () => {
        expect(render(null, 'rewrite').text()).toContain('Limits the body only.');
        expect(render(null, 'translation').text()).toContain('flagged, never cut.');
        expect(render(null, 'summary').text()).toContain('maximum length of the output field');
    });

    it('says each input field of a rewrite gets its own answer', () => {
        expect(render(null, 'rewrite').text()).toContain('Each one gets its own answer.');
        expect(render(null, 'summary').text()).not.toContain('Each one gets its own answer.');
    });

    it('does not point the extra instructions of a translation to an output field', () => {
        const translation = render(null, 'translation');
        const summaryEditor = render(summary, 'summary');

        openAiSettings(translation);
        openAiSettings(summaryEditor);

        expect(byTestId(translation, 'ai-action-extra-instructions').exists()).toBe(true);
        expect(translation.text()).not.toContain('output field');
        expect(summaryEditor.text()).toContain('the output field are set in Configuration');
    });

    it('saves a rewrite with its first input field as the output field', async () => {
        spyOn(ng, 'getService').and.returnValue(Promise.resolve({token: 'token'}));
        const fetch = spyOn(window, 'fetch').and.returnValue(new Promise<Response>(() => undefined));

        const wrapper = render(rewrite, 'rewrite');

        byTestId(wrapper, 'ai-action-name').simulate('change', {target: {value: 'Much shorter'}});
        byTestId(wrapper, 'ai-action-save').simulate('click');
        await new Promise((resolve) => setTimeout(resolve, 50));

        expect(JSON.parse(fetch.calls.mostRecent().args[1].body as string)).toEqual({
            name: 'Much shorter',
            output_field: 'headline',
        });
    });

    it('shows a server error on the output field of a rewrite on its input fields, where it can be fixed', async () => {
        spyOn(ng, 'getService').and.returnValue(Promise.resolve({token: 'token'}));
        spyOn(window, 'fetch').and.returnValue(Promise.resolve(
            new Response(JSON.stringify({_issues: {output_field: 'Field is not a text field'}}), {status: 400}),
        ));

        const wrapper = render(rewrite, 'rewrite');

        byTestId(wrapper, 'ai-action-name').simulate('change', {target: {value: 'Much shorter'}});
        byTestId(wrapper, 'ai-action-save').simulate('click');
        await new Promise((resolve) => setTimeout(resolve, 50));
        wrapper.update();

        expect(byTestId(wrapper, 'ai-action-input-fields').text()).toContain('Field is not a text field');
    });
});
