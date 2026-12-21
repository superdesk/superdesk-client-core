import {IArticle, IDesk, IStage, OrderedMap} from 'superdesk-api';
import {appConfig} from 'appConfig';
import {sdApi} from 'api';
import {assertNever} from 'core/helpers/typescript-helpers';
import {ISendToDestination} from '../interfaces';
import {getUserPreferredDesks} from './get-user-preferred-desks';

export function getInitialDestination(
    items: Array<IArticle>,
    canSendToPersonal: boolean,
    availableDesks: OrderedMap<string, IDesk> = sdApi.desks.getAllDesks(),
    options: {preferCurrentDesk?: boolean} = {},
): ISendToDestination {
    const lastDestination: ISendToDestination | null = sdApi.preferences.get('destination:active');

    if (canSendToPersonal && lastDestination?.type === 'personal-space') {
        return lastDestination;
    }

    const currentDeskId = sdApi.desks.getCurrentDeskId();
    const userPreferredDesks = getUserPreferredDesks();

    let destinationDesk: string = (() => {
        if (options.preferCurrentDesk === true && currentDeskId != null) {
            return currentDeskId;
        } else if (lastDestination?.type === 'desk' && lastDestination.desk != null) {
            return lastDestination.desk;
        } else if (currentDeskId != null) {
            return currentDeskId;
        } else if (items.length === 1 && items[0].task?.desk != null) {
            return items[0].task.desk;
        } else {
            return availableDesks.find((desk) => desk != null && userPreferredDesks[desk._id] === true)?._id
                ?? availableDesks.first()?._id
                ?? null;
        }
    })();

    // If destinationDesk is no longer available, use the same fallback priority
    // as initial selection: preferred desk first, then first available desk.
    if (!availableDesks.has(destinationDesk)) {
        destinationDesk = availableDesks.find((desk) => desk != null && userPreferredDesks[desk._id] === true)?._id
            ?? availableDesks.first()?._id;
    }

    if (destinationDesk == null) {
        return {
            type: 'desk',
            desk: null,
            stage: null,
        };
    }

    const deskStages = sdApi.desks.getDeskStages(destinationDesk);

    const destinationStage: IStage['_id'] = (() => {
        const {sendDefaultStage} = appConfig.ui;
        let result: IStage | null = null;

        if (sendDefaultStage != null) {
            result = deskStages.find((stage) => {
                if (sendDefaultStage === 'incoming') {
                    return stage.default_incoming === true;
                } else if (sendDefaultStage === 'working') {
                    return stage.working_stage === true;
                } else {
                    return assertNever(sendDefaultStage);
                }
            });
        }

        // a destination that prefers the current desk starts on its incoming stage, not on a remembered one
        if (
            result == null
            && options.preferCurrentDesk !== true
            && lastDestination?.type === 'desk'
            && lastDestination.stage != null
        ) {
            result = deskStages.find((stage) => stage._id === lastDestination.stage);
        }

        if (result == null) {
            result = deskStages.find((stage) => stage.default_incoming === true);
        }

        if (result == null) {
            result = deskStages.first();
        }

        return result?._id ?? null;
    })();

    const destination: ISendToDestination = {
        type: 'desk',
        desk: destinationDesk,
        stage: destinationStage,
    };

    return destination;
}

export function getCurrentDeskDestination(id?: string): ISendToDestination {
    return {
        type: 'desk',
        desk: id ?? sdApi.desks.getCurrentDeskId(),
        stage: null,
    };
}
