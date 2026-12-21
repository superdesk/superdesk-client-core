import React, {useRef} from 'react';
import {CreateButton} from 'superdesk-ui-framework/react';
import type {IGenericListPageHost} from 'superdesk-api';
import {gettext} from 'core/utils';
import {AiProvidersPage} from 'apps/ai-providers/ai-providers-page';
import {confirmDiscardingChanges} from '../helpers/confirm-discarding-changes';
import {AiStudioTabs} from './ai-studio-tabs';

export function AiStudioProvidersPage() {
    const listPage = useRef<IGenericListPageHost | null>(null);

    const confirmDiscardingProviderChanges = (): Promise<boolean> => confirmDiscardingChanges(
        listPage.current?.hasUnsavedChanges() === true,
        gettext('The provider you are editing has unsaved changes.'),
    );

    const openNewProviderForm = () => {
        listPage.current?.openNewItemForm();
    };

    return (
        <div
            data-test-id="ai-studio-providers"
            style={{display: 'flex', flexDirection: 'column', flexGrow: 1, minWidth: 0}}
        >
            <AiStudioTabs
                activePage="providers"
                canLeave={confirmDiscardingProviderChanges}
                actions={(
                    <div data-test-id="ai-provider-create">
                        <CreateButton ariaValue={gettext('Add AI provider')} onClick={openNewProviderForm} />
                    </div>
                )}
            />
            <div className="ai-studio-providers-page" style={{display: 'flex', flexGrow: 1, minHeight: 0}}>
                <AiProvidersPage hostRef={listPage} />
            </div>
        </div>
    );
}
