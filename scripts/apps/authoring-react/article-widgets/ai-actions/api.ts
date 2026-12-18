import {request} from 'apps/ai-studio/api';
import type {IAIOutcome, IAIRunOptions, IAIRunResult, IAvailableAIAction} from './interfaces';

interface IAvailableResponse {
    _items: Array<IAvailableAIAction>;
}

export function getAvailableActions(itemId: string): Promise<Array<IAvailableAIAction>> {
    return request<IAvailableResponse>({
        method: 'GET',
        path: '/ai_actions/available',
        urlParams: {item_id: itemId},
    }).then((response) => response._items);
}

/** `fields` holds the input fields as the editor has them, unsaved changes included */
export function runAction(
    actionId: string,
    itemId: string,
    fields: {[fieldId: string]: string},
    options: IAIRunOptions = {},
): Promise<IAIRunResult> {
    return request<IAIRunResult>({
        method: 'POST',
        path: `/ai_actions/${actionId}/run`,
        payload: {...options, item_id: itemId, fields, source: 'authoring'},
    });
}

/** Tells the server what the editor did with the answers of one run, for the AI log */
export function reportOutcome(eventId: string, outcome: IAIOutcome, appliedIndex?: number): Promise<void> {
    const payload: {outcome: IAIOutcome; applied_index?: number} = {outcome};

    if (appliedIndex != null) {
        payload.applied_index = appliedIndex;
    }

    return request<void>({method: 'PATCH', path: `/ai_events/${eventId}`, payload});
}
