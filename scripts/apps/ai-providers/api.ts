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
export function getProviderModels(providerId: IAIProvider['_id']): Promise<Array<ISelectAsyncOption>> {
    return httpRequestJsonLocal<IAIProviderModels>({
        method: 'GET',
        path: `/ai_providers/${providerId}/models`,
    }).then(({models}) => toModelOptions(models));
}

export type IAIProviderConnection = Pick<IAIProvider, 'provider_type' | 'base_url' | 'api_key'>;

/** How long typing has to pause before a change to the connection fields lists the models again. */
export const UNSAVED_MODELS_DELAY_MS = 500;

let scheduledListing: {
    key: string;
    promise: Promise<Array<ISelectAsyncOption>>;
    cancel: () => void;
} | null = null;

/**
 * Lists the models with credentials that are not saved yet. Every keystroke in a connection field
 * calls this, so the request waits for typing to pause, and both model pickers share it.
 * A superseded call rejects, which the picker discards as stale.
 */
export function getUnsavedProviderModels(connection: IAIProviderConnection): Promise<Array<ISelectAsyncOption>> {
    const key = JSON.stringify([connection.provider_type, connection.base_url, connection.api_key]);

    if (scheduledListing?.key === key) {
        return scheduledListing.promise;
    }

    scheduledListing?.cancel();

    let cancel: () => void;

    const promise = new Promise<Array<ISelectAsyncOption>>((resolve, reject) => {
        const timeoutId = window.setTimeout(() => {
            httpRequestJsonLocal<IAIProviderModels>({
                method: 'POST',
                path: '/ai_providers/models',
                payload: connection,
            }).then(({models}) => resolve(toModelOptions(models)), reject);
        }, UNSAVED_MODELS_DELAY_MS);

        cancel = () => {
            window.clearTimeout(timeoutId);
            reject(new Error('superseded'));
        };
    });

    const listing = {key, promise, cancel};

    scheduledListing = listing;

    const forget = () => {
        if (scheduledListing === listing) {
            scheduledListing = null;
        }
    };

    promise.then(forget, forget);

    return promise;
}
