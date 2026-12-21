import React, {useRef} from 'react';
import {gettext} from 'core/utils';
import {AiProvidersPage} from 'apps/ai-providers/ai-providers-page';
import {confirmDiscardingChanges} from '../helpers/confirm-discarding-changes';
import {AiStudioTabs} from './ai-studio-tabs';

export function AiStudioProvidersPage() {
    const unsavedChangesRef = useRef<(() => boolean) | null>(null);

    const confirmDiscardingProviderChanges = (): Promise<boolean> => confirmDiscardingChanges(
        unsavedChangesRef.current?.() === true,
        gettext('The provider you are editing has unsaved changes.'),
    );

    return (
        <div
            data-test-id="ai-studio-providers"
            style={{display: 'flex', flexDirection: 'column', flexGrow: 1, minWidth: 0}}
        >
            <AiStudioTabs activePage="providers" canLeave={confirmDiscardingProviderChanges} />
            <div style={{display: 'flex', flexGrow: 1, minHeight: 0}}>
                <AiProvidersPage unsavedChangesRef={unsavedChangesRef} />
            </div>
        </div>
    );
}
