import React from 'react';
import {ContentDivider, RadioButtonGroup} from 'superdesk-ui-framework/react';
import {gettext} from 'core/utils';
import {IUiThemePreference} from './ui-theme';

interface IProps {
    theme: IUiThemePreference;
    onChange(theme: IUiThemePreference): void;
}

export class ThemeSwitch extends React.PureComponent<IProps> {
    render() {
        return (
            <React.Fragment>
                <ContentDivider
                    textSize="small"
                    margin="small"
                    type="dashed"
                    className="mt-0"
                >
                    {gettext('Select theme')}
                </ContentDivider>
                <div className="d-flex justify-center mb-1">
                    <RadioButtonGroup
                        variant="segmented"
                        value={this.props.theme}
                        onChange={this.props.onChange}
                        options={[
                            {value: 'light-ui', label: gettext('Light'), iconV2: 'sun'},
                            {value: 'dark-ui', label: gettext('Dark'), iconV2: 'moon'},
                            {value: 'system', label: gettext('System'), iconV2: 'tv-minimal'},
                        ]}
                        data-test-id="theme-switch"
                    />
                </div>
            </React.Fragment>
        );
    }
}
