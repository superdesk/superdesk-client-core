import React from 'react';
import {Icon} from 'superdesk-ui-framework/react';
import {gettext} from 'core/utils';
import {dataStore} from 'data-store';

interface IProps {
    contentProfileId: string;
    type: string;
    highlight?: boolean;
    'aria-hidden'?: boolean;
}

/**
 * Type icon component
 *
 * `Icon` does not forward attributes, so the label, title and test hooks sit on a `d-contents`
 * wrapper, which has no box of its own. Item type icons keep their `filetype-icon-*` class so the
 * contextual rules that colour and hide them still apply to the sprite icon.
 */
export class TypeIcon extends React.PureComponent<IProps> {
    render() {
        const {type, highlight, contentProfileId} = this.props;
        const ariaHidden = this.props['aria-hidden'] ?? false;

        if (contentProfileId != null) {
            const profile = dataStore.contentProfiles.get(contentProfileId);

            if (profile?.icon != null) {
                return (
                    <span
                        className="d-contents"
                        role="img"
                        aria-label={gettext('Content profile: {{name}}', {name: profile.label})}
                        aria-hidden={ariaHidden}
                        data-test-id="type-icon"
                        data-test-value={profile.icon}
                    >
                        <Icon name={profile.icon} ariaHidden />
                    </span>
                );
            }
        }

        if (type === 'composite' && highlight) {
            return (
                <span
                    className="d-contents"
                    role="img"
                    aria-label={gettext('Article Type {{type}}', {type})}
                    aria-hidden={ariaHidden}
                    data-test-id="type-icon"
                >
                    <Icon name="highlight-pack" className="filetype-icon-highlight-pack" ariaHidden />
                </span>
            );
        }

        return (
            <span
                className="d-contents"
                role="img"
                title={gettext('Article Type: {{type}}', {type})}
                aria-label={gettext('Article Type {{type}}', {type})}
                aria-hidden={ariaHidden}
                data-test-id="type-icon"
                data-test-value={type}
            >
                <Icon name={type} className={'filetype-icon-' + type} ariaHidden />
            </span>
        );
    }
}
