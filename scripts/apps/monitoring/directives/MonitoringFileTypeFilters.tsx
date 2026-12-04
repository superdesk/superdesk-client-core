import * as React from 'react';
import {IContentProfile} from 'superdesk-api';
import {Checkbox, CheckboxButton, OverflowStack} from 'superdesk-ui-framework/react';
import {IAggregateCtrl} from '../controllers/types';

interface IFileType {
    type: string;
    label: string;
}

interface IProps {
    fileTypes: Array<IFileType>;
    activeProfiles: Array<IContentProfile>;

    /**
     * Never read. Which toggles are on comes from the two predicates below, and angular cannot
     * watch what a function returns — the react bridge re-renders when a bound value changes,
     * so binding the filters themselves is what makes a toggle light up when it is picked.
     */
    activeFilters: IAggregateCtrl['activeFilters'];

    hasFileType(fileType: string): boolean;
    setFileFilter(fileType: string): void;
    isContentProfileFilterActive(profileId: IContentProfile['_id']): boolean;
    toggleContentProfileFilter(profile: IContentProfile): void;
}

interface IFilterOption {
    id: string;
    testId: string;
    label: string;

    /**
     * `all` is a reset rather than a type of its own, so it has no icon and shows its label in
     * the bar where the others show an icon.
     */
    icon: string | null;
    selected: boolean;
    onSelect(): void;
}

/**
 * File type and content profile filters for the monitoring toolbar. Both are one row of toggles
 * that runs out of room on a narrow desk, so the ones that do not fit move into a popover where
 * they stay selectable.
 */
export class MonitoringFileTypeFilters extends React.Component<IProps> {
    render() {
        const options: Array<IFilterOption> = [
            ...this.props.fileTypes.map((fileType) => ({
                id: fileType.type,
                testId: `file-type-filter--${fileType.type}`,
                label: fileType.label,
                icon: fileType.type === 'all' ? null : fileType.type,
                selected: this.props.hasFileType(fileType.type),
                onSelect: () => {
                    this.props.setFileFilter(fileType.type);
                },
            })),

            // A profile is identified by its icon alone, so one without an icon has nothing to show.
            ...this.props.activeProfiles
                .filter((profile) => profile.icon != null)
                .map((profile) => ({
                    id: profile._id,
                    testId: `content-profile-filter--${profile._id}`,
                    label: profile.label,
                    icon: profile.icon,
                    selected: this.props.isContentProfileFilterActive(profile._id),
                    onSelect: () => {
                        this.props.toggleContentProfileFilter(profile);
                    },
                })),
        ];

        return (
            <OverflowStack
                type="data"
                items={options}
                overflow={{type: 'auto'}}
                showOnlyHiddenInPopover={true}
                gap="loose"
                data-test-id="monitoring-filter-buttons"
                renderVisibleItem={(option: IFilterOption) => (
                    <CheckboxButton
                        checked={option.selected}
                        toolTipFlow="down"
                        data-test-id={option.testId}
                        label={option.icon == null
                            ? {text: option.label}
                            : {text: option.label, icon: option.icon, hidden: true}
                        }
                        onChange={option.onSelect}
                    />
                )}
                /**
                 * Every option keeps toggling filters from inside the popover, so it stays
                 * open — `closePopup` goes unused on purpose.
                 */
                renderHiddenItem={(option: IFilterOption) => (
                    <Checkbox
                        checked={option.selected}
                        label={{text: option.label}}
                        onChange={option.onSelect}
                    />
                )}
            />
        );
    }
}
