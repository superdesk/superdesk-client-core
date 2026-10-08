import React from 'react';
import {ContentDivider, RadioButtonGroup} from 'superdesk-ui-framework/react';
import {gettext} from 'core/utils';

interface IProps {
    theme: string;
    onChange(theme: string): void;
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
                        ]}
                        data-test-id="theme-switch"
                    />
                </div>
            </React.Fragment>
        );
    }
}
