import { escapeHtml, escapeAttr } from './utils.js';
import { ListenerGroup } from './listeners.js';

let pickerCount = 0;

/** A single subgroup item within a GroupPicker group. */
interface SubgroupData {
    id: string;
    label: string;
}

/** A group with an optional list of subgroups for GroupPicker. */
interface GroupData {
    id: string;
    label: string;
    subgroups?: SubgroupData[];
}

/** The current selection state returned by GroupPicker. */
interface GroupPickerSelection {
    parentGroups: string[];
    subgroups: { groupId: string; subgroupId: string }[];
}

/** Configuration options for the GroupPicker component. */
interface GroupPickerOptions {
    onSelectionChange?: (selection: GroupPickerSelection) => void;
    searchPlaceholder?: string;
    selectAllLabel?: string;
    deselectLabel?: string;
    emptyLabel?: string;
    selectionPlaceholder?: string;
    iconBasePath?: string;
    /** Name of a selection chip's remove button. Default `(label) => \`${label} entfernen\``. */
    removeLabel?: (label: string) => string;
}

/** Searchable picker for selecting groups and their subgroups. */
class GroupPicker {
    private container: HTMLElement;
    private data: GroupData[];
    private options: Required<GroupPickerOptions>;
    private listeners = new ListenerGroup();

    private selectedParents: Set<string> = new Set();
    private selectedSubs: Map<string, Set<string>> = new Map();
    private expandedGroups: Set<string> = new Set();
    private searchQuery = '';

    private searchInput!: HTMLInputElement;
    private listEl!: HTMLElement;
    private selectionEl!: HTMLElement;
    private readonly id = `group-picker-${++pickerCount}`;

    public constructor(selector: string | HTMLElement, data: GroupData[], options: GroupPickerOptions = {}) {
        const el = typeof selector === 'string' ? document.querySelector<HTMLElement>(selector) : selector;

        if (!el) throw new Error(`GroupPicker: Element not found for "${selector}"`);

        this.container = el;
        this.data = data;

        this.options = {
            onSelectionChange: options.onSelectionChange ?? (() => {}),
            searchPlaceholder: options.searchPlaceholder ?? 'Gruppen durchsuchen...',
            selectAllLabel: options.selectAllLabel ?? 'Alle',
            deselectLabel: options.deselectLabel ?? 'Abwählen',
            emptyLabel: options.emptyLabel ?? 'Keine Ergebnisse',
            selectionPlaceholder: options.selectionPlaceholder ?? 'Noch keine Auswahl getroffen',
            iconBasePath: options.iconBasePath ?? 'svg-icons/',
            removeLabel: options.removeLabel ?? ((label) => `${label} entfernen`),
        };

        this.init();
    }

    private init(): void {
        this.container.classList.add('group-picker');
        this.render();
        this.attachEvents();
    }

    private render(): void {
        this.container.innerHTML = '';

        this.selectionEl = document.createElement('div');
        this.selectionEl.className = 'chips group-picker__selection';
        this.selectionEl.dataset.placeholder = this.options.selectionPlaceholder;

        const searchWrap = document.createElement('div');
        searchWrap.className = 'group-picker__search';
        searchWrap.innerHTML = `
            <svg class="icon-svg group-picker__search-icon" aria-hidden="true"><use href="${escapeAttr(this.options.iconBasePath)}icons.svg#search"/></svg>
            <input type="text" />
        `;
        this.searchInput = searchWrap.querySelector('input')!;
        this.searchInput.type = 'search';
        this.searchInput.placeholder = this.options.searchPlaceholder;
        this.searchInput.setAttribute('aria-label', this.options.searchPlaceholder);
        this.searchInput.setAttribute('aria-controls', `${this.id}-list`);

        this.listEl = document.createElement('div');
        this.listEl.className = 'group-picker__list';
        this.listEl.id = `${this.id}-list`;

        this.container.append(this.selectionEl, searchWrap, this.listEl);
        this.renderGroups();
        this.renderSelection();
    }

    private renderGroups(): void {
        this.listEl.innerHTML = '';
        const query = this.searchQuery.toLowerCase().trim();
        let visibleCount = 0;

        for (const group of this.data) {
            const subs = group.subgroups ?? [];
            const groupMatches = group.label.toLowerCase().includes(query);
            const matchingSubs = subs.filter((s) => s.label.toLowerCase().includes(query));

            if (!groupMatches && matchingSubs.length === 0 && query) continue;

            visibleCount++;
            const groupEl = this.createGroupElement(group, query, groupMatches, matchingSubs);
            this.listEl.appendChild(groupEl);
        }

        if (visibleCount === 0) {
            const empty = document.createElement('div');
            empty.className = 'group-picker__empty';
            empty.setAttribute('role', 'status');
            empty.innerHTML = `
                <svg class="icon-svg" aria-hidden="true"><use href="${escapeAttr(this.options.iconBasePath)}icons.svg#search"/></svg>
                <span>${escapeHtml(this.options.emptyLabel)}</span>
            `;
            this.listEl.appendChild(empty);
        }
    }

    private createGroupElement(group: GroupData, query: string, groupMatches: boolean, matchingSubs: SubgroupData[]): HTMLElement {
        const subs = group.subgroups ?? [];
        const hasChildren = subs.length > 0;

        const el = document.createElement('div');
        el.className = 'group-picker__group';
        el.dataset.groupId = group.id;
        if (!hasChildren) el.classList.add('is-leaf');

        const isExpanded = hasChildren && (this.expandedGroups.has(group.id) || (query.length > 0 && matchingSubs.length > 0));
        const isParentSelected = this.selectedParents.has(group.id);

        if (isExpanded) el.classList.add('is-expanded');
        if (isParentSelected) el.classList.add('is-selected');

        // Header row. Leaf groups: the whole header is a toggle button. Groups with subgroups: a disclosure
        // button (chevron, label, count) next to the select-all button; buttons cannot nest.
        const header = document.createElement(hasChildren ? 'div' : 'button');
        header.className = 'group-picker__group-header';

        const label = document.createElement('span');
        label.className = 'group-picker__group-label';
        label.id = `${this.id}-label-${this.data.indexOf(group)}`;
        label.innerHTML = query && groupMatches ? this.highlightText(group.label, query) : escapeHtml(group.label);

        if (hasChildren) {
            const chevron = document.createElement('span');
            chevron.className = 'group-picker__chevron';
            chevron.setAttribute('aria-hidden', 'true');
            chevron.innerHTML = `<svg class="icon-svg" aria-hidden="true"><use href="${escapeAttr(this.options.iconBasePath)}icons.svg#chevron_right"/></svg>`;

            const count = document.createElement('span');
            count.className = 'badge badge-sm';
            count.textContent = `${subs.length}`;

            const actionBtn = document.createElement('button');
            actionBtn.type = 'button';
            actionBtn.className = 'group-picker__group-action';
            actionBtn.dataset.focusKey = `action:${group.id}`;
            actionBtn.setAttribute('aria-describedby', label.id);
            if (isParentSelected) {
                actionBtn.classList.add('button-primary');
                actionBtn.textContent = this.options.deselectLabel;
            } else {
                actionBtn.textContent = this.options.selectAllLabel;
            }

            actionBtn.addEventListener(
                'click',
                (e) => {
                    e.stopPropagation();
                    this.toggleParentGroup(group.id);
                },
                { signal: this.listeners.signal },
            );

            const subsId = `${this.id}-subs-${this.data.indexOf(group)}`;
            const toggleBtn = document.createElement('button');
            toggleBtn.type = 'button';
            toggleBtn.className = 'group-picker__group-toggle';
            toggleBtn.dataset.focusKey = `toggle:${group.id}`;
            toggleBtn.setAttribute('aria-expanded', String(isExpanded));
            toggleBtn.setAttribute('aria-controls', subsId);
            count.setAttribute('aria-hidden', 'true');
            toggleBtn.append(chevron, label, count);

            header.append(toggleBtn, actionBtn);

            header.addEventListener(
                'click',
                () => {
                    this.toggleExpand(group.id);
                },
                { signal: this.listeners.signal },
            );

            const subsContainer = document.createElement('div');
            subsContainer.className = 'group-picker__subgroups';
            subsContainer.id = subsId;
            subsContainer.setAttribute('role', 'group');
            subsContainer.setAttribute('aria-labelledby', label.id);
            // Collapsed subgroups only shrink to height 0; inert keeps them out of the Tab order.
            subsContainer.inert = !isExpanded;

            const subsList = document.createElement('div');
            subsList.className = 'chips group-picker__subgroup-list';

            const displaySubs = query && !groupMatches ? matchingSubs : subs;

            for (const sub of displaySubs) {
                const subEl = document.createElement('button');
                subEl.type = 'button';
                subEl.className = 'chip clickable group-picker__subgroup';
                subEl.dataset.subId = sub.id;
                subEl.dataset.focusKey = `sub:${group.id}:${sub.id}`;
                subEl.innerHTML = query ? this.highlightText(sub.label, query) : escapeHtml(sub.label);

                const isSubSelected = this.selectedSubs.get(group.id)?.has(sub.id) ?? false;
                if (isSubSelected) subEl.classList.add('is-selected');
                // A selected parent includes every subgroup: shown as pressed and not changeable on its own.
                subEl.setAttribute('aria-pressed', String(isSubSelected || isParentSelected));
                if (isParentSelected) {
                    subEl.classList.add('is-disabled');
                    subEl.disabled = true;
                }

                subEl.addEventListener(
                    'click',
                    (e) => {
                        e.stopPropagation();
                        if (!isParentSelected) {
                            this.toggleSubgroup(group.id, sub.id);
                        }
                    },
                    { signal: this.listeners.signal },
                );

                subsList.appendChild(subEl);
            }

            subsContainer.appendChild(subsList);
            el.append(header, subsContainer);

            if (isExpanded) {
                requestAnimationFrame(() => {
                    subsContainer.style.height = `${subsContainer.scrollHeight}px`;
                    subsContainer.addEventListener(
                        'transitionend',
                        () => {
                            subsContainer.style.height = 'auto';
                        },
                        { once: true },
                    );
                });
            }
        } else {
            const checkEl = document.createElement('span');
            checkEl.className = 'group-picker__leaf-check';
            checkEl.setAttribute('aria-hidden', 'true');
            checkEl.innerHTML = `<svg class="icon-svg" aria-hidden="true"><use href="${escapeAttr(this.options.iconBasePath)}icons.svg#check"/></svg>`;

            header.append(label, checkEl);
            (header as HTMLButtonElement).type = 'button';
            header.dataset.focusKey = `leaf:${group.id}`;
            header.setAttribute('aria-pressed', String(isParentSelected));

            header.addEventListener(
                'click',
                () => {
                    this.toggleParentGroup(group.id);
                },
                { signal: this.listeners.signal },
            );

            el.appendChild(header);
        }

        return el;
    }

    private renderSelection(): void {
        this.selectionEl.innerHTML = '';

        for (const groupId of this.selectedParents) {
            const group = this.data.find((g) => g.id === groupId);
            if (!group) continue;
            this.selectionEl.appendChild(this.createChip(group.label, true, () => this.toggleParentGroup(groupId)));
        }

        for (const [groupId, subs] of this.selectedSubs) {
            const group = this.data.find((g) => g.id === groupId);
            if (!group) continue;
            for (const subId of subs) {
                const sub = group.subgroups?.find((s) => s.id === subId);
                if (!sub) continue;
                this.selectionEl.appendChild(this.createChip(sub.label, false, () => this.toggleSubgroup(groupId, subId)));
            }
        }
    }

    private createChip(label: string, isParent: boolean, onRemove: () => void): HTMLElement {
        const chip = document.createElement('span');
        chip.className = isParent ? 'chip closeable group-picker__chip--parent' : 'chip closeable';

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.dataset.focusKey = `remove:${label}`;
        btn.setAttribute('aria-label', this.options.removeLabel(label));
        btn.innerHTML = `<svg class="icon-svg" aria-hidden="true"><use href="${escapeAttr(this.options.iconBasePath)}icons.svg#close"/></svg>`;
        btn.addEventListener(
            'click',
            (e) => {
                e.stopPropagation();
                onRemove();
            },
            { signal: this.listeners.signal },
        );

        chip.append(document.createTextNode(label), btn);
        return chip;
    }

    private toggleParentGroup(groupId: string): void {
        if (this.selectedParents.has(groupId)) {
            this.selectedParents.delete(groupId);
        } else {
            this.selectedParents.add(groupId);
            this.selectedSubs.delete(groupId);
        }
        this.refresh();
        this.emitChange();
    }

    private toggleSubgroup(groupId: string, subId: string): void {
        if (!this.selectedSubs.has(groupId)) {
            this.selectedSubs.set(groupId, new Set());
        }
        const subs = this.selectedSubs.get(groupId)!;

        if (subs.has(subId)) {
            subs.delete(subId);
            if (subs.size === 0) this.selectedSubs.delete(groupId);
        } else {
            subs.add(subId);
        }

        const group = this.data.find((g) => g.id === groupId);
        if (group && subs.size === (group.subgroups ?? []).length) {
            this.selectedSubs.delete(groupId);
            this.selectedParents.add(groupId);
        }

        this.refresh();
        this.emitChange();
    }

    private toggleExpand(groupId: string): void {
        const groupEl = Array.from(this.listEl.querySelectorAll<HTMLElement>('[data-group-id]')).find((el) => el.dataset.groupId === groupId) ?? null;
        const subsEl = groupEl?.querySelector('.group-picker__subgroups') as HTMLElement | null;

        const toggleBtn = groupEl?.querySelector<HTMLElement>('.group-picker__group-toggle');

        if (this.expandedGroups.has(groupId)) {
            this.expandedGroups.delete(groupId);
            groupEl?.classList.remove('is-expanded');
            toggleBtn?.setAttribute('aria-expanded', 'false');
            if (subsEl) subsEl.inert = true;
            if (subsEl) {
                subsEl.style.height = `${subsEl.scrollHeight}px`;
                requestAnimationFrame(() => {
                    subsEl.style.height = '0';
                });
            }
        } else {
            this.expandedGroups.add(groupId);
            groupEl?.classList.add('is-expanded');
            toggleBtn?.setAttribute('aria-expanded', 'true');
            if (subsEl) subsEl.inert = false;
            if (subsEl) {
                subsEl.style.height = `${subsEl.scrollHeight}px`;
                subsEl.addEventListener(
                    'transitionend',
                    () => {
                        if (this.expandedGroups.has(groupId)) {
                            subsEl.style.height = 'auto';
                        }
                    },
                    { once: true },
                );
            }
        }
    }

    // Re-rendering replaces the buttons; focus goes back to the same control (or the search field).
    private refresh(): void {
        const active = document.activeElement as HTMLElement | null;
        const focusKey = active && this.container.contains(active) ? active.dataset.focusKey : undefined;

        this.renderGroups();
        this.renderSelection();

        if (focusKey === undefined) return;
        const next = Array.from(this.container.querySelectorAll<HTMLElement>('[data-focus-key]')).find(
            (el) => el.dataset.focusKey === focusKey && !(el as HTMLButtonElement).disabled,
        );
        (next ?? this.searchInput).focus();
    }

    private attachEvents(): void {
        let debounceTimer: ReturnType<typeof setTimeout>;
        this.searchInput.addEventListener(
            'input',
            () => {
                clearTimeout(debounceTimer);
                debounceTimer = setTimeout(() => {
                    this.searchQuery = this.searchInput.value;
                    this.renderGroups();
                }, 120);
            },
            { signal: this.listeners.signal },
        );
    }

    private emitChange(): void {
        const selection = this.getSelection();
        this.options.onSelectionChange(selection);
        this.container.dispatchEvent(
            new CustomEvent('group-picker-change', {
                detail: selection,
                bubbles: true,
            }),
        );
    }

    private highlightText(text: string, query: string): string {
        const safeText = escapeHtml(text);
        if (!query) return safeText;
        const escapedQuery = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const regex = new RegExp(`(${escapedQuery})`, 'gi');
        return safeText.replace(regex, '<mark>$1</mark>');
    }

    public getSelection(): GroupPickerSelection {
        const parentGroups = [...this.selectedParents];
        const subgroups: { groupId: string; subgroupId: string }[] = [];
        for (const [groupId, subs] of this.selectedSubs) {
            for (const subId of subs) {
                subgroups.push({ groupId, subgroupId: subId });
            }
        }
        return { parentGroups, subgroups };
    }

    public clearSelection(): void {
        this.selectedParents.clear();
        this.selectedSubs.clear();
        this.refresh();
        this.emitChange();
    }

    public setSelection(selection: GroupPickerSelection): void {
        this.selectedParents = new Set(selection.parentGroups);
        this.selectedSubs.clear();
        for (const { groupId, subgroupId } of selection.subgroups) {
            if (!this.selectedSubs.has(groupId)) {
                this.selectedSubs.set(groupId, new Set());
            }
            this.selectedSubs.get(groupId)!.add(subgroupId);
        }
        this.refresh();
        this.emitChange();
    }

    public expandAll(): void {
        this.data.forEach((g) => this.expandedGroups.add(g.id));
        this.renderGroups();
    }

    public collapseAll(): void {
        this.expandedGroups.clear();
        this.renderGroups();
    }

    public destroy(): void {
        this.listeners.destroy();
        this.container.innerHTML = '';
        this.container.classList.remove('group-picker');
    }
}

export { GroupPicker };
export type { GroupData, SubgroupData, GroupPickerSelection, GroupPickerOptions };
