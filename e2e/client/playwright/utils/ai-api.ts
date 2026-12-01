import {assertOk, withApiContext} from './api';

interface IAIActionSeed {
    name: string;
    action_type: 'suggestion' | 'summary';
    input_fields: Array<string>;
    output_field: string;
    suggestions_count?: number;
}

export function createAIProvider(baseUrl: string, model: string): Promise<string> {
    return withApiContext(async (api) => {
        const response = await api.post('ai_providers', {
            data: {
                name: 'Fake AI',
                provider_type: 'openai_compatible',
                base_url: baseUrl,
                api_key: 'fake-key',
                default_model: model,
                active: true,
            },
        });

        await assertOk(response, 'creating the AI provider');

        return (await response.json())._id;
    });
}

export function createAIAction(providerId: string, action: IAIActionSeed): Promise<void> {
    return withApiContext(async (api) => {
        const {suggestions_count, ...fields} = action;
        const response = await api.post('ai_actions', {
            data: {
                ...fields,
                active: true,
                content_profiles: [],
                provider: providerId,
                parameters: suggestions_count == null ? {} : {suggestions_count},
            },
        });

        await assertOk(response, `creating the "${action.name}" AI action`);
    });
}
