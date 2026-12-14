interface DatePickerLocales {
    days: string[];
    months: string[];
    set?: string;
    previous?: string;
    next?: string;
    dialog?: string;
    chooseMonth?: string;
    chooseYear?: string;
    hours?: string;
    minutes?: string;
    dayLabel?: (date: Date) => string;
}
interface DatePickerDayMarker {
    className?: string;
    label?: string;
    disabled?: boolean;
}
interface DatePickerLegendItem {
    className: string;
    label: string;
}
interface DatePickerOptions {
    mode?: 'single' | 'range';
    startDay?: number;
    timePicker?: boolean;
    min?: Date;
    max?: Date;
    initialDate?: Date;
    locales?: DatePickerLocales;
    format?: (date: Date) => string;
    onSelect?: (date: Date | DateRange) => void;
    dayMarker?: (date: Date) => DatePickerDayMarker | null | undefined;
    legend?: DatePickerLegendItem[];
}
interface DateRange {
    start: Date | null;
    end: Date | null;
}
declare class DatePicker {
    private static readonly CLOCK_OUTER_RADIUS_PERCENT;
    private static readonly CLOCK_INNER_RADIUS_PERCENT;
    private input;
    private options;
    private currentDate;
    private selectedDate;
    private rangeStart;
    private rangeEnd;
    private viewYear;
    private viewMonth;
    private viewMode;
    private yearRangeStart;
    private selectedHours;
    private selectedMinutes;
    private calendar;
    private backdrop;
    private liveRegion;
    private clockMode;
    private focusedDate;
    private opener;
    private lockedOverflow;
    private listeners;
    private showListeners;
    private clockListeners;
    constructor(elementOrSelector: string | HTMLInputElement, options?: DatePickerOptions);
    refresh(): void;
    setDayMarker(dayMarker: DatePickerOptions['dayMarker']): void;
    private init;
    private createCalendarElement;
    private attachEvents;
    private isOpen;
    private show;
    private hide;
    private mountInHost;
    private handleEscapeCapture;
    private handleInputKeydown;
    private handleCalendarKeydown;
    private getInitialDate;
    private clampToRange;
    private setViewMonth;
    private alignViewForOpen;
    private render;
    private viewTitle;
    private monthName;
    private focusDefault;
    private createLegend;
    private classTokens;
    private renderTimePicker;
    private getNavDisabled;
    private createHeader;
    private createHeaderButton;
    private navigate;
    private isRangeFullyDisabled;
    private isOutsideLimits;
    private isDateDisabled;
    private getMarker;
    private rangeCrossesDisabled;
    private isMonthFullyDisabled;
    private isYearFullyDisabled;
    private isYearRangeFullyDisabled;
    private createMonthGrid;
    private createYearGrid;
    private createGrid;
    private createRow;
    private applyMarker;
    private dayLabel;
    private dateKey;
    private isInView;
    private getRovingDate;
    private focusDay;
    private handleGridKeydown;
    private createTimePicker;
    private createClockHeader;
    private createClockSegment;
    private handleSegmentKeydown;
    private createClockFace;
    private createClockNumber;
    private clockPosition;
    private positionHand;
    private bindClockDrag;
    private selectClockValue;
    private applyTimeToSelection;
    private changeMonth;
    private handleDateClick;
    private updateInput;
    destroy(): void;
}
export { DatePicker };
export type { DatePickerOptions, DatePickerLocales, DatePickerDayMarker, DatePickerLegendItem, DateRange };
