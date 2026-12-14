import { setState, hasState } from './utils.js';
import { computePosition } from './position.js';
import { ListenerGroup } from './listeners.js';

const DEFAULT_LABELS = {
    set: 'Set',
    previous: 'Previous',
    next: 'Next',
    dialog: 'Choose date',
    chooseMonth: 'Choose month',
    chooseYear: 'Choose year',
    hours: 'Hours',
    minutes: 'Minutes',
};

// Containers whose focus trap or inertness would lock the popup out if it stayed in <body>. Overlay wrappers come
// first: the dialog element inside them may scroll and would clip the popup.
const OVERLAY_HOST_SELECTOR = '.modal-wrapper, .bottom-sheet-wrapper';
const MODAL_HOST_SELECTOR = 'dialog, [aria-modal="true"]';

/** Localised names and labels for the DatePicker. */
interface DatePickerLocales {
    days: string[];
    months: string[];
    /** Text of the confirm button shown with `timePicker`. Default `'Set'`. */
    set?: string;
    /** Accessible name of the "previous" button. Default `'Previous'`. */
    previous?: string;
    /** Accessible name of the "next" button. Default `'Next'`. */
    next?: string;
    /** Accessible name of the calendar popup. Default `'Choose date'`. */
    dialog?: string;
    /** Added to the accessible name of the month button in the header. Default `'Choose month'`. */
    chooseMonth?: string;
    /** Added to the accessible name of the year button in the header. Default `'Choose year'`. */
    chooseYear?: string;
    /** Accessible name of the hour field of the time picker. Default `'Hours'`. */
    hours?: string;
    /** Accessible name of the minute field of the time picker. Default `'Minutes'`. */
    minutes?: string;
    /** Accessible name of a day, e.g. `24. Dezember 2026`. Must contain the day number. Default `'24 December 2026'` from `months`. */
    dayLabel?: (date: Date) => string;
}

/** Marker for a single day, returned by `dayMarker`. */
interface DatePickerDayMarker {
    /** Extra CSS class(es) for the day cell, e.g. `'datepicker-day--muted is-holiday'`. */
    className?: string;
    /** Short text: shown as the cell's tooltip and appended to its accessible name. */
    label?: string;
    /** Makes the day unselectable, like a day outside `min`/`max`. */
    disabled?: boolean;
}

/** One entry of the legend shown under the day grid. */
interface DatePickerLegendItem {
    className: string;
    label: string;
}

/** Configuration options for the DatePicker. */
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
    /** Called for every rendered day cell, on every render. Keep it cheap. */
    dayMarker?: (date: Date) => DatePickerDayMarker | null | undefined;
    legend?: DatePickerLegendItem[];
}

/** A date range with optional start and end dates. */
interface DateRange {
    start: Date | null;
    end: Date | null;
}

type ViewMode = 'days' | 'months' | 'years';

/** Calendar-based date (or date-range) picker that attaches to an input element. */
class DatePicker {
    private static readonly CLOCK_OUTER_RADIUS_PERCENT = 38;
    private static readonly CLOCK_INNER_RADIUS_PERCENT = 23;

    private input: HTMLInputElement | null;
    private options: DatePickerOptions;
    private currentDate: Date;
    private selectedDate: Date | null;
    private rangeStart: Date | null;
    private rangeEnd: Date | null;
    private viewYear!: number;
    private viewMonth!: number;
    private viewMode: ViewMode;
    private yearRangeStart!: number;
    private selectedHours: number;
    private selectedMinutes: number;
    private calendar!: HTMLDivElement;
    private backdrop!: HTMLDivElement;
    private liveRegion!: HTMLDivElement;
    private clockMode: 'hours' | 'minutes' = 'hours';
    private focusedDate: Date | null = null;
    private opener: HTMLElement | null = null;
    private lockedOverflow: string | null = null;
    private listeners = new ListenerGroup();
    private showListeners: ListenerGroup | null = null;
    private clockListeners: ListenerGroup | null = null;

    public constructor(elementOrSelector: string | HTMLInputElement, options: DatePickerOptions = {}) {
        this.input = typeof elementOrSelector === 'string' ? document.querySelector<HTMLInputElement>(elementOrSelector) : elementOrSelector;

        if (!this.input) {
            throw new Error(`DatePicker: Element not found for selector "${elementOrSelector}"`);
        }

        const timePicker = options.timePicker ?? false;

        this.options = {
            mode: 'single',
            startDay: 0,
            timePicker,
            locales: {
                days: ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'],
                months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
            },
            format: timePicker
                ? (date: Date) => {
                      const hours = String(date.getHours()).padStart(2, '0');
                      const minutes = String(date.getMinutes()).padStart(2, '0');
                      return `${date.toDateString()} ${hours}:${minutes}`;
                  }
                : (date: Date) => date.toDateString(),
            onSelect: () => {},
            ...options,
        };

        this.currentDate = new Date();
        this.selectedDate = null;
        this.rangeStart = null;
        this.rangeEnd = null;

        this.viewMode = 'days';
        this.setViewMonth(this.clampToRange(this.getInitialDate()));

        this.selectedHours = this.currentDate.getHours();
        this.selectedMinutes = this.currentDate.getMinutes();

        this.init();
    }

    /** Re-renders the calendar, e.g. after the data behind `dayMarker` has loaded. Keeps keyboard focus. */
    public refresh(): void {
        this.render();
    }

    public setDayMarker(dayMarker: DatePickerOptions['dayMarker']): void {
        this.options.dayMarker = dayMarker;
        this.render();
    }

    private init(): void {
        this.createCalendarElement();
        this.attachEvents();
        this.render();
    }

    private createCalendarElement(): void {
        this.calendar = document.createElement('div');
        this.calendar.className = 'datepicker';
        this.calendar.setAttribute('role', 'dialog');
        this.calendar.setAttribute('aria-modal', 'true');
        this.calendar.setAttribute('aria-label', this.options.locales?.dialog ?? DEFAULT_LABELS.dialog);
        document.body.appendChild(this.calendar);

        this.liveRegion = document.createElement('div');
        this.liveRegion.className = 'datepicker-live';
        this.liveRegion.setAttribute('aria-live', 'polite');
        this.liveRegion.setAttribute('aria-atomic', 'true');
        this.calendar.appendChild(this.liveRegion);

        this.backdrop = document.createElement('div');
        this.backdrop.className = 'datepicker-backdrop';
        document.body.appendChild(this.backdrop);
    }

    private attachEvents(): void {
        const toggle = (e: MouseEvent): void => {
            e.preventDefault();
            e.stopPropagation();

            if (this.isOpen()) {
                this.hide();
            } else {
                // detail is 0 for clicks that come from the keyboard rather than a pointer.
                this.show(e.detail === 0);
            }
        };

        const sig = { signal: this.listeners.signal };

        this.input?.addEventListener('click', toggle, sig);
        this.input?.addEventListener('keydown', this.handleInputKeydown, sig);
        this.calendar.addEventListener('keydown', this.handleCalendarKeydown, sig);

        this.backdrop.addEventListener(
            'click',
            (e: Event) => {
                e.preventDefault();
                e.stopPropagation();
                this.hide();
            },
            sig,
        );
    }

    private isOpen(): boolean {
        return hasState(this.calendar, 'visible');
    }

    private show(moveFocus = false): void {
        if (this.isOpen()) {
            if (moveFocus) this.focusDefault();
            return;
        }

        const active = document.activeElement;
        this.opener = active instanceof HTMLElement && active !== document.body ? active : this.input;

        if (this.options.timePicker) {
            this.clockMode = 'hours';
        }

        this.mountInHost();
        this.alignViewForOpen();
        this.focusedDate = null;
        this.render();

        const isMobile = window.innerWidth <= 640;

        this.showListeners?.destroy();
        this.showListeners = new ListenerGroup();
        const showSignal = this.showListeners.signal;
        // Capture on window runs before a surrounding dialog's own Escape handling.
        window.addEventListener('keydown', this.handleEscapeCapture, { capture: true, signal: showSignal });

        if (isMobile) {
            this.calendar.classList.add('mobile');
            setState(this.backdrop, 'visible', true);
            this.lockedOverflow ??= document.body.style.overflow;
            document.body.style.overflow = 'hidden';

            this.calendar.style.top = '';
            this.calendar.style.left = '';
        } else {
            this.calendar.classList.remove('mobile');
            setState(this.backdrop, 'visible', false);

            if (this.input) {
                this.calendar.style.top = '0px';
                this.calendar.style.left = '0px';
                this.calendar.style.display = 'block';
                this.calendar.style.visibility = 'hidden';
                const calRect = this.calendar.getBoundingClientRect();
                this.calendar.style.display = '';
                this.calendar.style.visibility = '';

                const { left, top } = computePosition(this.input.getBoundingClientRect(), calRect, { placement: 'bottom', align: 'start', offset: 5 });

                // At top/left 0 the rect is the origin of the containing block, which is not the
                // viewport when the picker sits inside a transformed modal.
                this.calendar.style.top = `${top - calRect.top}px`;
                this.calendar.style.left = `${left - calRect.left}px`;
            }

            setTimeout(() => {
                if (this.isOpen() && !showSignal.aborted) {
                    document.addEventListener(
                        'click',
                        (e: Event) => {
                            const target = e.target as Node;
                            if (!this.calendar.contains(target) && target !== this.input) {
                                this.hide();
                            }
                        },
                        { signal: showSignal },
                    );
                }
            }, 0);
        }

        setState(this.calendar, 'visible', true);

        if (moveFocus) this.focusDefault();
    }

    private hide(): void {
        const wasOpen = this.isOpen();
        const hadFocus = this.calendar.contains(document.activeElement);

        setState(this.calendar, 'visible', false);
        setState(this.backdrop, 'visible', false);

        if (this.lockedOverflow !== null) {
            document.body.style.overflow = this.lockedOverflow;
            this.lockedOverflow = null;
        }

        this.showListeners?.destroy();
        this.showListeners = null;

        if (wasOpen && hadFocus) {
            const target = this.opener?.isConnected ? this.opener : this.input;
            target?.focus({ preventScroll: true });
        }
    }

    private mountInHost(): void {
        const host = this.input?.closest<HTMLElement>(OVERLAY_HOST_SELECTOR) ?? this.input?.closest<HTMLElement>(MODAL_HOST_SELECTOR) ?? document.body;
        if (this.calendar.parentElement !== host) {
            host.appendChild(this.backdrop);
            host.appendChild(this.calendar);
        }
    }

    private handleEscapeCapture = (e: KeyboardEvent): void => {
        if (e.key !== 'Escape' || !this.isOpen()) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        this.hide();
    };

    private handleInputKeydown = (e: KeyboardEvent): void => {
        const readOnly = this.input?.readOnly ?? false;
        const opens = e.key === 'ArrowDown' || (readOnly && (e.key === 'Enter' || e.key === ' '));
        if (!opens) return;
        e.preventDefault();
        this.show(true);
    };

    private handleCalendarKeydown = (e: KeyboardEvent): void => {
        if (e.key !== 'Tab') return;

        const focusable = [...this.calendar.querySelectorAll<HTMLButtonElement>('button:not(:disabled):not([tabindex="-1"])')];
        if (focusable.length === 0) return;

        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        const active = document.activeElement;

        if (e.shiftKey && (active === first || !this.calendar.contains(active))) {
            e.preventDefault();
            last.focus();
        } else if (!e.shiftKey && (active === last || !this.calendar.contains(active))) {
            e.preventDefault();
            first.focus();
        }
    };

    private getInitialDate(): Date {
        const { initialDate } = this.options;
        return initialDate && !Number.isNaN(initialDate.getTime()) ? initialDate : this.currentDate;
    }

    private clampToRange(date: Date): Date {
        const monthIndex = (d: Date): number => d.getFullYear() * 12 + d.getMonth();
        const { min, max } = this.options;

        if (min && monthIndex(date) < monthIndex(min)) return min;
        if (max && monthIndex(date) > monthIndex(max)) return max;
        return date;
    }

    private setViewMonth(date: Date): void {
        this.viewYear = date.getFullYear();
        this.viewMonth = date.getMonth();
        this.yearRangeStart = this.viewYear - (this.viewYear % 12);
    }

    // Without a selection the last navigated month stays; min/max are re-checked because
    // they are held by reference and the caller can mutate those Date objects.
    private alignViewForOpen(): void {
        const target = this.clampToRange(this.selectedDate ?? this.rangeStart ?? new Date(this.viewYear, this.viewMonth));

        if (target.getFullYear() !== this.viewYear || target.getMonth() !== this.viewMonth) {
            this.setViewMonth(target);
        }
    }

    private render(): void {
        const active = document.activeElement;
        const focusKey = active instanceof HTMLElement && this.calendar.contains(active) ? (active.dataset.focusKey ?? null) : null;

        for (const child of [...this.calendar.children]) {
            if (child !== this.liveRegion) child.remove();
        }

        const header = this.createHeader();
        let content: HTMLDivElement;

        if (this.viewMode === 'days') {
            content = this.createGrid();
        } else if (this.viewMode === 'months') {
            content = this.createMonthGrid();
        } else {
            content = this.createYearGrid();
        }

        this.calendar.appendChild(header);
        this.calendar.appendChild(content);

        if (this.viewMode === 'days' && this.options.legend?.length) {
            this.calendar.appendChild(this.createLegend(this.options.legend));
        }

        if (this.options.timePicker && this.viewMode === 'days') {
            this.calendar.appendChild(this.createTimePicker());

            const setBtn = document.createElement('button');
            setBtn.type = 'button';
            setBtn.className = 'datepicker-set-btn';
            setBtn.dataset.focusKey = 'set';
            setBtn.textContent = this.options.locales?.set ?? DEFAULT_LABELS.set;
            setBtn.onclick = (e: MouseEvent) => {
                e.stopPropagation();
                this.hide();
            };
            this.calendar.appendChild(setBtn);
        }

        this.liveRegion.textContent = this.viewTitle();

        if (focusKey !== null) {
            const target = focusKey === 'day' ? null : this.calendar.querySelector<HTMLButtonElement>(`[data-focus-key="${focusKey}"]`);
            if (target && !target.disabled) {
                target.focus();
            } else {
                this.focusDefault();
            }
        }
    }

    private viewTitle(): string {
        if (this.viewMode === 'days') return `${this.monthName(this.viewMonth)} ${this.viewYear}`;
        if (this.viewMode === 'months') return String(this.viewYear);
        return `${this.yearRangeStart} – ${this.yearRangeStart + 11}`;
    }

    private monthName(month: number): string {
        return this.options.locales?.months[month] ?? '';
    }

    private focusDefault(): void {
        if (this.viewMode === 'days') {
            this.focusDay(this.getRovingDate());
            return;
        }
        const items = [...this.calendar.querySelectorAll<HTMLButtonElement>('.datepicker-month, .datepicker-year')];
        (items.find((el) => hasState(el, 'selected') && !el.disabled) ?? items.find((el) => !el.disabled))?.focus();
    }

    private createLegend(items: DatePickerLegendItem[]): HTMLUListElement {
        const legend = document.createElement('ul');
        legend.className = 'datepicker-legend';

        for (const item of items) {
            const entry = document.createElement('li');
            entry.className = 'datepicker-legend-item';

            const swatch = document.createElement('span');
            swatch.className = 'datepicker-legend-swatch datepicker-day--marked';
            swatch.classList.add(...this.classTokens(item.className));
            swatch.setAttribute('aria-hidden', 'true');

            entry.appendChild(swatch);
            entry.appendChild(document.createTextNode(item.label));
            legend.appendChild(entry);
        }

        return legend;
    }

    private classTokens(className: string | undefined): string[] {
        return (className ?? '').split(/\s+/).filter(Boolean);
    }

    private renderTimePicker(): void {
        if (!this.options.timePicker || this.viewMode !== 'days') return;

        const existing = this.calendar.querySelector('.datepicker-clock');
        if (!existing) {
            this.render();
            return;
        }

        // Re-rendering replaces the time segments; keep keyboard focus on the same one.
        const focused = (document.activeElement as HTMLElement | null)?.dataset?.segment;
        const replacement = this.createTimePicker();
        existing.replaceWith(replacement);
        if (focused) replacement.querySelector<HTMLElement>(`[data-segment="${focused}"]`)?.focus();
    }

    private getNavDisabled(): { prevDisabled: boolean; nextDisabled: boolean } {
        if (this.viewMode === 'days') {
            let prevMonth = this.viewMonth - 1;
            let prevYear = this.viewYear;
            if (prevMonth < 0) {
                prevMonth = 11;
                prevYear--;
            }

            let nextMonth = this.viewMonth + 1;
            let nextYear = this.viewYear;
            if (nextMonth > 11) {
                nextMonth = 0;
                nextYear++;
            }

            return {
                prevDisabled: this.isMonthFullyDisabled(prevYear, prevMonth),
                nextDisabled: this.isMonthFullyDisabled(nextYear, nextMonth),
            };
        } else if (this.viewMode === 'months') {
            return {
                prevDisabled: this.isYearFullyDisabled(this.viewYear - 1),
                nextDisabled: this.isYearFullyDisabled(this.viewYear + 1),
            };
        } else {
            return {
                prevDisabled: this.isYearRangeFullyDisabled(this.yearRangeStart - 12, this.yearRangeStart - 1),
                nextDisabled: this.isYearRangeFullyDisabled(this.yearRangeStart + 12, this.yearRangeStart + 23),
            };
        }
    }

    private createHeader(): HTMLDivElement {
        const header = document.createElement('div');
        header.className = 'datepicker-header';

        const { prevDisabled, nextDisabled } = this.getNavDisabled();
        const locales = this.options.locales;

        const prevBtn = this.createHeaderButton('datepicker-nav', 'prev');
        prevBtn.innerHTML = '&lt;';
        prevBtn.setAttribute('aria-label', locales?.previous ?? DEFAULT_LABELS.previous);
        prevBtn.disabled = prevDisabled;
        prevBtn.onclick = (e: MouseEvent) => {
            e.stopPropagation();
            this.navigate(-1);
        };

        const title = document.createElement('div');
        title.className = 'datepicker-title';

        const createYearBtn = (): HTMLButtonElement => {
            const yearBtn = this.createHeaderButton('datepicker-title-btn', 'year-title');
            yearBtn.textContent = String(this.viewYear);
            yearBtn.setAttribute('aria-label', `${this.viewYear}, ${locales?.chooseYear ?? DEFAULT_LABELS.chooseYear}`);
            yearBtn.onclick = (e: MouseEvent) => {
                e.stopPropagation();
                this.viewMode = 'years';
                this.yearRangeStart = this.viewYear - (this.viewYear % 12);
                this.render();
            };
            return yearBtn;
        };

        if (this.viewMode === 'days') {
            const monthBtn = this.createHeaderButton('datepicker-title-btn', 'month-title');
            const monthName = this.monthName(this.viewMonth);
            monthBtn.textContent = monthName;
            monthBtn.setAttribute('aria-label', `${monthName}, ${locales?.chooseMonth ?? DEFAULT_LABELS.chooseMonth}`);
            monthBtn.onclick = (e: MouseEvent) => {
                e.stopPropagation();
                this.viewMode = 'months';
                this.render();
            };

            title.appendChild(monthBtn);
            title.appendChild(createYearBtn());
        } else if (this.viewMode === 'months') {
            title.appendChild(createYearBtn());
        } else {
            const rangeText = document.createElement('span');
            rangeText.style.fontWeight = '600';
            rangeText.textContent = `${this.yearRangeStart} - ${this.yearRangeStart + 11}`;
            title.appendChild(rangeText);
        }

        const nextBtn = this.createHeaderButton('datepicker-nav', 'next');
        nextBtn.innerHTML = '&gt;';
        nextBtn.setAttribute('aria-label', locales?.next ?? DEFAULT_LABELS.next);
        nextBtn.disabled = nextDisabled;
        nextBtn.onclick = (e: MouseEvent) => {
            e.stopPropagation();
            this.navigate(1);
        };

        header.appendChild(prevBtn);
        header.appendChild(title);
        header.appendChild(nextBtn);

        return header;
    }

    private createHeaderButton(className: string, focusKey: string): HTMLButtonElement {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = className;
        button.dataset.focusKey = focusKey;
        return button;
    }

    private navigate(delta: number): void {
        if (this.viewMode === 'days') {
            this.changeMonth(delta);
        } else if (this.viewMode === 'months') {
            this.viewYear += delta;
            this.render();
        } else {
            this.yearRangeStart += delta * 12;
            this.render();
        }
    }

    private isRangeFullyDisabled(start: Date, end: Date): boolean {
        if (this.options.max) {
            const max = new Date(this.options.max);
            max.setHours(0, 0, 0, 0);
            if (start.getTime() > max.getTime()) return true;
        }
        if (this.options.min) {
            const min = new Date(this.options.min);
            min.setHours(0, 0, 0, 0);
            if (end.getTime() < min.getTime()) return true;
        }
        return false;
    }

    private isOutsideLimits(date: Date): boolean {
        const day = new Date(date);
        day.setHours(0, 0, 0, 0);
        return this.isRangeFullyDisabled(day, day);
    }

    private isDateDisabled(date: Date, marker: DatePickerDayMarker | null = this.getMarker(date)): boolean {
        return this.isOutsideLimits(date) || marker?.disabled === true;
    }

    private getMarker(date: Date): DatePickerDayMarker | null {
        return this.options.dayMarker?.(new Date(date.getFullYear(), date.getMonth(), date.getDate())) ?? null;
    }

    private rangeCrossesDisabled(a: Date, b: Date): boolean {
        if (!this.options.dayMarker) return false;
        const [from, to] = a.getTime() <= b.getTime() ? [a, b] : [b, a];
        const last = new Date(to.getFullYear(), to.getMonth(), to.getDate());
        for (const day = new Date(from.getFullYear(), from.getMonth(), from.getDate() + 1); day < last; day.setDate(day.getDate() + 1)) {
            if (this.getMarker(day)?.disabled) return true;
        }
        return false;
    }

    private isMonthFullyDisabled(year: number, month: number): boolean {
        const start = new Date(year, month, 1);
        const end = new Date(year, month + 1, 0);
        start.setHours(0, 0, 0, 0);
        end.setHours(0, 0, 0, 0);
        return this.isRangeFullyDisabled(start, end);
    }

    private isYearFullyDisabled(year: number): boolean {
        return this.isYearRangeFullyDisabled(year, year);
    }

    private isYearRangeFullyDisabled(startYear: number, endYear: number): boolean {
        const start = new Date(startYear, 0, 1);
        const end = new Date(endYear, 11, 31);
        start.setHours(0, 0, 0, 0);
        end.setHours(0, 0, 0, 0);
        return this.isRangeFullyDisabled(start, end);
    }

    private createMonthGrid(): HTMLDivElement {
        const grid = document.createElement('div');
        grid.className = 'datepicker-grid-months';

        const now = new Date();
        this.options?.locales?.months.forEach((month, index) => {
            const el = this.createHeaderButton('datepicker-month', `month-${index}`);
            el.textContent = month.substring(0, 3);
            el.setAttribute('aria-label', `${month} ${this.viewYear}`);

            if (index === this.viewMonth) {
                setState(el, 'selected', true);
                el.setAttribute('aria-current', 'true');
            }
            if (index === now.getMonth() && this.viewYear === now.getFullYear()) {
                setState(el, 'current', true);
            }

            const disabled = this.isMonthFullyDisabled(this.viewYear, index);
            el.classList.toggle('disabled', disabled);
            el.disabled = disabled;

            el.onclick = (e: MouseEvent) => {
                e.stopPropagation();
                if (disabled) return;
                this.viewMonth = index;
                this.viewMode = 'days';
                this.render();
            };
            grid.appendChild(el);
        });

        return grid;
    }

    private createYearGrid(): HTMLDivElement {
        const grid = document.createElement('div');
        grid.className = 'datepicker-grid-years';

        for (let i = 0; i < 12; i++) {
            const year = this.yearRangeStart + i;
            const el = this.createHeaderButton('datepicker-year', `year-${year}`);
            el.textContent = String(year);

            if (year === this.viewYear) {
                setState(el, 'selected', true);
                el.setAttribute('aria-current', 'true');
            }
            if (year === new Date().getFullYear()) {
                setState(el, 'current', true);
            }

            const disabled = this.isYearFullyDisabled(year);
            el.classList.toggle('disabled', disabled);
            el.disabled = disabled;

            el.onclick = (e: MouseEvent) => {
                e.stopPropagation();
                if (disabled) return;
                this.viewYear = year;
                this.viewMode = 'months';
                this.render();
            };
            grid.appendChild(el);
        }

        return grid;
    }

    private createGrid(): HTMLDivElement {
        const grid = document.createElement('div');
        grid.className = 'datepicker-grid';
        grid.setAttribute('role', 'grid');
        grid.setAttribute('aria-label', this.viewTitle());
        if (this.options.mode === 'range') grid.setAttribute('aria-multiselectable', 'true');

        const days = this.options?.locales?.days ?? ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
        const startDay = this.options.startDay ?? 0;
        const adjustedDays = [...days.slice(startDay), ...days.slice(0, startDay)];

        const headerRow = this.createRow();
        adjustedDays.forEach((day) => {
            const el = document.createElement('div');
            el.className = 'datepicker-day-header';
            el.setAttribute('role', 'columnheader');
            el.textContent = day;
            headerRow.appendChild(el);
        });
        grid.appendChild(headerRow);

        const firstDayOfMonth = new Date(this.viewYear, this.viewMonth, 1).getDay();
        const daysInMonth = new Date(this.viewYear, this.viewMonth + 1, 0).getDate();

        const offset = (firstDayOfMonth - startDay + 7) % 7;
        const cells: HTMLDivElement[] = [];

        const prevMonthDays = new Date(this.viewYear, this.viewMonth, 0).getDate();
        for (let i = offset - 1; i >= 0; i--) {
            const day = document.createElement('div');
            day.className = 'datepicker-day other-month';
            day.setAttribute('role', 'gridcell');
            day.textContent = String(prevMonthDays - i);
            this.applyMarker(day, this.getMarker(new Date(this.viewYear, this.viewMonth - 1, prevMonthDays - i)));
            cells.push(day);
        }

        const roving = this.getRovingDate();
        this.focusedDate = roving;

        const today = new Date();
        today.setHours(0, 0, 0, 0);

        for (let i = 1; i <= daysInMonth; i++) {
            const day = document.createElement('div');
            day.className = 'datepicker-day';
            day.setAttribute('role', 'gridcell');

            const date = new Date(this.viewYear, this.viewMonth, i);
            date.setHours(0, 0, 0, 0);

            const marker = this.getMarker(date);
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'datepicker-day-button';
            button.dataset.focusKey = 'day';
            button.dataset.date = this.dateKey(date);
            button.tabIndex = i === roving.getDate() ? 0 : -1;
            button.textContent = String(i);
            button.setAttribute('aria-label', marker?.label ? `${this.dayLabel(date)}, ${marker.label}` : this.dayLabel(date));
            day.appendChild(button);

            if (date.getTime() === today.getTime()) {
                day.classList.add('today');
                button.setAttribute('aria-current', 'date');
            }

            let selected = false;
            if (this.options.mode === 'single') {
                const selectedDay = this.selectedDate ? new Date(this.selectedDate) : null;
                if (selectedDay) selectedDay.setHours(0, 0, 0, 0);
                if (selectedDay && date.getTime() === selectedDay.getTime()) {
                    setState(day, 'selected', true);
                    selected = true;
                }
            } else {
                const t = date.getTime();
                const start = this.rangeStart ? this.rangeStart.getTime() : null;
                const end = this.rangeEnd ? this.rangeEnd.getTime() : null;

                if (start && t === start) {
                    day.classList.add('range-start');
                    selected = true;
                }
                if (end && t === end) {
                    day.classList.add('range-end');
                    selected = true;
                }
                if (start && end && t > start && t < end) {
                    day.classList.add('in-range');
                    selected = true;
                }
                if (start && !end && t === start) {
                    setState(day, 'selected', true);
                }
            }
            day.setAttribute('aria-selected', String(selected));

            this.applyMarker(day, marker);

            const disabled = this.isDateDisabled(date, marker);
            day.classList.toggle('disabled', disabled);
            if (disabled) button.setAttribute('aria-disabled', 'true');

            day.onclick = (e: MouseEvent) => {
                e.stopPropagation();
                if (disabled) return;
                this.handleDateClick(date);
            };
            cells.push(day);
        }

        for (let i = 0; i < cells.length; i += 7) {
            const row = this.createRow();
            cells.slice(i, i + 7).forEach((cell) => row.appendChild(cell));
            grid.appendChild(row);
        }

        grid.addEventListener('keydown', this.handleGridKeydown);

        return grid;
    }

    private createRow(): HTMLDivElement {
        const row = document.createElement('div');
        row.className = 'datepicker-row';
        row.setAttribute('role', 'row');
        return row;
    }

    private applyMarker(cell: HTMLElement, marker: DatePickerDayMarker | null): void {
        if (!marker) return;
        cell.classList.add('datepicker-day--marked', ...this.classTokens(marker.className));
        // On the cell, not the button, so the label is not read twice as name and description.
        if (marker.label) cell.title = marker.label;
    }

    private dayLabel(date: Date): string {
        return this.options.locales?.dayLabel?.(new Date(date)) ?? `${date.getDate()} ${this.monthName(date.getMonth())} ${date.getFullYear()}`;
    }

    private dateKey(date: Date): string {
        return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    }

    private isInView(date: Date | null): date is Date {
        return date !== null && date.getFullYear() === this.viewYear && date.getMonth() === this.viewMonth;
    }

    // Focus target in the visible month: last focused day, else the selection, else today, else the first enabled day.
    private getRovingDate(): Date {
        const dayOf = (d: Date): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate());

        if (this.isInView(this.focusedDate)) return dayOf(this.focusedDate);

        const selected = this.options.mode === 'single' ? this.selectedDate : this.rangeStart;
        if (this.isInView(selected)) return dayOf(selected);

        const today = dayOf(new Date());
        if (this.isInView(today) && !this.isDateDisabled(today)) return today;

        const daysInMonth = new Date(this.viewYear, this.viewMonth + 1, 0).getDate();
        for (let i = 1; i <= daysInMonth; i++) {
            const day = new Date(this.viewYear, this.viewMonth, i);
            if (!this.isDateDisabled(day)) return day;
        }
        return new Date(this.viewYear, this.viewMonth, 1);
    }

    private focusDay(date: Date): void {
        this.focusedDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());

        if (this.viewMode !== 'days' || !this.isInView(date)) {
            this.viewMode = 'days';
            this.setViewMonth(date);
            this.render();
        }

        const key = this.dateKey(date);
        for (const button of this.calendar.querySelectorAll<HTMLButtonElement>('.datepicker-day-button')) {
            const isTarget = button.dataset.date === key;
            button.tabIndex = isTarget ? 0 : -1;
            if (isTarget) button.focus();
        }
    }

    private handleGridKeydown = (e: KeyboardEvent): void => {
        const date = (e.target as HTMLElement).dataset?.date;
        if (!date) return;

        const [year, month, day] = date.split('-').map(Number);
        const current = new Date(year, month - 1, day);
        const addDays = (n: number): Date => new Date(current.getFullYear(), current.getMonth(), current.getDate() + n);
        const addMonths = (n: number): Date => {
            const lastDay = new Date(current.getFullYear(), current.getMonth() + n + 1, 0).getDate();
            return new Date(current.getFullYear(), current.getMonth() + n, Math.min(current.getDate(), lastDay));
        };
        const weekday = (current.getDay() - (this.options.startDay ?? 0) + 7) % 7;

        let next: Date | null = null;

        switch (e.key) {
            case 'ArrowLeft':
                next = addDays(-1);
                break;
            case 'ArrowRight':
                next = addDays(1);
                break;
            case 'ArrowUp':
                next = addDays(-7);
                break;
            case 'ArrowDown':
                next = addDays(7);
                break;
            case 'Home':
                next = addDays(-weekday);
                break;
            case 'End':
                next = addDays(6 - weekday);
                break;
            case 'PageUp':
                next = addMonths(e.shiftKey ? -12 : -1);
                break;
            case 'PageDown':
                next = addMonths(e.shiftKey ? 12 : 1);
                break;
            case 'Enter':
            case ' ':
                e.preventDefault();
                e.stopPropagation();
                if (!this.isDateDisabled(current)) this.handleDateClick(new Date(current));
                return;
            default:
                return;
        }

        e.preventDefault();
        e.stopPropagation();

        if (this.isMonthFullyDisabled(next.getFullYear(), next.getMonth())) return;
        this.focusDay(next);
    };

    private createTimePicker(): HTMLDivElement {
        this.clockListeners?.destroy();
        this.clockListeners = new ListenerGroup();

        const wrapper = document.createElement('div');
        wrapper.className = 'datepicker-clock';

        wrapper.appendChild(this.createClockHeader());
        wrapper.appendChild(this.createClockFace());

        return wrapper;
    }

    private createClockHeader(): HTMLDivElement {
        const header = document.createElement('div');
        header.className = 'datepicker-clock-header';

        const display = document.createElement('div');
        display.className = 'datepicker-clock-display';

        const hourSeg = this.createClockSegment('hours', this.selectedHours, 23);

        const separator = document.createElement('span');
        separator.className = 'datepicker-clock-display-separator';
        separator.textContent = ':';

        const minuteSeg = this.createClockSegment('minutes', this.selectedMinutes, 59);
        separator.setAttribute('aria-hidden', 'true');

        display.appendChild(hourSeg);
        display.appendChild(separator);
        display.appendChild(minuteSeg);
        header.appendChild(display);

        return header;
    }

    // The keyboard (and screen reader) way to set the time: each segment is a spinbutton; the dial is a pointer shortcut.
    private createClockSegment(mode: 'hours' | 'minutes', value: number, max: number): HTMLSpanElement {
        const segment = document.createElement('span');
        segment.className = 'datepicker-clock-display-segment';
        setState(segment, 'active', this.clockMode === mode);
        segment.textContent = String(value).padStart(2, '0');
        segment.dataset.segment = mode;
        segment.tabIndex = 0;
        segment.setAttribute('role', 'spinbutton');
        segment.setAttribute('aria-label', this.options.locales?.[mode] ?? DEFAULT_LABELS[mode]);
        segment.setAttribute('aria-valuemin', '0');
        segment.setAttribute('aria-valuemax', String(max));
        segment.setAttribute('aria-valuenow', String(value));

        const sig = { signal: this.clockListeners!.signal };
        const showDial = (): void => {
            if (this.clockMode === mode) return;
            this.clockMode = mode;
            this.renderTimePicker();
        };
        segment.addEventListener(
            'click',
            (e: MouseEvent) => {
                e.stopPropagation();
                showDial();
            },
            sig,
        );
        segment.addEventListener('focus', showDial, sig);
        segment.addEventListener('keydown', (e: KeyboardEvent) => this.handleSegmentKeydown(e, mode, max), sig);
        return segment;
    }

    private handleSegmentKeydown(e: KeyboardEvent, mode: 'hours' | 'minutes', max: number): void {
        const current = mode === 'hours' ? this.selectedHours : this.selectedMinutes;
        const big = mode === 'hours' ? 6 : 10;
        let next: number;
        switch (e.key) {
            case 'ArrowUp':
                next = current + 1;
                break;
            case 'ArrowDown':
                next = current - 1;
                break;
            case 'PageUp':
                next = current + big;
                break;
            case 'PageDown':
                next = current - big;
                break;
            case 'Home':
                next = 0;
                break;
            case 'End':
                next = max;
                break;
            default:
                return;
        }
        e.preventDefault();
        e.stopPropagation();
        // Wraps like a clock: 23 → 0, 0 → 59.
        next = ((next % (max + 1)) + max + 1) % (max + 1);
        if (mode === 'hours') this.selectedHours = next;
        else this.selectedMinutes = next;
        this.clockMode = mode;
        this.applyTimeToSelection();
        this.renderTimePicker();
    }

    private createClockFace(): HTMLDivElement {
        const face = document.createElement('div');
        face.className = 'datepicker-clock-face';
        face.setAttribute('aria-hidden', 'true');

        const center = document.createElement('div');
        center.className = 'datepicker-clock-center';
        face.appendChild(center);

        const hand = document.createElement('div');
        hand.className = 'datepicker-clock-hand';
        face.appendChild(hand);

        if (this.clockMode === 'hours') {
            for (let slot = 0; slot < 12; slot++) {
                const outerValue = slot * 2;
                const innerValue = slot * 2 + 1;

                face.appendChild(
                    this.createClockNumber(
                        outerValue,
                        this.clockPosition(slot, 12, DatePicker.CLOCK_OUTER_RADIUS_PERCENT),
                        outerValue === this.selectedHours,
                        false,
                    ),
                );
                face.appendChild(
                    this.createClockNumber(
                        innerValue,
                        this.clockPosition(slot, 12, DatePicker.CLOCK_INNER_RADIUS_PERCENT),
                        innerValue === this.selectedHours,
                        true,
                    ),
                );
            }
        } else {
            for (let slot = 0; slot < 12; slot++) {
                const value = slot * 5;
                const isSelected = Math.round(this.selectedMinutes / 5) % 12 === slot;
                face.appendChild(this.createClockNumber(value, this.clockPosition(slot, 12, DatePicker.CLOCK_OUTER_RADIUS_PERCENT), isSelected, false));
            }
        }

        const activeValue = this.clockMode === 'hours' ? this.selectedHours : this.selectedMinutes;
        this.positionHand(hand, activeValue);
        this.bindClockDrag(face, hand);

        return face;
    }

    private createClockNumber(value: number, position: { x: number; y: number }, selected: boolean, inner: boolean): HTMLDivElement {
        const number = document.createElement('div');
        number.className = 'datepicker-clock-number';
        number.classList.toggle('inner', inner);
        setState(number, 'selected', selected);
        number.style.left = `${position.x}%`;
        number.style.top = `${position.y}%`;
        number.textContent = String(value).padStart(2, '0');
        return number;
    }

    private clockPosition(index: number, count: number, radiusPercent: number): { x: number; y: number } {
        const angle = (index / count) * 2 * Math.PI - Math.PI / 2;
        const x = 50 + radiusPercent * Math.cos(angle);
        const y = 50 + radiusPercent * Math.sin(angle);
        return { x, y };
    }

    private positionHand(hand: HTMLElement, value: number): void {
        if (this.clockMode === 'hours') {
            const slot = Math.floor(value / 2) % 12;
            const isInner = value % 2 === 1;
            hand.style.transform = `rotate(${(slot / 12) * 360}deg)`;
            hand.style.height = `${isInner ? DatePicker.CLOCK_INNER_RADIUS_PERCENT : DatePicker.CLOCK_OUTER_RADIUS_PERCENT}%`;
        } else {
            hand.style.transform = `rotate(${(value / 60) * 360}deg)`;
            hand.style.height = `${DatePicker.CLOCK_OUTER_RADIUS_PERCENT}%`;
        }
    }

    private bindClockDrag(face: HTMLElement, hand: HTMLElement): void {
        const sig = { signal: this.clockListeners!.signal };
        let dragging = false;

        const valueFromPointer = (e: PointerEvent): number => {
            const rect = face.getBoundingClientRect();
            const dx = e.clientX - (rect.left + rect.width / 2);
            const dy = e.clientY - (rect.top + rect.height / 2);
            const angle = Math.atan2(dy, dx) + Math.PI / 2;
            const normalized = (angle / (2 * Math.PI) + 1) % 1;
            const slot = Math.round(normalized * 12) % 12;

            let value: number;
            if (this.clockMode === 'hours') {
                const distancePercent = (Math.sqrt(dx * dx + dy * dy) / rect.width) * 100;
                const ringThreshold = (DatePicker.CLOCK_OUTER_RADIUS_PERCENT + DatePicker.CLOCK_INNER_RADIUS_PERCENT) / 2;
                value = distancePercent > ringThreshold ? slot * 2 : slot * 2 + 1;
            } else {
                value = Math.round(normalized * 60) % 60;
            }

            this.positionHand(hand, value);
            return value;
        };

        face.addEventListener(
            'pointerdown',
            (e: PointerEvent) => {
                e.stopPropagation();
                face.setPointerCapture(e.pointerId);
                dragging = true;
                valueFromPointer(e);
            },
            sig,
        );

        face.addEventListener(
            'pointermove',
            (e: PointerEvent) => {
                if (!dragging) return;
                valueFromPointer(e);
            },
            sig,
        );

        for (const type of ['pointerup', 'pointercancel'] as const) {
            face.addEventListener(
                type,
                (e: PointerEvent) => {
                    if (!dragging) return;
                    dragging = false;
                    this.selectClockValue(valueFromPointer(e));
                },
                sig,
            );
        }
    }

    private selectClockValue(value: number): void {
        if (this.clockMode === 'hours') {
            this.selectedHours = value;
            this.applyTimeToSelection();
            this.clockMode = 'minutes';
        } else {
            this.selectedMinutes = value;
            this.applyTimeToSelection();
        }
        this.renderTimePicker();
    }

    private applyTimeToSelection(): void {
        if (this.options.mode === 'single' && this.selectedDate) {
            this.selectedDate.setHours(this.selectedHours, this.selectedMinutes, 0, 0);
            this.updateInput(this.options.format!(this.selectedDate));
            this.options.onSelect!(this.selectedDate);
        } else if (this.options.mode === 'range') {
            if (this.rangeStart) {
                this.rangeStart.setHours(this.selectedHours, this.selectedMinutes, 0, 0);
            }
            if (this.rangeStart && this.rangeEnd) {
                const startDate = this.options.format!(this.rangeStart);
                const endDate = this.options.format!(this.rangeEnd);
                this.updateInput(`${startDate} - ${endDate}`);
            } else if (this.rangeStart) {
                this.updateInput(this.options.format!(this.rangeStart) + ' - ...');
            }
            this.options.onSelect!({ start: this.rangeStart, end: this.rangeEnd });
        }
    }

    private changeMonth(delta: number): void {
        this.viewMonth += delta;
        if (this.viewMonth > 11) {
            this.viewMonth = 0;
            this.viewYear++;
        } else if (this.viewMonth < 0) {
            this.viewMonth = 11;
            this.viewYear--;
        }
        this.render();
    }

    private handleDateClick(date: Date): void {
        if (this.isDateDisabled(date)) return;

        this.focusedDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());

        if (this.options.timePicker) {
            date.setHours(this.selectedHours, this.selectedMinutes, 0, 0);
        } else {
            date.setHours(0, 0, 0, 0);
        }

        if (this.options.mode === 'single') {
            this.selectedDate = date;
            this.updateInput(this.options.format!(this.selectedDate));
            this.options.onSelect!(this.selectedDate);
            if (!this.options.timePicker) {
                this.hide();
            }
        } else {
            if (!this.rangeStart || this.rangeEnd || this.rangeCrossesDisabled(this.rangeStart, date)) {
                this.rangeStart = date;
                this.rangeEnd = null;
                this.updateInput(this.options.format!(this.rangeStart) + ' - ...');
            } else {
                if (date.getTime() < this.rangeStart.getTime()) {
                    this.rangeEnd = this.rangeStart;
                    this.rangeStart = date;
                } else {
                    this.rangeEnd = date;
                }
                const startDate = this.options.format!(this.rangeStart);
                const endDate = this.options.format!(this.rangeEnd);
                if (startDate === endDate) {
                    this.updateInput(startDate);
                } else {
                    this.updateInput(`${startDate} - ${endDate}`);
                }
                if (!this.options.timePicker) {
                    this.hide();
                }
            }
            this.options.onSelect!({ start: this.rangeStart, end: this.rangeEnd });
        }
        this.render();
    }

    private updateInput(value: string): void {
        if (this.input) {
            this.input.value = value;
        }
    }

    public destroy(): void {
        this.hide();
        this.listeners.destroy();
        this.clockListeners?.destroy();
        this.calendar.remove();
        this.backdrop.remove();
    }
}

export { DatePicker };
export type { DatePickerOptions, DatePickerLocales, DatePickerDayMarker, DatePickerLegendItem, DateRange };
