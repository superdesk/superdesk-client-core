import {getAIDescription} from '../HistoryController';

describe('history: getAIDescription', () => {
    it('says nothing for a change made without AI', () => {
        expect(getAIDescription(null)).toBeNull();
        expect(getAIDescription(undefined)).toBeNull();
    });

    it('names the tool, the source and the app of an agent edit', () => {
        expect(getAIDescription({
            kind: 'agent_edit',
            source: 'mcp',
            agent: 'superdesk-mcp',
            tool: 'update_article',
            client: 'Claude Desktop',
            model: null,
        })).toBe('AI: update_article · via MCP (Claude Desktop)');

        expect(getAIDescription({kind: 'agent_edit', source: 'api', agent: 'newsroom-bot'}))
            .toBe('AI: newsroom-bot · via API');
    });

    it('says an AI answer used from the widget came from the UI', () => {
        expect(getAIDescription({
            kind: 'action_run',
            source: 'authoring',
            action_name: 'Headline ideas',
            model: 'gpt-4o-mini',
            outcome: 'accepted',
            user_action: 'apply',
        })).toBe('AI: Headline ideas · gpt-4o-mini · via UI');
    });

    it('says an AI answer used through the MCP server came from MCP and which app', () => {
        expect(getAIDescription({
            kind: 'action_run',
            source: 'mcp',
            action_name: 'Headline ideas',
            model: 'gpt-4o-mini',
            agent: 'superdesk-mcp',
            client: 'Claude Desktop',
        })).toBe('AI: Headline ideas · gpt-4o-mini · via MCP (Claude Desktop)');
    });

    it('says nothing for an agent edit that names no agent', () => {
        expect(getAIDescription({kind: 'agent_edit', source: 'mcp'})).toBeNull();
    });

    it('leaves out what an entry written before it was stored does not have', () => {
        expect(getAIDescription({kind: 'action_run', action_name: 'Headline ideas'})).toBe('AI: Headline ideas');
        expect(getAIDescription({kind: 'agent_edit', agent: 'superdesk-mcp'})).toBe('AI: superdesk-mcp');
    });
});
