import React from 'react';
import type {IGenericListPageHost} from 'superdesk-api';
import {getGenericHttpEntityListPageComponent} from 'core/ui/components/ListPage/generic-list-page';
import {AiProviderItem} from './ai-provider-item';
import {getAiProviderFormConfig, getNameField} from './form-config';
import type {IAIProvider} from './interfaces';

const defaultSortOption = {field: 'name', direction: 'ascending'} as const;

const AiProvidersListPage = getGenericHttpEntityListPageComponent<IAIProvider, never>(
    'ai_providers',
    getAiProviderFormConfig(),
    defaultSortOption,
);

/*
    Filtering and sorting are disallowed because the generic list page derives the filter form
    and the sort options from the form config built without an item, which is the create form
    and therefore carries `api_key`. Neither a filter nor a sort can work on a field the server
    never returns.
*/
interface IProps {
    /** The host renders the create button, so the list page leaves its own out */
    hostRef: {current: IGenericListPageHost | null};
}

export const AiProvidersPage = ({hostRef}: IProps) => (
    <div data-test-id="ai-providers-page" style={{display: 'contents'}}>
        <AiProvidersListPage
            hostRef={hostRef}
            disallowCreatingNewItem={true}
            hideItemsCount={true}
            contentMargin={16}
            ItemComponent={AiProviderItem}
            getFormConfig={getAiProviderFormConfig}
            fieldForSearch={getNameField()}
            getId={(item) => item._id}
            defaultSortOption={defaultSortOption}
            disallowFiltering={true}
            disallowSorting={true}
        />
    </div>
);
