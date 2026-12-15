import moment from 'moment-timezone';
import {IDatelineValueOperational} from 'superdesk-api';
import {getDatelineDay, setDatelineDay} from '../dateline-day';

// unit tests run with the browser in Europe/Prague
const sydney = {located: {tz: 'Australia/Sydney'}} as IDatelineValueOperational;
const losAngeles = {located: {tz: 'America/Los_Angeles'}} as IDatelineValueOperational;
const utc = {located: {tz: 'UTC'}} as IDatelineValueOperational;

// the day `DatePickerISO` shows for a value
function dayShownByPicker(dateline: IDatelineValueOperational): string {
    return moment(new Date(getDatelineDay(dateline))).format('YYYY-MM-DD');
}

describe('dateline day', () => {
    beforeEach(() => {
        jasmine.clock().install();
    });

    afterEach(() => {
        jasmine.clock().uninstall();
    });

    it('is the day in the place, not in the browser', () => {
        const date = '2026-12-14T21:00:00+0000'; // 22:00 in Prague

        expect(dayShownByPicker({...sydney, date})).toBe('2026-12-15');
        expect(dayShownByPicker({...utc, date})).toBe('2026-12-14');
        expect(dayShownByPicker({...losAngeles, date: '2026-12-14T03:00:00+0000'})).toBe('2026-12-13');
    });

    it('shows the day that was picked, whatever the time of day', () => {
        for (const now of ['2026-12-14T00:30:00Z', '2026-12-14T12:00:00Z', '2026-12-14T23:30:00Z']) {
            jasmine.clock().mockDate(new Date(now));

            for (const place of [sydney, losAngeles, utc]) {
                expect(dayShownByPicker({...place, date: setDatelineDay(place, '2026-12-20')})).toBe('2026-12-20');
            }
        }
    });

    it('can be read by the picker when the UI language has its own digits', () => {
        const currentLocale = moment.locale();

        moment.locale('ar');

        try {
            expect(moment.locale()).toBe('ar');
            expect(getDatelineDay({...utc, date: '2026-12-14T21:00:00+0000'})).toBe('2026-12-14T12:00:00');
        } finally {
            moment.locale(currentLocale);
        }
    });

    it('is empty when there is no date', () => {
        expect(getDatelineDay(null)).toBe('');
        expect(getDatelineDay({...sydney, date: null})).toBe('');
    });
});
