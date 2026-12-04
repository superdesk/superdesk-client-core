import {appConfig} from 'appConfig';

/**
 * Makes room for a pinned side widget by narrowing, or hiding, the monitoring list, and gives
 * that room back on unpin. Angular authoring and authoring-react both report their pinned
 * widget here, and the monitoring/authoring splitter (`sdSplitterWidget`) applies the widths.
 */

// used only when the pinned column can not be measured
const FALLBACK_PINNED_WIDGET_WIDTH = 330;

export interface ISplitterControls {
    getMonitoringWidth(): number;
    getAuthoringWidth(): number;

    // clamped by the splitter so the article keeps `getAuthoringMinWidth()`
    setMonitoringWidth(width: number): void;
}

/**
 * Separate from the splitter: hiding the monitoring list removes the splitter's element, and the
 * list still has to be brought back on unpin.
 */
export interface IMonitoringVisibility {
    isHidden(): boolean;
    setHidden(hidden: boolean): void;
}

export function getAuthoringLayoutConfig() {
    const layout = appConfig.authoring?.layout;

    return {
        monitoringMinWidth: layout?.monitoringMinWidth ?? 532,
        authoringMinWidth: layout?.authoringMinWidth ?? 730,
        monitoringMinWidthWhenPinned: layout?.monitoringMinWidthWhenPinned ?? 200,
    };
}

interface IState {
    // null when nothing is pinned
    pinnedWidth: number | null;

    // what the monitoring list gave up for the pinned widget, returned on unpin
    monitoringTaken: number;
    hidMonitoring: boolean;

    /**
     * Hiding is decided once per pin, when there is a splitter to measure against. Otherwise
     * showing the list again while pinned would recreate the splitter and hide it right away.
     */
    hideDecided: boolean;
}

let splitter: ISplitterControls | null = null;
let monitoringVisibility: IMonitoringVisibility | null = null;

const state: IState = {
    pinnedWidth: null,
    monitoringTaken: 0,
    hidMonitoring: false,
    hideDecided: false,
};

export function isWidgetPinned(): boolean {
    return state.pinnedWidth != null;
}

// the narrowest the authoring container can be, a pinned widget included
export function getAuthoringMinWidth(): number {
    return getAuthoringLayoutConfig().authoringMinWidth + (state.pinnedWidth ?? 0);
}

// the narrowest the monitoring list can be dragged to
export function getMonitoringMinWidth(): number {
    const config = getAuthoringLayoutConfig();

    return isWidgetPinned()
        ? Math.min(config.monitoringMinWidth, config.monitoringMinWidthWhenPinned)
        : config.monitoringMinWidth;
}

export function measurePinnedWidgetWidth(element: Element | null): number {
    const width = element?.getBoundingClientRect().width ?? 0;

    return width > 0 ? Math.round(width) : FALLBACK_PINNED_WIDGET_WIDTH;
}

function makeRoom() {
    if (splitter == null || state.pinnedWidth == null) {
        return;
    }

    // already full width, so there is nothing to make room from
    if (monitoringVisibility?.isHidden() === true) {
        state.hideDecided = true;

        return;
    }

    const shortfall = getAuthoringMinWidth() - splitter.getAuthoringWidth();

    if (shortfall <= 0) {
        return;
    }

    const {monitoringMinWidthWhenPinned} = getAuthoringLayoutConfig();

    if (monitoringMinWidthWhenPinned === 0) {
        if (!state.hideDecided && monitoringVisibility != null) {
            monitoringVisibility.setHidden(true);
            state.hidMonitoring = true;
        }

        state.hideDecided = true;

        return;
    }

    const current = splitter.getMonitoringWidth();
    const next = Math.max(monitoringMinWidthWhenPinned, current - shortfall);

    if (next < current) {
        splitter.setMonitoringWidth(next);
        state.monitoringTaken += current - next;
    }
}

function giveRoomBack() {
    if (state.hidMonitoring) {
        monitoringVisibility?.setHidden(false);
    }

    if (splitter != null && state.monitoringTaken > 0) {
        splitter.setMonitoringWidth(splitter.getMonitoringWidth() + state.monitoringTaken);
    }

    state.monitoringTaken = 0;
    state.hidMonitoring = false;
}

/**
 * Call with the pinned column's rendered width when a widget gets pinned, including when
 * authoring opens with one already pinned, and with null when it is unpinned or authoring closes.
 */
export function setPinnedWidgetWidth(width: number | null) {
    const wasPinned = state.pinnedWidth != null;

    state.pinnedWidth = width;
    state.hideDecided = false;

    if (width != null) {
        makeRoom();
    } else if (wasPinned) {
        giveRoomBack();
    }
}

/**
 * The splitter is recreated on route changes, with its own widths, so whatever an earlier
 * splitter took is not owed back to this one. `hidMonitoring` is kept: the flag it set is global.
 */
export function registerSplitter(controls: ISplitterControls): () => void {
    splitter = controls;
    state.monitoringTaken = 0;

    makeRoom();

    return () => {
        if (splitter === controls) {
            splitter = null;
        }
    };
}

export function registerMonitoringVisibility(controls: IMonitoringVisibility) {
    monitoringVisibility = controls;
}

// after a double click on the splitter puts the default widths back
export function onSplitterReset() {
    state.monitoringTaken = 0;

    makeRoom();
}
