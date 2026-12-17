import React from 'react';
import {mount, shallow} from 'enzyme';
import {Map} from 'immutable';
import {IArticle, IArticleSideWidgetComponentType} from 'superdesk-api';
import {VersionsTab} from '../versions-tab';
import {HistoryTab} from '../history-tab';
import {IHistoryItem} from 'apps/authoring/versioning/history/HistoryController';
import ng from 'core/services/ng';

function getProps(article: Partial<IArticle>): IArticleSideWidgetComponentType {
    return {article: article as IArticle} as unknown as IArticleSideWidgetComponentType;
}

describe('authoring-react versions and history tabs', () => {
    it('reloads the versions when a save creates a new version', () => {
        const initialize = spyOn(VersionsTab.prototype, 'initialize');
        const wrapper = shallow(<VersionsTab {...getProps({_id: 'item-1', _current_version: 2})} />);

        expect(initialize).toHaveBeenCalledTimes(1);

        wrapper.setProps({article: {_id: 'item-1', _current_version: 2, headline: 'unsaved edit'}});
        expect(initialize).toHaveBeenCalledTimes(1);

        wrapper.setProps({article: {_id: 'item-1', _current_version: 3}});
        expect(initialize).toHaveBeenCalledTimes(2);
    });

    it('reloads the history when a save creates a new version', () => {
        const load = spyOn(HistoryTab.prototype as any, 'load');
        const wrapper = shallow(<HistoryTab {...getProps({_id: 'item-1', _current_version: 2})} />);

        expect(load).toHaveBeenCalledTimes(1);

        wrapper.setProps({article: {_id: 'item-1', _current_version: 3}});
        expect(load).toHaveBeenCalledTimes(2);
    });

    it('shows an applied AI answer and a change made by an AI agent', () => {
        // The dates are rendered through the `datetime` service, which this spec does not load
        spyOn(ng, 'get').and.callFake((name: string) => {
            if (name === 'datetime') {
                return {longFormat: (date: string) => date, shortFormat: (date: string) => date};
            }

            throw new Error(`Service not stubbed: ${name}`);
        });
        spyOn(HistoryTab.prototype as any, 'load');
        const wrapper = mount(<HistoryTab {...getProps({_id: 'item-1', _current_version: 3})} />);
        const historyItems: Array<IHistoryItem> = [
            {
                _id: 'h1',
                _created: '2026-12-16T10:00:00+0000',
                _updated: '2026-12-16T10:00:00+0000',
                _etag: 'e1',
                _links: {},
                operation: 'update',
                version: 2,
                displayName: 'John',
                fieldsUpdated: 'headline',
                update: {desk_id: null},
                aiDescription: 'AI: update_article · via MCP (claude-code)',
            },
            {
                _id: 'h2',
                _created: '2026-12-16T10:01:00+0000',
                _updated: '2026-12-16T10:01:00+0000',
                _etag: 'e2',
                _links: {},
                operation: 'ai_action',
                version: 2,
                displayName: 'John',
                aiDescription: 'AI: Headline ideas · gpt-4o-mini · via UI',
            },
        ];

        wrapper.setState({historyItems, highlights: Map()});

        expect(wrapper.find('[data-test-id="history-ai"]').text())
            .toBe('AI: update_article · via MCP (claude-code)');
        expect(wrapper.find('[data-test-id="history-ai-action"]').text()).toContain('AI answer used by');
        expect(wrapper.text()).toContain('AI: Headline ideas · gpt-4o-mini · via UI');
    });
});
