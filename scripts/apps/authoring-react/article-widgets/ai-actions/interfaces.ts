import type {IAIActionType, IAIUserAction} from 'apps/ai-studio/interfaces';

/** An action as `GET /ai_actions/available` describes it to an editor */
export interface IAvailableAIAction {
    _id: string;
    name: string;
    action_type: IAIActionType;
    input_fields: Array<string>;
    output_field: string;
    suggestions_count?: number | null;
    user_actions: Array<IAIUserAction>;
}

export interface IAISuggestion {
    text: string;

    /** The answer is longer than the action's character limit */
    over_limit: boolean;
}

/** Response of `POST /ai_actions/<id>/run` */
export interface IAIRunResult {
    event_id: string;
    model: string;
    provider: string;
    suggestions: Array<IAISuggestion>;
}

export type IAIOutcome = 'accepted' | 'edited' | 'discarded';

/** Body of `PATCH /ai_events/<id>`: what the editor did with the answers of one run */
export interface IAIOutcomeReport {
    outcome?: IAIOutcome;
    applied_index?: number;
    user_action?: IAIUserAction;
}

export interface IAIActionGroup {
    actionType: IAIActionType;
    actions: Array<IAvailableAIAction>;
}

export type IRunState =
    {status: 'loading'}
    | {status: 'error'; message: string}
    | {status: 'done'; result: IAIRunResult; appliedIndex: number | null};

export type IAvailableState =
    {status: 'loading'}
    | {status: 'error'; message: string}
    | {status: 'ready'; actions: Array<IAvailableAIAction>};

export interface IAIActionsWidgetState {
    available: IAvailableState;
    activeActionId: string | null;

    /** Answers per action, kept while the widget is open */
    runs: {[actionId: string]: IRunState};
}
