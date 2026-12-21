import {httpRequestJsonLocal} from 'core/helpers/network';
import type {ISelectAsyncOption} from 'core/ui/components/generic-form/input-types/select-async';
import type {IAIProvider} from './interfaces';

interface IAIProviderModels {
    models: Array<string>;
}

/** Models are identified by id alone, the provider offers no display name. */
export function toModelOptions(models: IAIProviderModels['models']): Array<ISelectAsyncOption> {
    return (models ?? []).map((model) => ({id: model, label: model}));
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
    }).then(({models}) => toModelOptions(models));
}

export type IAIProviderConnection = Pick<IAIProvider, 'provider_type' | 'base_url' | 'api_key'>;

/** Lists the models with credentials that are not saved yet. Nothing is stored. */
export function getUnsavedProviderModels(
    connection: IAIProviderConnection,
    abortSignal?: AbortSignal,
): Promise<Array<ISelectAsyncOption>> {
    return httpRequestJsonLocal<IAIProviderModels>({
        method: 'POST',
        path: '/ai_providers/models',
        payload: connection,
        abortSignal,
    }).then(({models}) => toModelOptions(models));
}

/** The server's own explanation of a failed listing, such as a rejected key, when it sent one. */
export function getModelsListingErrorMessage(error: unknown): string | null {
    const message = (error as {_message?: unknown} | null)?._message;

    return typeof message === 'string' && message.length > 0 ? message : null;
}
