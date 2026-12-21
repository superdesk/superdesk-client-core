import {GenericFormFieldType} from 'core/ui/components/generic-form/interfaces/form';
import type {
    ISelectAsyncOption,
    ISelectAsyncParameters,
} from 'core/ui/components/generic-form/input-types/select-async';
import {gettext} from 'core/utils';
import type {IFormField, IFormGroup} from 'superdesk-api';
import type {IButtonFieldParameters} from 'core/ui/components/generic-form/input-types/button';
import {getModelsListingErrorMessage, getProviderModels, getUnsavedProviderModels} from './api';
import type {IAIProvider, IAIProviderType} from './interfaces';

/** Labels are lazy so `gettext` runs after translations load, and the extractor still sees a literal. */
export const AI_PROVIDER_TYPES: Array<{id: IAIProviderType; getLabel: () => string}> = [
    {id: 'openai_compatible', getLabel: () => gettext('OpenAI compatible')},
];

const CONNECTION_FIELDS = ['provider_type', 'base_url', 'api_key'] as const;

/** Counts the clicks on "Load models". Never saved, see `GenericFormFieldType.button`. */
export const LOAD_MODELS_FIELD = 'load_models';

function isConnectionFilled(formValues: {readonly [key: string]: any}): boolean {
    return CONNECTION_FIELDS.every((field) => Boolean(formValues[field]));
}

/**
 * Lists nothing until "Load models" is clicked. Listing on every keystroke would send the key to
 * whatever host a half typed base URL names.
 */
export function getModelOptionsOfUnsavedProvider(
    formValues: {readonly [key: string]: any},
    abortSignal?: AbortSignal,
): Promise<Array<ISelectAsyncOption> | null> {
    if (!formValues[LOAD_MODELS_FIELD] || !isConnectionFilled(formValues)) {
        return Promise.resolve(null);
    }

    return getUnsavedProviderModels(
        {
            provider_type: formValues.provider_type,
            base_url: formValues.base_url,
            api_key: formValues.api_key,
        },
        abortSignal,
    );
}

function getModelOptionsOfSavedProvider(
    formValues: {readonly [key: string]: any},
    abortSignal?: AbortSignal,
): Promise<Array<ISelectAsyncOption>> {
    return getProviderModels(formValues._id, abortSignal);
}

export function getNameField(): IFormField<IAIProvider> {
    return {
        label: gettext('Name'),
        type: GenericFormFieldType.plainText,
        field: 'name',
        required: true,
    };
}

/**
 * `api_key` is required on create and optional on edit, where it doubles as key rotation: the
 * server reads an omitted or empty `api_key` in a PATCH as "keep the stored one".
 */
export function getAiProviderFormConfig(item?: Partial<IAIProvider>): IFormGroup<IAIProvider> {
    const isExistingProvider = item?._id != null;

    const providerTypeField: IFormField<IAIProvider> = {
        label: gettext('Provider type'),
        type: GenericFormFieldType.select,
        field: 'provider_type',
        required: true,
        component_parameters: {
            options: AI_PROVIDER_TYPES.map(({id, getLabel}) => ({id, label: getLabel()})),
        },
    };

    const secretFields: Array<IFormField<IAIProvider>> = isExistingProvider
        ? [
            {
                field: 'api_key_alert',
                type: GenericFormFieldType.alert,
                component_parameters: {
                    style: 'info',
                },
                value: gettext(
                    'The stored API key is never shown here. Leave the field empty to keep it, '
                    + 'or enter a new key to replace it.',
                ),
            },
            {
                label: gettext('API key'),
                type: GenericFormFieldType.plainText,
                field: 'api_key',
                // Starts empty because the server never returns the key. Clearing it after typing
                // sends an empty string, which the server also reads as "keep the key".
                required: false,
                component_parameters: {password: true},
            },
        ]
        : [
            {
                label: gettext('API key'),
                type: GenericFormFieldType.plainText,
                field: 'api_key',
                required: true,
                component_parameters: {password: true},
            },
        ];

    /*
        A saved provider lists its models with the stored key. The create form lists them with the
        connection fields as typed, once "Load models" is clicked. When the models are not listed
        the pickers degrade instead of blocking: the default model becomes a text input, and the
        available models are shown read only.
    */
    const modelPickerParameters: Omit<ISelectAsyncParameters, 'info'> = isExistingProvider
        ? {
            getOptions: getModelOptionsOfSavedProvider,
            getOptionsErrorMessage: getModelsListingErrorMessage,
        }
        : {
            getOptions: getModelOptionsOfUnsavedProvider,
            getOptionsErrorMessage: getModelsListingErrorMessage,
            dependentFields: [LOAD_MODELS_FIELD],
            notListedMessage: gettext('Fill in the connection above and click "Load models" to pick from a list.'),
        };

    const loadModelsParameters: IButtonFieldParameters = {
        text: gettext('Load models'),
        isEnabled: isConnectionFilled,
    };

    const loadModelsFields: Array<IFormField<IAIProvider>> = isExistingProvider
        ? []
        : [{
            type: GenericFormFieldType.button,
            field: LOAD_MODELS_FIELD,
            component_parameters: loadModelsParameters,
        }];

    const availableModelsParameters: ISelectAsyncParameters = {
        ...modelPickerParameters,
        info: gettext('Models AI actions can choose from. Leave empty to have them use the default model.'),
    };

    // `available_models` restricts the actions, not this field, so the whole catalogue is on offer.
    const defaultModelParameters: ISelectAsyncParameters = {
        ...modelPickerParameters,
        info: gettext('Used by an AI action that names no model of its own.'),
    };

    const availableModelsField: IFormField<IAIProvider> = {
        label: gettext('Available models'),
        type: GenericFormFieldType.selectMultipleAsync,
        field: 'available_models',
        component_parameters: availableModelsParameters,
    };

    const defaultModelField: IFormField<IAIProvider> = {
        label: gettext('Default model'),
        type: GenericFormFieldType.selectAsync,
        field: 'default_model',
        required: true,
        component_parameters: defaultModelParameters,
    };

    return {
        direction: 'vertical',
        type: 'inline',
        form: [
            {
                label: gettext('Active'),
                type: GenericFormFieldType.checkbox,
                field: 'active',
                defaultValue: true,
            },
            getNameField(),
            providerTypeField,
            {
                label: gettext('Base URL'),
                type: GenericFormFieldType.plainText,
                field: 'base_url',
                required: true,
                component_parameters: {
                    // Pasting a full completions endpoint is the common mistake, and it surfaces
                    // as a 404 from a doubled path rather than a validation error.
                    info: gettext('The API base URL only, for example https://openrouter.ai/api/v1.'),
                },
            },
            ...secretFields,
            ...loadModelsFields,
            availableModelsField,
            defaultModelField,
        ],
    };
}
