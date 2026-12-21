import React from 'react';
import {TabLabel, Tabs} from 'superdesk-ui-framework/react';
import {gettext} from 'core/utils';
import './style.scss';

export type IAiStudioPage = 'editorial-actions' | 'providers';

const PAGES: Array<IAiStudioPage> = ['editorial-actions', 'providers'];

export function getAiStudioPagePath(page: IAiStudioPage): string {
    return `/ai-studio/${page}`;
}

interface IProps {
    activePage: IAiStudioPage;

    /** Resolves `false` to stay on the current page, for a form with unsaved changes */
    canLeave?: () => Promise<boolean>;

    /** Shown at the end of the row, such as the page's create button */
    actions?: React.ReactNode;
}

/** Each page has its own route, so the active tab is the page that renders this */
export function AiStudioTabs({activePage, canLeave, actions}: IProps) {
    const openPage = (index: number) => {
        const page = PAGES[index];

        if (page === activePage) {
            return;
        }

        (canLeave?.() ?? Promise.resolve(true)).then((confirmed) => {
            if (confirmed) {
                window.location.hash = getAiStudioPagePath(page);
            }
        });
    };

    return (
        <div className="ai-studio-header" data-test-id="ai-studio-tabs">
            <Tabs
                style="segmented"
                selectedIndex={PAGES.indexOf(activePage)}
                onClick={openPage}
                data-test-id="ai-studio-page-tabs"
            >
                <TabLabel label={gettext('Editorial Actions')} indexValue={0} />
                <TabLabel label={gettext('AI Providers')} indexValue={1} />
            </Tabs>

            {actions}
        </div>
    );
}
