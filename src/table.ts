import { Select } from './select.js';
import { ListenerGroup } from './listeners.js';

/** Descriptor for a single table column. */
interface TableColumn {
    key: string;
    label: string;
    sortable?: boolean;
}

/** A single data row, keyed by column key. */
interface TableRow {
    [key: string]: string | number | boolean;
}

/** Built-in texts, for translation. */
interface TableLabels {
    /** Placeholder of the search field. Default `'Search...'`. */
    search: string;
    /** Accessible name of the search field. Default `'Search table'`. */
    searchLabel: string;
    /** Label of the page-size select. Default `'Page Size'`. */
    pageSize: string;
    /** Text of a page-size option. Default `(size) => \`${size} per page\``. */
    perPage: (size: number) => string;
    /** Shown when no row matches. Default `'No results found'`. */
    noResults: string;
    /** Result summary under the table. Default `(from, to, total) => \`Showing ${from} to ${to} of ${total} entries\``. */
    info: (from: number, to: number, total: number) => string;
    /** Accessible name of the pagination landmark. Default `'Pagination'`. */
    pagination: string;
    /** Default `'Previous'`. */
    previous: string;
    /** Default `'Next'`. */
    next: string;
    /** Accessible name of a page button. Default `(page) => \`Page ${page}\``. */
    page: (page: number) => string;
}

/** Configuration options for a Table instance. */
interface TableOptions {
    data?: TableRow[];
    columns?: TableColumn[];
    pageSize?: number;
    /** Folder that holds `icons.svg`, relative to the page; passed to the page-size Select. Default `'svg-icons/'`. */
    iconBasePath?: string;
    /** Built-in texts, for translation; missing entries keep their English default. */
    labels?: Partial<TableLabels>;
}

type SortDirection = 'asc' | 'desc';

const DEFAULT_LABELS: TableLabels = {
    search: 'Search...',
    searchLabel: 'Search table',
    pageSize: 'Page Size',
    perPage: (size) => `${size} per page`,
    noResults: 'No results found',
    info: (from, to, total) => `Showing ${from} to ${to} of ${total} entries`,
    pagination: 'Pagination',
    previous: 'Previous',
    next: 'Next',
    page: (page) => `Page ${page}`,
};

/** Dynamic data table with sorting, filtering, and pagination. */
class Table {
    private container: HTMLElement;
    private data: TableRow[];
    private columns: TableColumn[];
    private pageSize: number;
    private readonly iconBasePath: string;
    private readonly labels: TableLabels;
    private currentPage: number;
    private sortColumn: string | null;
    private sortDirection: SortDirection;
    private filterText: string;
    private tableBody!: HTMLTableSectionElement;
    private tableHeader!: HTMLTableSectionElement;
    private paginationContainer!: HTMLElement;
    private listeners = new ListenerGroup();

    public constructor(elementOrSelector: string | HTMLElement, options: TableOptions = {}) {
        const element = typeof elementOrSelector === 'string' ? document.querySelector<HTMLElement>(elementOrSelector) : elementOrSelector;

        if (!element) {
            throw new Error(`Table: Element not found for selector "${elementOrSelector}"`);
        }

        this.container = element;
        this.data = options.data ?? [];
        this.columns = options.columns ?? [];
        this.pageSize = options.pageSize ?? 10;
        this.iconBasePath = options.iconBasePath ?? 'svg-icons/';
        this.labels = { ...DEFAULT_LABELS, ...options.labels };
        this.currentPage = 1;
        this.sortColumn = null;
        this.sortDirection = 'asc';
        this.filterText = '';

        if (this.data.length === 0 && this.container.querySelector('table')) {
            this.parseTableFromDOM();
        }

        this.init();
    }

    private parseTableFromDOM(): void {
        const table = this.container.querySelector('table');
        if (!table) return;

        const thead = table.querySelector('thead');
        const tbody = table.querySelector('tbody');

        if (!thead || !tbody) return;

        const ths = thead.querySelectorAll('th');
        this.columns = Array.from(ths).map((th, index) => ({
            key: `col${index}`,
            label: th.textContent?.trim() || '',
            sortable: true,
        }));

        const trs = tbody.querySelectorAll('tr');
        this.data = Array.from(trs).map((tr) => {
            const row: TableRow = {};
            const tds = tr.querySelectorAll('td');

            tds.forEach((td, index) => {
                if (this.columns[index]) {
                    row[this.columns[index].key] = td.textContent?.trim() || '';
                }
            });

            return row;
        });

        this.container.innerHTML = '';
    }

    private init(): void {
        this.renderControls();
        this.renderTableStructure();
        this.render();
    }

    private renderControls(): void {
        const controlsDiv = document.createElement('div');
        controlsDiv.className = 'table-controls';

        const searchInput = document.createElement('input');
        searchInput.type = 'search';
        searchInput.placeholder = this.labels.search;
        searchInput.setAttribute('aria-label', this.labels.searchLabel);
        searchInput.className = 'search-input';
        searchInput.addEventListener(
            'input',
            (e) => {
                this.handleSearch((e.target as HTMLInputElement).value);
            },
            { signal: this.listeners.signal },
        );
        controlsDiv.appendChild(searchInput);

        const selectGroup = document.createElement('div');
        selectGroup.className = 'select-group';

        const label = document.createElement('label');
        label.textContent = this.labels.pageSize;
        selectGroup.appendChild(label);

        const pageSizeSelect = document.createElement('select');
        pageSizeSelect.className = 'page-size-select';

        [5, 10, 20, 50].forEach((size) => {
            const option = document.createElement('option');
            option.value = String(size);
            option.textContent = this.labels.perPage(size);
            option.selected = size === this.pageSize;
            pageSizeSelect.appendChild(option);
        });

        pageSizeSelect.addEventListener(
            'change',
            (e) => {
                this.handlePageSizeChange(parseInt((e.target as HTMLSelectElement).value, 10));
            },
            { signal: this.listeners.signal },
        );

        this.assignUniqueId(pageSizeSelect, 'page-size-select-0');
        selectGroup.appendChild(pageSizeSelect);
        controlsDiv.appendChild(selectGroup);

        this.container.appendChild(controlsDiv);
        new Select('#' + pageSizeSelect.id, { iconBasePath: this.iconBasePath });
    }

    private renderTableStructure(): void {
        const wrapper = document.createElement('div');
        wrapper.className = 'table-wrapper';

        const table = document.createElement('table');
        const thead = document.createElement('thead');
        const tbody = document.createElement('tbody');

        const tr = document.createElement('tr');
        this.columns.forEach((col) => {
            const th = document.createElement('th');
            th.scope = 'col';
            th.dataset.key = col.key;

            if (col.sortable !== false) {
                // A real button makes sorting reachable by keyboard; the sort state lives in aria-sort on the th.
                th.classList.add('sortable');
                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'table-sort';
                button.textContent = col.label;
                button.addEventListener('click', () => this.handleSort(col.key), { signal: this.listeners.signal });
                th.appendChild(button);
            } else {
                th.textContent = col.label;
            }

            tr.appendChild(th);
        });
        thead.appendChild(tr);

        table.appendChild(thead);
        table.appendChild(tbody);
        wrapper.appendChild(table);
        this.container.appendChild(wrapper);

        const paginationDiv = document.createElement('nav');
        paginationDiv.className = 'pagination';
        paginationDiv.setAttribute('aria-label', this.labels.pagination);
        this.container.appendChild(paginationDiv);

        this.tableBody = tbody;
        this.tableHeader = thead;
        this.paginationContainer = paginationDiv;
    }

    private getFilteredAndSortedData(): TableRow[] {
        let processedData = [...this.data];

        if (this.filterText) {
            const lowerFilter = this.filterText.toLowerCase();
            processedData = processedData.filter((row) => {
                return this.columns.some((col) => {
                    const val = String(row[col.key] ?? '').toLowerCase();
                    return val.includes(lowerFilter);
                });
            });
        }

        if (this.sortColumn) {
            const col = this.sortColumn;
            processedData.sort((a, b) => {
                const valA = a[col];
                const valB = b[col];

                if (valA == null && valB == null) return 0;
                if (valA == null) return 1;
                if (valB == null) return -1;

                if (valA < valB) return this.sortDirection === 'asc' ? -1 : 1;
                if (valA > valB) return this.sortDirection === 'asc' ? 1 : -1;
                return 0;
            });
        }

        return processedData;
    }

    private render(): void {
        const processedData = this.getFilteredAndSortedData();
        const totalItems = processedData.length;
        const totalPages = Math.ceil(totalItems / this.pageSize);

        if (this.currentPage > totalPages && totalPages > 0) {
            this.currentPage = totalPages;
        }
        if (this.currentPage < 1 && totalPages > 0) {
            this.currentPage = 1;
        }

        const startIndex = (this.currentPage - 1) * this.pageSize;
        const endIndex = Math.min(startIndex + this.pageSize, totalItems);
        const pageData = processedData.slice(startIndex, endIndex);

        this.renderBody(pageData);
        this.renderPagination(totalItems, totalPages, startIndex, endIndex);
        this.updateHeaderSortIcons();
    }

    private renderBody(data: TableRow[]): void {
        this.tableBody.innerHTML = '';

        if (data.length === 0) {
            const tr = document.createElement('tr');
            const td = document.createElement('td');
            td.colSpan = this.columns.length;
            td.textContent = this.labels.noResults;
            td.style.textAlign = 'center';
            tr.appendChild(td);
            this.tableBody.appendChild(tr);
            return;
        }

        data.forEach((row) => {
            const tr = document.createElement('tr');
            this.columns.forEach((col) => {
                const td = document.createElement('td');
                td.textContent = String(row[col.key] ?? '');
                td.setAttribute('data-label', col.label);
                tr.appendChild(td);
            });
            this.tableBody.appendChild(tr);
        });
    }

    private updateHeaderSortIcons(): void {
        const ths = this.tableHeader.querySelectorAll('th');
        ths.forEach((th) => {
            th.classList.remove('sort-asc', 'sort-desc');
            th.removeAttribute('aria-sort');
            if (th.dataset.key === this.sortColumn) {
                th.classList.add(this.sortDirection === 'asc' ? 'sort-asc' : 'sort-desc');
                th.setAttribute('aria-sort', this.sortDirection === 'asc' ? 'ascending' : 'descending');
            }
        });
    }

    private renderPagination(totalItems: number, totalPages: number, startIndex: number, endIndex: number): void {
        this.paginationContainer.innerHTML = '';

        if (totalItems === 0) return;

        const info = document.createElement('div');
        info.className = 'pagination-info';
        // Announces the new result count after searching, sorting or paging.
        info.setAttribute('role', 'status');
        info.textContent = this.labels.info(startIndex + 1, endIndex, totalItems);
        this.paginationContainer.appendChild(info);

        const buttonsDiv = document.createElement('div');
        buttonsDiv.className = 'pagination-buttons';

        const sig = { signal: this.listeners.signal };

        const prevBtn = document.createElement('button');
        prevBtn.type = 'button';
        prevBtn.className = 'page-btn';
        prevBtn.textContent = this.labels.previous;
        prevBtn.disabled = this.currentPage === 1;
        prevBtn.addEventListener('click', () => this.setPage(this.currentPage - 1), sig);
        buttonsDiv.appendChild(prevBtn);

        let startPage = Math.max(1, this.currentPage - 2);
        const endPage = Math.min(totalPages, startPage + 4);

        if (endPage - startPage < 4) {
            startPage = Math.max(1, endPage - 4);
        }

        for (let i = startPage; i <= endPage; i++) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `page-btn${i === this.currentPage ? ' is-active active' : ''}`;
            btn.textContent = String(i);
            btn.setAttribute('aria-label', this.labels.page(i));
            if (i === this.currentPage) btn.setAttribute('aria-current', 'page');
            btn.addEventListener('click', () => this.setPage(i), sig);
            buttonsDiv.appendChild(btn);
        }

        const nextBtn = document.createElement('button');
        nextBtn.type = 'button';
        nextBtn.className = 'page-btn';
        nextBtn.textContent = this.labels.next;
        nextBtn.disabled = this.currentPage === totalPages;
        nextBtn.addEventListener('click', () => this.setPage(this.currentPage + 1), sig);
        buttonsDiv.appendChild(nextBtn);

        this.paginationContainer.appendChild(buttonsDiv);
    }

    private handleSearch(text: string): void {
        this.filterText = text;
        this.currentPage = 1;
        this.render();
    }

    private handleSort(key: string): void {
        if (this.sortColumn === key) {
            this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
        } else {
            this.sortColumn = key;
            this.sortDirection = 'asc';
        }
        this.render();
    }

    private handlePageSizeChange(size: number): void {
        this.pageSize = size;
        this.currentPage = 1;
        this.render();
    }

    private setPage(page: number): void {
        this.currentPage = page;
        this.render();
    }

    private assignUniqueId(element: HTMLElement, baseId: string): string | null {
        if (!element || !baseId) return null;

        let id = baseId;
        let counter = 1;

        const match = baseId.match(/^(.*?)(\d+)$/);
        if (match) {
            id = match[1];
            counter = parseInt(match[2], 10);
        }

        let uniqueId = baseId;

        while (document.getElementById(uniqueId)) {
            counter++;
            uniqueId = `${id}${counter}`;
        }

        element.id = uniqueId;
        return uniqueId;
    }

    public setData(data: TableRow[]): void {
        this.data = data;
        this.currentPage = 1;
        this.render();
    }

    public setColumns(columns: TableColumn[]): void {
        this.columns = columns;
        this.container.innerHTML = '';
        this.init();
    }

    public getData(): TableRow[] {
        return this.getFilteredAndSortedData();
    }

    public destroy(): void {
        this.listeners.destroy();
        this.container.innerHTML = '';
    }
}

export { Table, type TableRow, type TableColumn, type TableOptions, type TableLabels };
