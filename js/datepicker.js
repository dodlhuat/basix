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
const OVERLAY_HOST_SELECTOR = '.modal-wrapper, .bottom-sheet-wrapper';
const MODAL_HOST_SELECTOR = 'dialog, [aria-modal="true"]';
class DatePicker {
    static CLOCK_OUTER_RADIUS_PERCENT = 38;
    static CLOCK_INNER_RADIUS_PERCENT = 23;
    input;
    options;
    currentDate;
    selectedDate;
    rangeStart;
    rangeEnd;
    viewYear;
    viewMonth;
    viewMode;
    yearRangeStart;
    selectedHours;
    selectedMinutes;
    calendar;
    backdrop;
    liveRegion;
    clockMode = 'hours';
    focusedDate = null;
    opener = null;
    lockedOverflow = null;
    listeners = new ListenerGroup();
    showListeners = null;
    clockListeners = null;
    constructor(elementOrSelector, options = {}) {
        this.input = typeof elementOrSelector === 'string' ? document.querySelector(elementOrSelector) : elementOrSelector;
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
                ? (date) => {
                    const hours = String(date.getHours()).padStart(2, '0');
                    const minutes = String(date.getMinutes()).padStart(2, '0');
                    return `${date.toDateString()} ${hours}:${minutes}`;
                }
                : (date) => date.toDateString(),
            onSelect: () => { },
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
    refresh() {
        this.render();
    }
    setDayMarker(dayMarker) {
        this.options.dayMarker = dayMarker;
        this.render();
    }
    init() {
        this.createCalendarElement();
        this.attachEvents();
        this.render();
    }
    createCalendarElement() {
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
    attachEvents() {
        const toggle = (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (this.isOpen()) {
                this.hide();
            }
            else {
                this.show(e.detail === 0);
            }
        };
        const sig = { signal: this.listeners.signal };
        this.input?.addEventListener('click', toggle, sig);
        this.input?.addEventListener('keydown', this.handleInputKeydown, sig);
        this.calendar.addEventListener('keydown', this.handleCalendarKeydown, sig);
        this.backdrop.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            this.hide();
        }, sig);
    }
    isOpen() {
        return hasState(this.calendar, 'visible');
    }
    show(moveFocus = false) {
        if (this.isOpen()) {
            if (moveFocus)
                this.focusDefault();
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
        window.addEventListener('keydown', this.handleEscapeCapture, { capture: true, signal: showSignal });
        if (isMobile) {
            this.calendar.classList.add('mobile');
            setState(this.backdrop, 'visible', true);
            this.lockedOverflow ??= document.body.style.overflow;
            document.body.style.overflow = 'hidden';
            this.calendar.style.top = '';
            this.calendar.style.left = '';
        }
        else {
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
                this.calendar.style.top = `${top - calRect.top}px`;
                this.calendar.style.left = `${left - calRect.left}px`;
            }
            setTimeout(() => {
                if (this.isOpen() && !showSignal.aborted) {
                    document.addEventListener('click', (e) => {
                        const target = e.target;
                        if (!this.calendar.contains(target) && target !== this.input) {
                            this.hide();
                        }
                    }, { signal: showSignal });
                }
            }, 0);
        }
        setState(this.calendar, 'visible', true);
        if (moveFocus)
            this.focusDefault();
    }
    hide() {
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
    mountInHost() {
        const host = this.input?.closest(OVERLAY_HOST_SELECTOR) ?? this.input?.closest(MODAL_HOST_SELECTOR) ?? document.body;
        if (this.calendar.parentElement !== host) {
            host.appendChild(this.backdrop);
            host.appendChild(this.calendar);
        }
    }
    handleEscapeCapture = (e) => {
        if (e.key !== 'Escape' || !this.isOpen())
            return;
        e.preventDefault();
        e.stopImmediatePropagation();
        this.hide();
    };
    handleInputKeydown = (e) => {
        const readOnly = this.input?.readOnly ?? false;
        const opens = e.key === 'ArrowDown' || (readOnly && (e.key === 'Enter' || e.key === ' '));
        if (!opens)
            return;
        e.preventDefault();
        this.show(true);
    };
    handleCalendarKeydown = (e) => {
        if (e.key !== 'Tab')
            return;
        const focusable = [...this.calendar.querySelectorAll('button:not(:disabled):not([tabindex="-1"])')];
        if (focusable.length === 0)
            return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        const active = document.activeElement;
        if (e.shiftKey && (active === first || !this.calendar.contains(active))) {
            e.preventDefault();
            last.focus();
        }
        else if (!e.shiftKey && (active === last || !this.calendar.contains(active))) {
            e.preventDefault();
            first.focus();
        }
    };
    getInitialDate() {
        const { initialDate } = this.options;
        return initialDate && !Number.isNaN(initialDate.getTime()) ? initialDate : this.currentDate;
    }
    clampToRange(date) {
        const monthIndex = (d) => d.getFullYear() * 12 + d.getMonth();
        const { min, max } = this.options;
        if (min && monthIndex(date) < monthIndex(min))
            return min;
        if (max && monthIndex(date) > monthIndex(max))
            return max;
        return date;
    }
    setViewMonth(date) {
        this.viewYear = date.getFullYear();
        this.viewMonth = date.getMonth();
        this.yearRangeStart = this.viewYear - (this.viewYear % 12);
    }
    alignViewForOpen() {
        const target = this.clampToRange(this.selectedDate ?? this.rangeStart ?? new Date(this.viewYear, this.viewMonth));
        if (target.getFullYear() !== this.viewYear || target.getMonth() !== this.viewMonth) {
            this.setViewMonth(target);
        }
    }
    render() {
        const active = document.activeElement;
        const focusKey = active instanceof HTMLElement && this.calendar.contains(active) ? (active.dataset.focusKey ?? null) : null;
        for (const child of [...this.calendar.children]) {
            if (child !== this.liveRegion)
                child.remove();
        }
        const header = this.createHeader();
        let content;
        if (this.viewMode === 'days') {
            content = this.createGrid();
        }
        else if (this.viewMode === 'months') {
            content = this.createMonthGrid();
        }
        else {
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
            setBtn.onclick = (e) => {
                e.stopPropagation();
                this.hide();
            };
            this.calendar.appendChild(setBtn);
        }
        this.liveRegion.textContent = this.viewTitle();
        if (focusKey !== null) {
            const target = focusKey === 'day' ? null : this.calendar.querySelector(`[data-focus-key="${focusKey}"]`);
            if (target && !target.disabled) {
                target.focus();
            }
            else {
                this.focusDefault();
            }
        }
    }
    viewTitle() {
        if (this.viewMode === 'days')
            return `${this.monthName(this.viewMonth)} ${this.viewYear}`;
        if (this.viewMode === 'months')
            return String(this.viewYear);
        return `${this.yearRangeStart} – ${this.yearRangeStart + 11}`;
    }
    monthName(month) {
        return this.options.locales?.months[month] ?? '';
    }
    focusDefault() {
        if (this.viewMode === 'days') {
            this.focusDay(this.getRovingDate());
            return;
        }
        const items = [...this.calendar.querySelectorAll('.datepicker-month, .datepicker-year')];
        (items.find((el) => hasState(el, 'selected') && !el.disabled) ?? items.find((el) => !el.disabled))?.focus();
    }
    createLegend(items) {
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
    classTokens(className) {
        return (className ?? '').split(/\s+/).filter(Boolean);
    }
    renderTimePicker() {
        if (!this.options.timePicker || this.viewMode !== 'days')
            return;
        const existing = this.calendar.querySelector('.datepicker-clock');
        if (!existing) {
            this.render();
            return;
        }
        const focused = document.activeElement?.dataset?.segment;
        const replacement = this.createTimePicker();
        existing.replaceWith(replacement);
        if (focused)
            replacement.querySelector(`[data-segment="${focused}"]`)?.focus();
    }
    getNavDisabled() {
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
        }
        else if (this.viewMode === 'months') {
            return {
                prevDisabled: this.isYearFullyDisabled(this.viewYear - 1),
                nextDisabled: this.isYearFullyDisabled(this.viewYear + 1),
            };
        }
        else {
            return {
                prevDisabled: this.isYearRangeFullyDisabled(this.yearRangeStart - 12, this.yearRangeStart - 1),
                nextDisabled: this.isYearRangeFullyDisabled(this.yearRangeStart + 12, this.yearRangeStart + 23),
            };
        }
    }
    createHeader() {
        const header = document.createElement('div');
        header.className = 'datepicker-header';
        const { prevDisabled, nextDisabled } = this.getNavDisabled();
        const locales = this.options.locales;
        const prevBtn = this.createHeaderButton('datepicker-nav', 'prev');
        prevBtn.innerHTML = '&lt;';
        prevBtn.setAttribute('aria-label', locales?.previous ?? DEFAULT_LABELS.previous);
        prevBtn.disabled = prevDisabled;
        prevBtn.onclick = (e) => {
            e.stopPropagation();
            this.navigate(-1);
        };
        const title = document.createElement('div');
        title.className = 'datepicker-title';
        const createYearBtn = () => {
            const yearBtn = this.createHeaderButton('datepicker-title-btn', 'year-title');
            yearBtn.textContent = String(this.viewYear);
            yearBtn.setAttribute('aria-label', `${this.viewYear}, ${locales?.chooseYear ?? DEFAULT_LABELS.chooseYear}`);
            yearBtn.onclick = (e) => {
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
            monthBtn.onclick = (e) => {
                e.stopPropagation();
                this.viewMode = 'months';
                this.render();
            };
            title.appendChild(monthBtn);
            title.appendChild(createYearBtn());
        }
        else if (this.viewMode === 'months') {
            title.appendChild(createYearBtn());
        }
        else {
            const rangeText = document.createElement('span');
            rangeText.style.fontWeight = '600';
            rangeText.textContent = `${this.yearRangeStart} - ${this.yearRangeStart + 11}`;
            title.appendChild(rangeText);
        }
        const nextBtn = this.createHeaderButton('datepicker-nav', 'next');
        nextBtn.innerHTML = '&gt;';
        nextBtn.setAttribute('aria-label', locales?.next ?? DEFAULT_LABELS.next);
        nextBtn.disabled = nextDisabled;
        nextBtn.onclick = (e) => {
            e.stopPropagation();
            this.navigate(1);
        };
        header.appendChild(prevBtn);
        header.appendChild(title);
        header.appendChild(nextBtn);
        return header;
    }
    createHeaderButton(className, focusKey) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = className;
        button.dataset.focusKey = focusKey;
        return button;
    }
    navigate(delta) {
        if (this.viewMode === 'days') {
            this.changeMonth(delta);
        }
        else if (this.viewMode === 'months') {
            this.viewYear += delta;
            this.render();
        }
        else {
            this.yearRangeStart += delta * 12;
            this.render();
        }
    }
    isRangeFullyDisabled(start, end) {
        if (this.options.max) {
            const max = new Date(this.options.max);
            max.setHours(0, 0, 0, 0);
            if (start.getTime() > max.getTime())
                return true;
        }
        if (this.options.min) {
            const min = new Date(this.options.min);
            min.setHours(0, 0, 0, 0);
            if (end.getTime() < min.getTime())
                return true;
        }
        return false;
    }
    isOutsideLimits(date) {
        const day = new Date(date);
        day.setHours(0, 0, 0, 0);
        return this.isRangeFullyDisabled(day, day);
    }
    isDateDisabled(date, marker = this.getMarker(date)) {
        return this.isOutsideLimits(date) || marker?.disabled === true;
    }
    getMarker(date) {
        return this.options.dayMarker?.(new Date(date.getFullYear(), date.getMonth(), date.getDate())) ?? null;
    }
    rangeCrossesDisabled(a, b) {
        if (!this.options.dayMarker)
            return false;
        const [from, to] = a.getTime() <= b.getTime() ? [a, b] : [b, a];
        const last = new Date(to.getFullYear(), to.getMonth(), to.getDate());
        for (const day = new Date(from.getFullYear(), from.getMonth(), from.getDate() + 1); day < last; day.setDate(day.getDate() + 1)) {
            if (this.getMarker(day)?.disabled)
                return true;
        }
        return false;
    }
    isMonthFullyDisabled(year, month) {
        const start = new Date(year, month, 1);
        const end = new Date(year, month + 1, 0);
        start.setHours(0, 0, 0, 0);
        end.setHours(0, 0, 0, 0);
        return this.isRangeFullyDisabled(start, end);
    }
    isYearFullyDisabled(year) {
        return this.isYearRangeFullyDisabled(year, year);
    }
    isYearRangeFullyDisabled(startYear, endYear) {
        const start = new Date(startYear, 0, 1);
        const end = new Date(endYear, 11, 31);
        start.setHours(0, 0, 0, 0);
        end.setHours(0, 0, 0, 0);
        return this.isRangeFullyDisabled(start, end);
    }
    createMonthGrid() {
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
            el.onclick = (e) => {
                e.stopPropagation();
                if (disabled)
                    return;
                this.viewMonth = index;
                this.viewMode = 'days';
                this.render();
            };
            grid.appendChild(el);
        });
        return grid;
    }
    createYearGrid() {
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
            el.onclick = (e) => {
                e.stopPropagation();
                if (disabled)
                    return;
                this.viewYear = year;
                this.viewMode = 'months';
                this.render();
            };
            grid.appendChild(el);
        }
        return grid;
    }
    createGrid() {
        const grid = document.createElement('div');
        grid.className = 'datepicker-grid';
        grid.setAttribute('role', 'grid');
        grid.setAttribute('aria-label', this.viewTitle());
        if (this.options.mode === 'range')
            grid.setAttribute('aria-multiselectable', 'true');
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
        const cells = [];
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
                if (selectedDay)
                    selectedDay.setHours(0, 0, 0, 0);
                if (selectedDay && date.getTime() === selectedDay.getTime()) {
                    setState(day, 'selected', true);
                    selected = true;
                }
            }
            else {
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
            if (disabled)
                button.setAttribute('aria-disabled', 'true');
            day.onclick = (e) => {
                e.stopPropagation();
                if (disabled)
                    return;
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
    createRow() {
        const row = document.createElement('div');
        row.className = 'datepicker-row';
        row.setAttribute('role', 'row');
        return row;
    }
    applyMarker(cell, marker) {
        if (!marker)
            return;
        cell.classList.add('datepicker-day--marked', ...this.classTokens(marker.className));
        if (marker.label)
            cell.title = marker.label;
    }
    dayLabel(date) {
        return this.options.locales?.dayLabel?.(new Date(date)) ?? `${date.getDate()} ${this.monthName(date.getMonth())} ${date.getFullYear()}`;
    }
    dateKey(date) {
        return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    }
    isInView(date) {
        return date !== null && date.getFullYear() === this.viewYear && date.getMonth() === this.viewMonth;
    }
    getRovingDate() {
        const dayOf = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
        if (this.isInView(this.focusedDate))
            return dayOf(this.focusedDate);
        const selected = this.options.mode === 'single' ? this.selectedDate : this.rangeStart;
        if (this.isInView(selected))
            return dayOf(selected);
        const today = dayOf(new Date());
        if (this.isInView(today) && !this.isDateDisabled(today))
            return today;
        const daysInMonth = new Date(this.viewYear, this.viewMonth + 1, 0).getDate();
        for (let i = 1; i <= daysInMonth; i++) {
            const day = new Date(this.viewYear, this.viewMonth, i);
            if (!this.isDateDisabled(day))
                return day;
        }
        return new Date(this.viewYear, this.viewMonth, 1);
    }
    focusDay(date) {
        this.focusedDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
        if (this.viewMode !== 'days' || !this.isInView(date)) {
            this.viewMode = 'days';
            this.setViewMonth(date);
            this.render();
        }
        const key = this.dateKey(date);
        for (const button of this.calendar.querySelectorAll('.datepicker-day-button')) {
            const isTarget = button.dataset.date === key;
            button.tabIndex = isTarget ? 0 : -1;
            if (isTarget)
                button.focus();
        }
    }
    handleGridKeydown = (e) => {
        const date = e.target.dataset?.date;
        if (!date)
            return;
        const [year, month, day] = date.split('-').map(Number);
        const current = new Date(year, month - 1, day);
        const addDays = (n) => new Date(current.getFullYear(), current.getMonth(), current.getDate() + n);
        const addMonths = (n) => {
            const lastDay = new Date(current.getFullYear(), current.getMonth() + n + 1, 0).getDate();
            return new Date(current.getFullYear(), current.getMonth() + n, Math.min(current.getDate(), lastDay));
        };
        const weekday = (current.getDay() - (this.options.startDay ?? 0) + 7) % 7;
        let next = null;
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
                if (!this.isDateDisabled(current))
                    this.handleDateClick(new Date(current));
                return;
            default:
                return;
        }
        e.preventDefault();
        e.stopPropagation();
        if (this.isMonthFullyDisabled(next.getFullYear(), next.getMonth()))
            return;
        this.focusDay(next);
    };
    createTimePicker() {
        this.clockListeners?.destroy();
        this.clockListeners = new ListenerGroup();
        const wrapper = document.createElement('div');
        wrapper.className = 'datepicker-clock';
        wrapper.appendChild(this.createClockHeader());
        wrapper.appendChild(this.createClockFace());
        return wrapper;
    }
    createClockHeader() {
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
    createClockSegment(mode, value, max) {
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
        const sig = { signal: this.clockListeners.signal };
        const showDial = () => {
            if (this.clockMode === mode)
                return;
            this.clockMode = mode;
            this.renderTimePicker();
        };
        segment.addEventListener('click', (e) => {
            e.stopPropagation();
            showDial();
        }, sig);
        segment.addEventListener('focus', showDial, sig);
        segment.addEventListener('keydown', (e) => this.handleSegmentKeydown(e, mode, max), sig);
        return segment;
    }
    handleSegmentKeydown(e, mode, max) {
        const current = mode === 'hours' ? this.selectedHours : this.selectedMinutes;
        const big = mode === 'hours' ? 6 : 10;
        let next;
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
        next = ((next % (max + 1)) + max + 1) % (max + 1);
        if (mode === 'hours')
            this.selectedHours = next;
        else
            this.selectedMinutes = next;
        this.clockMode = mode;
        this.applyTimeToSelection();
        this.renderTimePicker();
    }
    createClockFace() {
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
                face.appendChild(this.createClockNumber(outerValue, this.clockPosition(slot, 12, DatePicker.CLOCK_OUTER_RADIUS_PERCENT), outerValue === this.selectedHours, false));
                face.appendChild(this.createClockNumber(innerValue, this.clockPosition(slot, 12, DatePicker.CLOCK_INNER_RADIUS_PERCENT), innerValue === this.selectedHours, true));
            }
        }
        else {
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
    createClockNumber(value, position, selected, inner) {
        const number = document.createElement('div');
        number.className = 'datepicker-clock-number';
        number.classList.toggle('inner', inner);
        setState(number, 'selected', selected);
        number.style.left = `${position.x}%`;
        number.style.top = `${position.y}%`;
        number.textContent = String(value).padStart(2, '0');
        return number;
    }
    clockPosition(index, count, radiusPercent) {
        const angle = (index / count) * 2 * Math.PI - Math.PI / 2;
        const x = 50 + radiusPercent * Math.cos(angle);
        const y = 50 + radiusPercent * Math.sin(angle);
        return { x, y };
    }
    positionHand(hand, value) {
        if (this.clockMode === 'hours') {
            const slot = Math.floor(value / 2) % 12;
            const isInner = value % 2 === 1;
            hand.style.transform = `rotate(${(slot / 12) * 360}deg)`;
            hand.style.height = `${isInner ? DatePicker.CLOCK_INNER_RADIUS_PERCENT : DatePicker.CLOCK_OUTER_RADIUS_PERCENT}%`;
        }
        else {
            hand.style.transform = `rotate(${(value / 60) * 360}deg)`;
            hand.style.height = `${DatePicker.CLOCK_OUTER_RADIUS_PERCENT}%`;
        }
    }
    bindClockDrag(face, hand) {
        const sig = { signal: this.clockListeners.signal };
        let dragging = false;
        const valueFromPointer = (e) => {
            const rect = face.getBoundingClientRect();
            const dx = e.clientX - (rect.left + rect.width / 2);
            const dy = e.clientY - (rect.top + rect.height / 2);
            const angle = Math.atan2(dy, dx) + Math.PI / 2;
            const normalized = (angle / (2 * Math.PI) + 1) % 1;
            const slot = Math.round(normalized * 12) % 12;
            let value;
            if (this.clockMode === 'hours') {
                const distancePercent = (Math.sqrt(dx * dx + dy * dy) / rect.width) * 100;
                const ringThreshold = (DatePicker.CLOCK_OUTER_RADIUS_PERCENT + DatePicker.CLOCK_INNER_RADIUS_PERCENT) / 2;
                value = distancePercent > ringThreshold ? slot * 2 : slot * 2 + 1;
            }
            else {
                value = Math.round(normalized * 60) % 60;
            }
            this.positionHand(hand, value);
            return value;
        };
        face.addEventListener('pointerdown', (e) => {
            e.stopPropagation();
            face.setPointerCapture(e.pointerId);
            dragging = true;
            valueFromPointer(e);
        }, sig);
        face.addEventListener('pointermove', (e) => {
            if (!dragging)
                return;
            valueFromPointer(e);
        }, sig);
        for (const type of ['pointerup', 'pointercancel']) {
            face.addEventListener(type, (e) => {
                if (!dragging)
                    return;
                dragging = false;
                this.selectClockValue(valueFromPointer(e));
            }, sig);
        }
    }
    selectClockValue(value) {
        if (this.clockMode === 'hours') {
            this.selectedHours = value;
            this.applyTimeToSelection();
            this.clockMode = 'minutes';
        }
        else {
            this.selectedMinutes = value;
            this.applyTimeToSelection();
        }
        this.renderTimePicker();
    }
    applyTimeToSelection() {
        if (this.options.mode === 'single' && this.selectedDate) {
            this.selectedDate.setHours(this.selectedHours, this.selectedMinutes, 0, 0);
            this.updateInput(this.options.format(this.selectedDate));
            this.options.onSelect(this.selectedDate);
        }
        else if (this.options.mode === 'range') {
            if (this.rangeStart) {
                this.rangeStart.setHours(this.selectedHours, this.selectedMinutes, 0, 0);
            }
            if (this.rangeStart && this.rangeEnd) {
                const startDate = this.options.format(this.rangeStart);
                const endDate = this.options.format(this.rangeEnd);
                this.updateInput(`${startDate} - ${endDate}`);
            }
            else if (this.rangeStart) {
                this.updateInput(this.options.format(this.rangeStart) + ' - ...');
            }
            this.options.onSelect({ start: this.rangeStart, end: this.rangeEnd });
        }
    }
    changeMonth(delta) {
        this.viewMonth += delta;
        if (this.viewMonth > 11) {
            this.viewMonth = 0;
            this.viewYear++;
        }
        else if (this.viewMonth < 0) {
            this.viewMonth = 11;
            this.viewYear--;
        }
        this.render();
    }
    handleDateClick(date) {
        if (this.isDateDisabled(date))
            return;
        this.focusedDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
        if (this.options.timePicker) {
            date.setHours(this.selectedHours, this.selectedMinutes, 0, 0);
        }
        else {
            date.setHours(0, 0, 0, 0);
        }
        if (this.options.mode === 'single') {
            this.selectedDate = date;
            this.updateInput(this.options.format(this.selectedDate));
            this.options.onSelect(this.selectedDate);
            if (!this.options.timePicker) {
                this.hide();
            }
        }
        else {
            if (!this.rangeStart || this.rangeEnd || this.rangeCrossesDisabled(this.rangeStart, date)) {
                this.rangeStart = date;
                this.rangeEnd = null;
                this.updateInput(this.options.format(this.rangeStart) + ' - ...');
            }
            else {
                if (date.getTime() < this.rangeStart.getTime()) {
                    this.rangeEnd = this.rangeStart;
                    this.rangeStart = date;
                }
                else {
                    this.rangeEnd = date;
                }
                const startDate = this.options.format(this.rangeStart);
                const endDate = this.options.format(this.rangeEnd);
                if (startDate === endDate) {
                    this.updateInput(startDate);
                }
                else {
                    this.updateInput(`${startDate} - ${endDate}`);
                }
                if (!this.options.timePicker) {
                    this.hide();
                }
            }
            this.options.onSelect({ start: this.rangeStart, end: this.rangeEnd });
        }
        this.render();
    }
    updateInput(value) {
        if (this.input) {
            this.input.value = value;
        }
    }
    destroy() {
        this.hide();
        this.listeners.destroy();
        this.clockListeners?.destroy();
        this.calendar.remove();
        this.backdrop.remove();
    }
}
export { DatePicker };
