import moment from 'moment-timezone';
import {IDatelineValueOperational} from 'superdesk-api';
import {dateToServerString} from 'core/get-superdesk-api-implementation';

function inPlaceTimeZone(date: moment.Moment, dateline: IDatelineValueOperational | null): moment.Moment {
    return date.tz(dateline?.located?.tz ?? 'UTC');
}

/**
 * The dateline's day as the place sees it, for the date picker. The picker reads dates in the
 * browser's time zone, so it gets that day with no zone attached. Noon exists in every time zone,
 * while midnight can be skipped when the clocks change.
 */
export function getDatelineDay(dateline: IDatelineValueOperational | null): string {
    if (dateline?.date == null) {
        return '';
    }

    return inPlaceTimeZone(moment.utc(dateline.date), dateline)
        .locale('en') // moment follows the UI language, and some (Arabic, Persian) use digits `Date` can't parse
        .format('YYYY-MM-DD[T]12:00:00');
}

/**
 * Sets the picked day (`YYYY-MM-DD`) in the place's time zone, keeping the current time.
 */
export function setDatelineDay(dateline: IDatelineValueOperational | null, pickedDay: string): string {
    const [year, month, day] = pickedDay.split('-').map((part) => parseInt(part, 10));

    return dateToServerString(
        inPlaceTimeZone(moment.utc(), dateline)
            .year(year)
            .month(month - 1)
            .date(day)
            .toDate(),
    );
}
