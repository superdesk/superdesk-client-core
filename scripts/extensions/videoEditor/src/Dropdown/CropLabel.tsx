import * as React from 'react';
import {IDropdownLabel} from '../interfaces';
import {IconV2} from 'superdesk-ui-framework/react';

export class CropLabel extends React.PureComponent<IDropdownLabel> {
    render() {
        return (
            <button
                className={`
                    dropdown__toggle btn btn--ui-dark btn--hollow btn--icon-only btn--large
                    ${this.props.selectedItem?.value ? 'btn--sd-green' : ''}
                `}
                onClick={this.props.onClick}
                disabled={this.props.disabled}
            >
                <IconV2 name="crop" />
            </button>
        );
    }
}
