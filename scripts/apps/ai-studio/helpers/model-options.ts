import {gettext} from 'core/utils';
import type {IAIProvider} from 'apps/ai-providers/interfaces';
import {toModelOptions} from 'apps/ai-providers/api';
import type {ISelectOption} from '../interfaces';
import {withSelectedOptions} from './field-options';

/** Value of the option that stores no model, so a run uses the provider's `default_model` */
export const PROVIDER_DEFAULT_MODEL = '';

/** Active providers, plus the selected one when it is inactive or no longer exists */
export function getProviderOptions(
    providers: Array<IAIProvider>,
    selectedProviderId: string | null,
): Array<ISelectOption> {
    const active = providers
        .filter(({active}) => active)
        .map(({_id, name}) => ({id: _id, label: name}));

    return withSelectedOptions(active, selectedProviderId == null ? [] : [selectedProviderId], (id) => {
        const provider = providers.find(({_id}) => _id === id);

        return provider == null
            ? gettext('{{id}} (deleted)', {id})
            : gettext('{{name}} (inactive)', {name: provider.name});
    });
}

/** The provider default comes first, since it need not be on the shortlist; a dropped selection is kept */
export function getModelOptions(provider: IAIProvider | null, selectedModel: string | null): Array<ISelectOption> {
    const defaultModel = provider?.default_model;
    const options: Array<ISelectOption> = [
        {
            id: PROVIDER_DEFAULT_MODEL,
            label: defaultModel
                ? gettext('Provider default ({{model}})', {model: defaultModel})
                : gettext('Provider default (none set)'),
        },
        ...toModelOptions(provider?.available_models),
    ];

    if (selectedModel != null && !options.some(({id}) => id === selectedModel)) {
        // An empty list does not restrict the model, so a stored one is only flagged against a real list
        const restricted = (provider?.available_models ?? []).length > 0;

        options.push({
            id: selectedModel,
            label: restricted
                ? gettext('{{model}} (not in the provider\'s models)', {model: selectedModel})
                : selectedModel,
        });
    }

    return options;
}

/** Why the action can't run with this provider and model, or `null`. Editors are not offered it then */
export function getModelWarning(provider: IAIProvider | null, selectedModel: string | null): string | null {
    if (provider == null || selectedModel != null || provider.default_model) {
        return null;
    }

    if ((provider.available_models ?? []).length > 0) {
        return gettext('The provider has no default model, so pick a model or the action can\'t run.');
    }

    return gettext('The provider has no default model, so the action can\'t run. Set one in AI Studio > AI Providers.');
}
