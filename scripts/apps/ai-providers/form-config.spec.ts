import {GenericFormFieldType} from 'core/ui/components/generic-form/interfaces/form';
import {getFormFieldsRecursive} from 'core/ui/components/generic-form/form-field';
import ng from 'core/services/ng';
import type {IFormField, IFormFieldAlert} from 'superdesk-api';
import {toModelOptions, UNSAVED_MODELS_DELAY_MS} from './api';
import {AI_PROVIDER_TYPES, getAiProviderFormConfig, getModelOptionsOfUnsavedProvider} from './form-config';
import type {IAIProvider} from './interfaces';

function getFields(item?: Partial<IAIProvider>): Array<IFormField<IAIProvider>> {
    return getFormFieldsRecursive(getAiProviderFormConfig(item).form);
}

function getFieldNames(item?: Partial<IAIProvider>): Array<string> {
    return getFields(item).map(({field}) => field);
}

describe('ai providers form config', () => {
    it('requires the api key when creating a provider', () => {
        expect(getFieldNames().includes('api_key')).toBe(true);
        expect(getFields().find(({field}) => field === 'api_key').required).toBe(true);
    });

    it('offers an optional api key when editing a saved provider so the key can be rotated', () => {
        const apiKeyField = getFields({_id: 'provider-1', name: 'existing'})
            .find(({field}) => field === 'api_key');

        expect(apiKeyField).toBeDefined();
        expect(apiKeyField.required).toBe(false);
    });

    it('masks the api key input on both the create and the edit form', () => {
        expect(getFields().find(({field}) => field === 'api_key').component_parameters.password).toBe(true);
        expect(
            getFields({_id: 'provider-1'})
                .find(({field}) => field === 'api_key')
                .component_parameters.password,
        ).toBe(true);
    });

    it('explains the stored key with an alert when editing a saved provider', () => {
        const alertFields = getFields({_id: 'provider-1'})
            .filter(({type}) => type === GenericFormFieldType.alert);

        expect(alertFields.length).toBe(1);
        expect((alertFields[0] as IFormFieldAlert<IAIProvider>).value.length).toBeGreaterThan(0);
        expect(getFields().filter(({type}) => type === GenericFormFieldType.alert).length).toBe(0);
    });

    it('spells out the expected base url format on the create and the edit form', () => {
        [getFields(), getFields({_id: 'provider-1'})].forEach((fields) => {
            const info = fields.find(({field}) => field === 'base_url').component_parameters?.info;

            expect(info).toContain('https://openrouter.ai/api/v1');
        });
    });

    it('feeds the provider type select from the provider type list', () => {
        const providerTypeField = getFields().find(({field}) => field === 'provider_type');

        expect(providerTypeField.type).toBe(GenericFormFieldType.select);
        expect(providerTypeField.component_parameters.options).toEqual(
            AI_PROVIDER_TYPES.map(({id, getLabel}) => ({id, label: getLabel()})),
        );
        expect(providerTypeField.component_parameters.options).toEqual([
            {id: 'openai_compatible', label: 'OpenAI compatible'},
        ]);
    });

    it('requires a default model, so an AI action without a model of its own can always run', () => {
        expect(getFields().find(({field}) => field === 'default_model').required).toBe(true);
        expect(getFields({_id: 'provider-1'}).find(({field}) => field === 'default_model').required).toBe(true);
    });

    it('picks the default model and the available models from the typed connection when creating', () => {
        const fields = getFields();
        const defaultModelField = fields.find(({field}) => field === 'default_model');
        const availableModelsField = fields.find(({field}) => field === 'available_models');

        expect(defaultModelField.type).toBe(GenericFormFieldType.selectAsync);
        expect(availableModelsField.type).toBe(GenericFormFieldType.selectMultipleAsync);

        [defaultModelField, availableModelsField].forEach(({component_parameters}) => {
            expect(component_parameters.getOptions).toBe(getModelOptionsOfUnsavedProvider);
            expect(component_parameters.dependentFields).toEqual(['provider_type', 'base_url', 'api_key']);
        });
    });

    it('lists the models of a saved provider with the stored key alone, whatever is typed', () => {
        getFields({_id: 'provider-1'})
            .filter(({field}) => field === 'default_model' || field === 'available_models')
            .forEach(({component_parameters}) => {
                expect(component_parameters.dependentFields).toBeUndefined();
                expect(component_parameters.getOptions).not.toBe(getModelOptionsOfUnsavedProvider);
            });
    });

    it('picks the default model from the provider models when editing a saved provider', () => {
        const defaultModelField = getFields({_id: 'provider-1'})
            .find(({field}) => field === 'default_model');

        expect(defaultModelField.type).toBe(GenericFormFieldType.selectAsync);
        expect(typeof defaultModelField.component_parameters.getOptions).toBe('function');
        expect(defaultModelField.component_parameters.info.length).toBeGreaterThan(0);
    });

    it('picks the available models from the provider models when editing a saved provider', () => {
        const availableModelsField = getFields({_id: 'provider-1'})
            .find(({field}) => field === 'available_models');

        expect(availableModelsField.type).toBe(GenericFormFieldType.selectMultipleAsync);
        expect(typeof availableModelsField.component_parameters.getOptions).toBe('function');
        expect(availableModelsField.component_parameters.info.length).toBeGreaterThan(0);
    });

    it('offers every model the provider lists as the default model, shortlist or not', async () => {
        spyOn(window, 'fetch').and.returnValue(Promise.resolve({
            ok: true,
            json: () => Promise.resolve({models: ['gpt-4o', 'o1-mini', 'o3']}),
        } as unknown as Response));

        spyOn(ng, 'getService').and.returnValue(Promise.resolve({token: 'token'}));

        const item: Partial<IAIProvider> = {_id: 'provider-1', available_models: ['gpt-4o']};
        const defaultModelField = getFields(item).find(({field}) => field === 'default_model');

        expect(await defaultModelField.component_parameters.getOptions(item)).toEqual([
            {id: 'gpt-4o', label: 'gpt-4o'},
            {id: 'o1-mini', label: 'o1-mini'},
            {id: 'o3', label: 'o3'},
        ]);
    });

    it('lists the models of the provider identified by `_id`', async () => {
        const fetchSpy = spyOn(window, 'fetch').and.returnValue(Promise.resolve({
            ok: true,
            json: () => Promise.resolve({models: []}),
        } as unknown as Response));

        spyOn(ng, 'getService').and.returnValue(Promise.resolve({token: 'token'}));

        const item: Partial<IAIProvider> = {_id: 'abc123', name: 'nope'};
        const fields = getFields(item);

        await fields.find(({field}) => field === 'default_model').component_parameters.getOptions(item);

        expect(fetchSpy.calls.mostRecent().args[0])
            .toBe('http://localhost:5000/ai_providers/abc123/models');

        await fields.find(({field}) => field === 'available_models').component_parameters.getOptions(item);

        expect(fetchSpy.calls.mostRecent().args[0])
            .toBe('http://localhost:5000/ai_providers/abc123/models');
    });

    describe('listing the models of a provider that is not saved yet', () => {
        const connection = {
            provider_type: 'openai_compatible',
            base_url: 'https://example.test/v1',
            api_key: 'typed-key',
        };

        let fetchSpy: jasmine.Spy;

        beforeEach(() => {
            jasmine.clock().install();

            fetchSpy = spyOn(window, 'fetch').and.returnValue(Promise.resolve({
                ok: true,
                json: () => Promise.resolve({models: ['gpt-4o-mini', 'gpt-4o']}),
            } as unknown as Response));

            spyOn(ng, 'getService').and.returnValue(Promise.resolve({token: 'token'}));
        });

        afterEach(() => {
            jasmine.clock().uninstall();
        });

        it('sends nothing until every connection field is filled', async () => {
            for (const field of ['provider_type', 'base_url', 'api_key']) {
                expect(await getModelOptionsOfUnsavedProvider({...connection, [field]: ''})).toEqual([]);
            }

            jasmine.clock().tick(UNSAVED_MODELS_DELAY_MS);

            expect(fetchSpy).not.toHaveBeenCalled();
        });

        it('posts the typed connection once typing pauses, in one request for both pickers', async () => {
            const superseded = getModelOptionsOfUnsavedProvider({...connection, api_key: 'typed-ke'});
            const defaultModelOptions = getModelOptionsOfUnsavedProvider(connection);
            const availableModelsOptions = getModelOptionsOfUnsavedProvider(connection);

            await expectAsync(superseded).toBeRejected();

            jasmine.clock().tick(UNSAVED_MODELS_DELAY_MS - 1);
            expect(fetchSpy).not.toHaveBeenCalled();

            jasmine.clock().tick(1);

            const expectedOptions = [
                {id: 'gpt-4o-mini', label: 'gpt-4o-mini'},
                {id: 'gpt-4o', label: 'gpt-4o'},
            ];

            expect(await defaultModelOptions).toEqual(expectedOptions);
            expect(await availableModelsOptions).toEqual(expectedOptions);

            expect(fetchSpy).toHaveBeenCalledTimes(1);

            const [url, request] = fetchSpy.calls.mostRecent().args;

            expect(url).toBe('http://localhost:5000/ai_providers/models');
            expect(request.method).toBe('POST');
            expect(JSON.parse(request.body)).toEqual(connection);
        });
    });

    it('turns the model ids the server returns into picker options', () => {
        expect(toModelOptions(['gpt-4o', 'gpt-4o-mini'])).toEqual([
            {id: 'gpt-4o', label: 'gpt-4o'},
            {id: 'gpt-4o-mini', label: 'gpt-4o-mini'},
        ]);
    });

    it('defaults a new provider to active', () => {
        const activeField = getFields().find(({field}) => field === 'active');

        expect(activeField.type).toBe(GenericFormFieldType.checkbox);
        expect(activeField.defaultValue).toBe(true);
    });
});
