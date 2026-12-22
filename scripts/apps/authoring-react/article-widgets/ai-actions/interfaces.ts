import type React from 'react';
import type {IAuthoringFieldV2, IEditorComponentProps} from 'superdesk-api';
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

interface IAIRunResultBase {
    event_id: string;
    model: string;
    provider: string;
}

/** A suggestion or a summary: answers for the action's output field */
export interface IAISuggestionsResult extends IAIRunResultBase {
    suggestions: Array<IAISuggestion>;
}

export interface IAIFieldAnswer {
    /** In the field's stored format (HTML for HTML fields), written back as is */
    text: string;

    /** Longer than the field's character limit */
    over_limit: boolean;
}

/** A rewrite or a translation: each input field that had text, answered under its own name */
export interface IAIFieldsResult extends IAIRunResultBase {
    fields: {[fieldId: string]: IAIFieldAnswer};
    associations?: IAIMediaTexts;
}

/** Caption and alt text of the body's images and videos, by association key */
export type IAIMediaTexts = {[key: string]: {description_text?: string; alt_text?: string}};

export interface IAILanguage {
    qcode: string;
    name: string;
}

/** A text loaded into its field's editor, to be shown read-only */
export interface IAIFieldView {
    field: IAuthoringFieldV2;

    /** In the editor's operational format */
    value: unknown;
    language: string;
    uiTheme: IEditorComponentProps<unknown, unknown, unknown>['uiTheme'];
    editor: React.ComponentType<IEditorComponentProps<unknown, unknown, unknown>>;
}

/** Response of `POST /ai_actions/<id>/run` */
export type IAIRunResult = IAISuggestionsResult | IAIFieldsResult;

export interface IAIRunOptions {
    /** `qcode` of the language to write in */
    language?: string;

    /** Run only these input fields again */
    refresh_fields?: Array<string>;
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
    | {
        status: 'done';
        result: IAISuggestionsResult;
        appliedIndex: number | null;

        /** An answer was copied, which reports the run as used */
        copied?: boolean;
    };

export type IAvailableState =
    {status: 'loading'}
    | {status: 'error'; message: string}
    | {status: 'ready'; actions: Array<IAvailableAIAction>};

export interface IAIActionsWidgetState {
    available: IAvailableState;
    activeActionId: string | null;

    /** Answers of the actions shown in the widget, kept while it is open */
    runs: {[actionId: string]: IRunState};
}
