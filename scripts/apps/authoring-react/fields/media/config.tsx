import React from 'react';
import {CheckGroup, Checkbox, FormGroupItem, FormGroupV2, FormLayout, Input} from 'superdesk-ui-framework/react';
import {gettext} from 'core/utils';
import {IConfigComponentProps, IMediaConfig} from 'superdesk-api';
import {defaultAllowedWorkflows} from 'apps/relations/services/RelationsService';

type IProps = IConfigComponentProps<IMediaConfig>;

export class Config extends React.PureComponent<IProps> {
    render() {
        const config: IMediaConfig = this.props.config ?? {
            allowPicture: true,
            allowAudio: true,
            allowVideo: true,
            allowedWorkflows: {
                inProgress: defaultAllowedWorkflows.in_progress,
                published: defaultAllowedWorkflows.published,
            },
        };

        return (
            <FormLayout>
                <FormGroupV2>
                    <FormGroupItem>
                        <Input
                            type="number"
                            label={gettext('Maximum items allowed')}
                            value={config.maxItems}
                            onChange={(maxItems) => {
                                // An empty input arrives as 0; no value means no limit.
                                this.props.onChange({...config, maxItems: maxItems > 0 ? maxItems : undefined});
                            }}
                        />
                    </FormGroupItem>
                </FormGroupV2>

                <FormGroupV2>
                    <FormGroupItem>
                        <CheckGroup>
                            <Checkbox
                                label={{text: gettext('Allow picture')}}
                                checked={config.allowPicture}
                                onChange={(val) => {
                                    this.props.onChange({...config, allowPicture: val});
                                }}
                            />
                            <Checkbox
                                label={{text: gettext('Allow video')}}
                                checked={config.allowVideo}
                                onChange={(val) => {
                                    this.props.onChange({...config, allowVideo: val});
                                }}
                            />
                            <Checkbox
                                label={{text: gettext('Allow audio')}}
                                checked={config.allowAudio}
                                onChange={(val) => {
                                    this.props.onChange({...config, allowAudio: val});
                                }}
                            />
                        </CheckGroup>
                    </FormGroupItem>
                </FormGroupV2>

                <FormGroupV2>
                    <FormGroupItem>
                        <CheckGroup>
                            <Checkbox
                                label={{text: gettext('Show crops for pictures')}}
                                checked={config.showPictureCrops ?? false}
                                onChange={(val) => {
                                    this.props.onChange({...config, showPictureCrops: val});
                                }}
                            />
                        </CheckGroup>
                    </FormGroupItem>
                </FormGroupV2>

                <FormGroupV2>
                    <FormGroupItem>
                        <CheckGroup>
                            <Checkbox
                                label={{text: gettext('Allow adding items that are in progress')}}
                                checked={config.allowedWorkflows.inProgress}
                                onChange={(val) => {
                                    this.props.onChange({
                                        ...config,
                                        allowedWorkflows: {
                                            ...config.allowedWorkflows,
                                            inProgress: val,
                                        },
                                    });
                                }}
                            />
                            <Checkbox
                                label={{text: gettext('Allow adding items that are published')}}
                                checked={config.allowedWorkflows.published}
                                onChange={(val) => {
                                    this.props.onChange({
                                        ...config,
                                        allowedWorkflows: {
                                            ...config.allowedWorkflows,
                                            published: val,
                                        },
                                    });
                                }}
                            />
                        </CheckGroup>
                    </FormGroupItem>
                </FormGroupV2>

                <FormGroupV2>
                    <FormGroupItem>
                        <CheckGroup>
                            <Checkbox
                                label={{text: gettext('Show input for editing title')}}
                                checked={config.showTitleEditingInput ?? false}
                                onChange={(val) => {
                                    this.props.onChange({...config, showTitleEditingInput: val});
                                }}
                            />
                            <Checkbox
                                label={{text: gettext('Show input for editing description')}}
                                checked={config.showDescriptionEditingInput ?? false}
                                onChange={(val) => {
                                    this.props.onChange({...config, showDescriptionEditingInput: val});
                                }}
                            />
                        </CheckGroup>
                    </FormGroupItem>
                </FormGroupV2>
            </FormLayout>
        );
    }
}
