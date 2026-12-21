import {gettext} from 'core/utils';
import {showConfirmationPrompt} from 'core/ui/show-confirmation-prompt';

/** Resolves `true` at once when there is nothing to lose, otherwise once the user chooses to discard */
export function confirmDiscardingChanges(hasUnsavedChanges: boolean, message: string): Promise<boolean> {
    return hasUnsavedChanges
        ? showConfirmationPrompt({
            title: gettext('Discard changes?'),
            message,
            primaryActionText: gettext('Discard'),
        })
        : Promise.resolve(true);
}
