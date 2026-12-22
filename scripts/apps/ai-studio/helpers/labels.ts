import type {ComponentProps} from 'react';
import type {SvgIconIllustration} from 'superdesk-ui-framework/react';
import {gettext} from 'core/utils';
import type {IAIActionType, IAIUserAction} from '../interfaces';

/** A readable fallback for a value the client has no label for yet, such as a new action type */
function humanize(value: string): string {
    const text = value.replace(/_/g, ' ');

    return text.charAt(0).toUpperCase() + text.slice(1);
}

type IIllustration = ComponentProps<typeof SvgIconIllustration>['illustration'];

interface IActionTypeInfo {
    label: string;

    /** For the type filter */
    pluralLabel: string;

    /** The same illustration the AI widget in the editor shows for the type */
    illustration: IIllustration;
}

function getActionTypeInfo(actionType: IAIActionType | string): IActionTypeInfo {
    switch (actionType) {
        case 'suggestion':
            return {label: gettext('Suggestion'), pluralLabel: gettext('Suggestions'), illustration: 'headlines'};
        case 'summary':
            return {label: gettext('Summary'), pluralLabel: gettext('Summaries'), illustration: 'summary'};
        case 'rewrite':
            return {label: gettext('Rewrite'), pluralLabel: gettext('Rewrites'), illustration: 'optimise'};
        case 'translation':
            return {label: gettext('Translation'), pluralLabel: gettext('Translations'), illustration: 'translate'};
        default:
            return {label: humanize(actionType), pluralLabel: humanize(actionType), illustration: 'optimise'};
    }
}

export function getActionTypeLabel(actionType: IAIActionType | string): string {
    return getActionTypeInfo(actionType).label;
}

export function getActionTypeFilterLabel(actionType: IAIActionType | string): string {
    return getActionTypeInfo(actionType).pluralLabel;
}

export function getActionTypeIllustration(actionType: IAIActionType | string): IIllustration {
    return getActionTypeInfo(actionType).illustration;
}

export function getUserActionLabel(userAction: IAIUserAction | string): string {
    switch (userAction) {
        case 'apply':
            return gettext('Apply');
        case 'copy':
            return gettext('Copy');
        case 'create_article':
            return gettext('Create article');
        case 'create_update':
            return gettext('Create update');
        case 'create_duplicate':
            return gettext('Create duplicate');
        default:
            return humanize(userAction);
    }
}

interface IInPlaceHints {
    /** Shown instead of the output field */
    output: string;
    inputFields: string;
    maxCharacters: string;
    extraInstructions: string;
}

/** For the types that write each input field back to itself */
export function getInPlaceHints(actionType: IAIActionType | string): IInPlaceHints {
    const inputFields = gettext(
        'Text fields enabled in at least one of the content profiles. Each one gets its own answer.',
    );

    if (actionType === 'translation') {
        return {
            output: gettext('Each input field is translated in place.'),
            inputFields,
            maxCharacters: gettext(
                // eslint-disable-next-line max-len
                'A translated body longer than this is flagged, never cut. Leave empty to use its maximum length in the content profile, as the other fields always do.',
            ),
            extraInstructions: gettext(
                'Added to the built-in instructions. The input fields are set in Configuration.',
            ),
        };
    }

    return {
        output: actionType === 'rewrite'
            ? gettext('Each input field is rewritten in place.')
            : gettext('Each input field is answered in place.'),
        inputFields,
        maxCharacters: gettext(
            // eslint-disable-next-line max-len
            'Limits the body only. Leave empty to use its maximum length in the content profile, as the other fields always do.',
        ),
        extraInstructions: gettext(
            // eslint-disable-next-line max-len
            'Added to the built-in instructions. The input fields and the length of the body are set in Configuration.',
        ),
    };
}
