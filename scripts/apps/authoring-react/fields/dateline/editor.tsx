import React from 'react';
import moment from 'moment-timezone';
import ng from 'core/services/ng';
import {DatePickerISO, TreeSelect} from 'superdesk-ui-framework/react';
import {
    ICommonFieldConfig,
    IDatelineUserPreferences,
    IDatelineValueOperational,
    IEditorComponentProps,
    ILocated,
} from 'superdesk-api';
import {dateToServerString} from 'core/get-superdesk-api-implementation';
import {getLocaleForDatePicker} from 'core/helpers/ui-framework';
import {Spacer} from 'core/ui/components/Spacer';
import {appConfig} from 'appConfig';
import {getDatelineText} from 'apps/authoring/authoring/helpers';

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
    constructor(props: IProps) {
        super(props);

        this.onPlaceChange = this.onPlaceChange.bind(this);
        this.onDateChange = this.onDateChange.bind(this);
    }

    /** Sets the value and rebuilds `text` from it, as Angular authoring does. */
    private update(value: IDatelineValueOperational) {
        this.props.onChange({
            ...value,
            text: getDatelineText(value, this.props.language),
        });
    }

    private onPlaceChange(located: ILocated | undefined) {
        if (located == null) {
            // Clearing the place clears the whole dateline, as in Angular authoring
            this.props.onChange({...this.props.value, located: null, date: null, text: ''});
            return;
        }

        this.update({
            ...this.props.value,
            located,
            // The date defaults to now, so the dateline is complete as soon as a place is picked
            date: this.props.value?.date ?? dateToServerString(new Date()),
        });
    }

    /**
     * The picker gives only a day. Keep the current time and set that day in the place's time zone,
     * so the day doesn't shift when it's converted to UTC.
     */
    private onDateChange(dateString: string) {
        if (dateString === '') {
            this.props.onChange({...this.props.value, date: null, text: ''});
            return;
        }

        const [year, month, day] = dateString.split('-').map((part) => parseInt(part, 10));
        const tz = this.props.value?.located?.tz;
        const date = (tz == null || tz === 'UTC' ? moment.utc() : moment().tz(tz))
            .year(year)
            .month(month - 1)
            .date(day);

        this.update({...this.props.value, date: dateToServerString(date.toDate())});
    }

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
                        onChange={([located]) => {
                            this.onPlaceChange(located);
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
                        // `new Date(null)` is 1970, so an empty date has to reach the picker as ''
                        value={this.props.value?.date ?? ''}
                        onChange={(dateString) => {
                            this.onDateChange(dateString);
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
