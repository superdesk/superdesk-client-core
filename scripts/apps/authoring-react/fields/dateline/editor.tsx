import React from 'react';
import ng from 'core/services/ng';
import {DatePickerISO, TreeSelect} from 'superdesk-ui-framework/react';
import {
    ICommonFieldConfig,
    IDatelineUserPreferences,
    IDatelineValueOperational,
    IEditorComponentProps,
} from 'superdesk-api';
import {dateToServerString} from 'core/get-superdesk-api-implementation';
import {getLocaleForDatePicker} from 'core/helpers/ui-framework';
import {Spacer} from 'core/ui/components/Spacer';
import {appConfig} from 'appConfig';

type IProps = IEditorComponentProps<
    IDatelineValueOperational,
    ICommonFieldConfig,
    IDatelineUserPreferences
>;

type ICancelFn = () => void;

function searchOptions(
    term: string,
    callback?: (res: any) => void,
): ICancelFn {
    const abortController = new AbortController();

    ng.get('places').searchDateline(term, 'en', abortController.signal).then((res) => {
        callback?.(res.slice(0, 10).map((item) => ({value: item})));
    });

    return () => abortController.abort();
}

export class Editor extends React.PureComponent<IProps> {
    render() {
        const Container = this.props.container;
        const readOnly = this.props.readOnly || this.props.config?.readOnly === true;

        return (
            <Container>
                <Spacer h gap="8" justifyContent="space-between" alignItems="center">
                    <TreeSelect
                        kind="asynchronous"
                        label=""
                        inlineLabel
                        labelHidden
                        allowMultiple={false}
                        readOnly={readOnly}
                        selectBranchWithChildren={false}
                        searchOptions={(term, callback) => searchOptions(term, callback)}
                        value={[this.props.value?.located]}
                        onChange={([value]) => {
                            this.props.onChange({
                                ...this.props.value,
                                located: value,
                            });
                        }}
                        optionTemplate={
                            (item) => item != null ? (
                                <span>
                                    {item?.city}<br />
                                    <b>{item?.state}, {item?.country}</b>
                                </span>
                            ) : null
                        }
                        valueTemplate={
                            (item, Wrapper) => item != null ? (
                                <Wrapper>
                                    {item?.city}
                                </Wrapper>
                            ) : null
                        }
                        getId={(option) => option?.city_code}
                        getLabel={(item) => item?.city}
                    />

                    <DatePickerISO
                        label=""
                        labelHidden
                        inlineLabel
                        required
                        value={this.props.value?.date}
                        onChange={(dateString) => {
                            this.props.onChange({
                                ...this.props.value,
                                date: dateToServerString(new Date(dateString)),
                            });
                        }}
                        dateFormat={appConfig.view.dateformat}
                        locale={{type: 'full', payload: getLocaleForDatePicker(this.props.language)}}
                        readonly={readOnly}
                        // In read-only the dashed outline already says it can't be changed
                        disabled={!readOnly && this.props.value?.located?.city == null}
                    />
                </Spacer>
            </Container>
        );
    }
}
