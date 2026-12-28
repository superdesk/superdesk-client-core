import {IAttachment, IRestApiResponse} from 'superdesk-api';
import {notNullOrUndefined} from 'core/helpers/typescript-helpers';

/**
 * An article can reference attachments that no longer exist.
 * `WithLiveResources` returns `undefined` in place of those.
 */
export function getLoadedAttachments(response: IRestApiResponse<IAttachment>): Array<IAttachment> {
    return response._items.filter(notNullOrUndefined);
}
