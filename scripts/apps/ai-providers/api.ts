import {httpRequestJsonLocal} from 'core/helpers/network';
import {gettext} from 'core/utils';
import type {ISelectAsyncOption} from 'core/ui/components/generic-form/input-types/select-async';
import type {IAIProvider} from './interfaces';

interface IAIProviderModels {
    models: Array<string>;
}

/** Models are identified by id alone, the provider offers no display name. */
export function toModelOptions(models: IAIProviderModels['models']): Array<ISelectAsyncOption> {
    return (models ?? []).map((model) => ({id: model, label: model}));
}

/** Rejects an empty list, so the default model can be typed instead of picked from nothing. */
function toListedModelOptions({models}: IAIProviderModels): Promise<Array<ISelectAsyncOption>> {
    const options = toModelOptions(models);

    return options.length > 0
        ? Promise.resolve(options)
        : Promise.reject({_message: gettext('The provider lists no models.')});
}

/** Rejects when the provider cannot be reached, which the model picker handles. */
export function getProviderModels(
    providerId: IAIProvider['_id'],
    abortSignal?: AbortSignal,
): Promise<Array<ISelectAsyncOption>> {
    return httpRequestJsonLocal<IAIProviderModels>({
        method: 'GET',
        path: `/ai_providers/${providerId}/models`,
        abortSignal,
    }).then(toListedModelOptions);
}

export type IAIProviderConnection = Pick<IAIProvider, 'provider_type' | 'base_url' | 'api_key'>;

export function getUnsavedProviderModels(
    connection: IAIProviderConnection,
    abortSignal?: AbortSignal,
): Promise<Array<ISelectAsyncOption>> {
    return httpRequestJsonLocal<IAIProviderModels>({
        method: 'POST',
        path: '/ai_providers/models',
        payload: connection,
        abortSignal,
    }).then(toListedModelOptions);
}

export function getModelsListingErrorMessage(error: unknown): string | null {
    const message = (error as {_message?: unknown} | null)?._message;

    return typeof message === 'string' && message.length > 0 ? message : null;
}
