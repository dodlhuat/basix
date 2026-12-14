import { Select } from './select.js';
import { ListenerGroup } from './listeners.js';
const DEFAULT_LABELS = {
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
class Table {
    container;
    data;
    columns;
    pageSize;
    iconBasePath;
    labels;
    currentPage;
    sortColumn;
    sortDirection;
    filterText;
    tableBody;
    tableHeader;
    paginationContainer;
    listeners = new ListenerGroup();
    constructor(elementOrSelector, options = {}) {
        const element = typeof elementOrSelector === 'string' ? document.querySelector(elementOrSelector) : elementOrSelector;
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
    parseTableFromDOM() {
        const table = this.container.querySelector('table');
        if (!table)
            return;
        const thead = table.querySelector('thead');
        const tbody = table.querySelector('tbody');
        if (!thead || !tbody)
            return;
        const ths = thead.querySelectorAll('th');
        this.columns = Array.from(ths).map((th, index) => ({
            key: `col${index}`,
            label: th.textContent?.trim() || '',
            sortable: true,
        }));
        const trs = tbody.querySelectorAll('tr');
        this.data = Array.from(trs).map((tr) => {
            const row = {};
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
    init() {
        this.renderControls();
        this.renderTableStructure();
        this.render();
    }
    renderControls() {
        const controlsDiv = document.createElement('div');
        controlsDiv.className = 'table-controls';
        const searchInput = document.createElement('input');
        searchInput.type = 'search';
        searchInput.placeholder = this.labels.search;
        searchInput.setAttribute('aria-label', this.labels.searchLabel);
        searchInput.className = 'search-input';
        searchInput.addEventListener('input', (e) => {
            this.handleSearch(e.target.value);
        }, { signal: this.listeners.signal });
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
        pageSizeSelect.addEventListener('change', (e) => {
            this.handlePageSizeChange(parseInt(e.target.value, 10));
        }, { signal: this.listeners.signal });
        this.assignUniqueId(pageSizeSelect, 'page-size-select-0');
        selectGroup.appendChild(pageSizeSelect);
        controlsDiv.appendChild(selectGroup);
        this.container.appendChild(controlsDiv);
        new Select('#' + pageSizeSelect.id, { iconBasePath: this.iconBasePath });
    }
    renderTableStructure() {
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
                th.classList.add('sortable');
                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'table-sort';
                button.textContent = col.label;
                button.addEventListener('click', () => this.handleSort(col.key), { signal: this.listeners.signal });
                th.appendChild(button);
            }
            else {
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
    getFilteredAndSortedData() {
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
                if (valA == null && valB == null)
                    return 0;
                if (valA == null)
                    return 1;
                if (valB == null)
                    return -1;
                if (valA < valB)
                    return this.sortDirection === 'asc' ? -1 : 1;
                if (valA > valB)
                    return this.sortDirection === 'asc' ? 1 : -1;
                return 0;
            });
        }
        return processedData;
    }
    render() {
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
    renderBody(data) {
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
    updateHeaderSortIcons() {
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
    renderPagination(totalItems, totalPages, startIndex, endIndex) {
        this.paginationContainer.innerHTML = '';
        if (totalItems === 0)
            return;
        const info = document.createElement('div');
        info.className = 'pagination-info';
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
            if (i === this.currentPage)
                btn.setAttribute('aria-current', 'page');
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
    handleSearch(text) {
        this.filterText = text;
        this.currentPage = 1;
        this.render();
    }
    handleSort(key) {
        if (this.sortColumn === key) {
            this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
        }
        else {
            this.sortColumn = key;
            this.sortDirection = 'asc';
        }
        this.render();
    }
    handlePageSizeChange(size) {
        this.pageSize = size;
        this.currentPage = 1;
        this.render();
    }
    setPage(page) {
        this.currentPage = page;
        this.render();
    }
    assignUniqueId(element, baseId) {
        if (!element || !baseId)
            return null;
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
    setData(data) {
        this.data = data;
        this.currentPage = 1;
        this.render();
    }
    setColumns(columns) {
        this.columns = columns;
        this.container.innerHTML = '';
        this.init();
    }
    getData() {
        return this.getFilteredAndSortedData();
    }
    destroy() {
        this.listeners.destroy();
        this.container.innerHTML = '';
    }
}
export { Table };
