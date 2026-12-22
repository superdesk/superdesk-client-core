import {IArticle} from 'superdesk-api';
import {sdApi} from 'api';
import ng from 'core/services/ng';
import {duplicateItem} from './article-duplicate';

describe('duplicateItem', () => {
    const item = {_id: 'original', task: {desk: 'item-desk'}} as IArticle;

    async function getDeskOfDuplicate(): Promise<string> {
        const fetchSpy = spyOn(window, 'fetch').and.returnValue(Promise.resolve({
            ok: true,
            json: () => Promise.resolve({_id: 'duplicate'}),
        } as unknown as Response));

        spyOn(ng, 'getService').and.returnValue(Promise.resolve({token: 'token'}));

        expect(await duplicateItem(item)).toBe('duplicate');

        return JSON.parse(fetchSpy.calls.mostRecent().args[1].body as string).desk;
    }

    it('uses the current desk, not a last worked desk the user has left', async () => {
        spyOn(sdApi.desks, 'getActiveDeskId').and.returnValue('left-desk');
        spyOn(sdApi.desks, 'getCurrentDeskId').and.returnValue('current-desk');

        expect(await getDeskOfDuplicate()).toBe('current-desk');
    });

    it('falls back to the desk of the item', async () => {
        spyOn(sdApi.desks, 'getCurrentDeskId').and.returnValue(null);

        expect(await getDeskOfDuplicate()).toBe('item-desk');
    });
});
