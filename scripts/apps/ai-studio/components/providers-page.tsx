import React from 'react';
import {AiProvidersPage} from 'apps/ai-providers/ai-providers-page';
import {AiStudioTabs} from './ai-studio-tabs';

export function AiStudioProvidersPage() {
    return (
        <div
            data-test-id="ai-studio-providers"
            style={{display: 'flex', flexDirection: 'column', flexGrow: 1, minWidth: 0}}
        >
            <AiStudioTabs activePage="providers" />
            <div style={{display: 'flex', flexGrow: 1, minHeight: 0}}>
                <AiProvidersPage />
            </div>
        </div>
    );
}
