import type {IArticleSideWidget} from 'superdesk-api';
import {sdApi} from 'api';
import {registerInternalExtension} from 'core/helpers/register-internal-extension';
import {AIActionsWidget, AI_ACTIONS_WIDGET_ID, getAIActionsWidgetLabel} from './ai-actions-widget';
import {canRunActionsOn} from './helpers';

/** Server privilege to run AI actions on content */
const AI_PRIVILEGE = 'ai';

export function getAIActionsWidget(): IArticleSideWidget {
    return {
        _id: AI_ACTIONS_WIDGET_ID,
        label: getAIActionsWidgetLabel(),
        // last in the rail: widget shortcuts follow rail order, so earlier ones keep theirs
        order: 100,
        icon: 'general-ai',
        component: AIActionsWidget,
        isAllowed: (article) => sdApi.user.hasPrivilege(AI_PRIVILEGE) && canRunActionsOn(article),
    };
}

/**
 * Registered on its own, not with the authoring-react widgets, so it shows in both authorings:
 * those are registered only while authoring-react is enabled.
 */
export function registerAIActionsWidget() {
    registerInternalExtension('ai-actions-widget', {
        contributions: {
            authoringSideWidgets: [getAIActionsWidget()],
        },
    });
}
