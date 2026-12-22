import {gettext} from 'core/utils';
import {showConfirmationPrompt} from 'core/ui/show-confirmation-prompt';

export function confirmDiscardingChanges(hasUnsavedChanges: boolean, message: string): Promise<boolean> {
    return hasUnsavedChanges
        ? showConfirmationPrompt({
            title: gettext('Discard changes?'),
            message,
            primaryActionText: gettext('Discard'),
        })
        : Promise.resolve(true);
}
