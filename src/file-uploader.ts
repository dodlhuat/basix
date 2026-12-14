import { escapeAttr, escapeHtml } from './utils.js';
import { ListenerGroup } from './listeners.js';
import { announce } from './a11y.js';

/** Internal record pairing a File with its rendered list item element. */
interface FileData {
    file: File;
    element: HTMLDivElement;
}

/** Event detail payload for the `upload-completed` custom event. */
interface UploadCompletedDetail {
    fileCount: number;
    files: File[];
    results: PromiseSettledResult<unknown>[];
}

/** Event detail payload for the `file-validation-error` custom event. */
interface FileValidationErrorDetail {
    file: File;
    reason: 'size' | 'type';
}

/** Built-in texts, for translation. */
interface FileUploaderLabels {
    /** Upload button with files queued. Default `(count) => \`Upload ${count} File(s)\``. */
    upload: (count: number) => string;
    /** Upload button with no files. Default `'Upload Files'`. */
    uploadEmpty: string;
    /** Upload button while uploading. Default `'Uploading...'`. */
    uploading: string;
    /** Upload button when all uploads are done. Default `'Upload Complete'`. */
    uploadComplete: string;
    /** Status of a queued file. Default `'Waiting...'`. */
    waiting: string;
    /** Default `'Completed'`. */
    completed: string;
    /** Default `'Failed'`. */
    failed: string;
    /** Default `'Network Error'`. */
    networkError: string;
    /** Default `'Cancelled'`. */
    cancelled: string;
    /** Accessible name of a file's remove button. Default `(name) => \`Remove ${name}\``. */
    remove: (fileName: string) => string;
    /** Accessible name of a file's progress bar. Default `(name) => \`Upload ${name}\``. */
    progress: (fileName: string) => string;
    /** Size units, smallest first. Default `['Bytes', 'KB', 'MB', 'GB', 'TB']`. */
    sizeUnits: [string, string, string, string, string];
}

/** Configuration options for the FileUploader. */
interface FileUploaderConfig {
    uploadUrl?: string;
    maxFileSize?: number;
    allowedTypes?: string[];
    /** Built-in texts, for translation; missing entries keep their English default. */
    labels?: Partial<FileUploaderLabels>;
}

const DEFAULT_LABELS: FileUploaderLabels = {
    upload: (count) => `Upload ${count} File${count === 1 ? '' : 's'}`,
    uploadEmpty: 'Upload Files',
    uploading: 'Uploading...',
    uploadComplete: 'Upload Complete',
    waiting: 'Waiting...',
    completed: 'Completed',
    failed: 'Failed',
    networkError: 'Network Error',
    cancelled: 'Cancelled',
    remove: (fileName) => `Remove ${fileName}`,
    progress: (fileName) => `Upload ${fileName}`,
    sizeUnits: ['Bytes', 'KB', 'MB', 'GB', 'TB'],
};

/** Drag-and-drop file uploader with progress tracking and XHR-based uploads. */
class FileUploader {
    private container: HTMLElement;
    private dropZone: HTMLElement;
    private fileInput: HTMLInputElement;
    private fileList: HTMLElement;
    private uploadBtn: HTMLButtonElement;
    private files: Map<string, FileData> = new Map();
    private uploadUrl: string;
    private maxFileSize?: number;
    private allowedTypes?: string[];
    private readonly labels: FileUploaderLabels;
    private xhrAborts: Map<string, () => void> = new Map();
    private listeners = new ListenerGroup();
    private addedDropZoneRole = false;

    public constructor(elementOrSelector: string | HTMLElement, config: FileUploaderConfig = {}) {
        const container = typeof elementOrSelector === 'string' ? document.querySelector<HTMLElement>(elementOrSelector) : elementOrSelector;

        if (!container) {
            throw new Error(`FileUploader: Element not found for selector "${elementOrSelector}"`);
        }

        this.container = container;
        this.container.classList.add('file-uploader');

        const dropZone = container.querySelector<HTMLElement>('.drop-zone');
        const fileInput = container.querySelector<HTMLInputElement>('.file-input');
        const fileList = container.querySelector<HTMLElement>('.file-list');
        const uploadBtn = container.querySelector<HTMLButtonElement>('.upload-btn');

        if (!dropZone || !fileInput || !fileList || !uploadBtn) {
            throw new Error('Required elements not found in container');
        }

        this.dropZone = dropZone;
        this.fileInput = fileInput;
        this.fileList = fileList;
        this.uploadBtn = uploadBtn;

        this.uploadUrl = config.uploadUrl ?? 'https://httpbin.org/post';
        this.maxFileSize = config.maxFileSize;
        this.allowedTypes = config.allowedTypes;
        this.labels = { ...DEFAULT_LABELS, ...config.labels };

        // The drop zone is usually a div; make it a keyboard-operable button that opens the file dialog.
        if (this.dropZone.tagName !== 'BUTTON') {
            this.addedDropZoneRole = !this.dropZone.hasAttribute('role');
            if (this.addedDropZoneRole) this.dropZone.setAttribute('role', 'button');
            if (!this.dropZone.hasAttribute('tabindex')) this.dropZone.tabIndex = 0;
        }

        this.setupEventListeners();
    }

    private fileKey(file: File): string {
        return `${file.name}-${file.size}-${file.lastModified}`;
    }

    private setupEventListeners(): void {
        const sig = { signal: this.listeners.signal };
        const prevent = (e: Event) => {
            e.preventDefault();
            e.stopPropagation();
        };

        for (const event of ['dragenter', 'dragover', 'dragleave', 'drop'] as const) {
            this.dropZone.addEventListener(event, prevent, sig);
        }
        for (const event of ['dragenter', 'dragover'] as const) {
            this.dropZone.addEventListener(event, () => this.dropZone.classList.add('drag-over'), sig);
        }
        for (const event of ['dragleave', 'drop'] as const) {
            this.dropZone.addEventListener(event, () => this.dropZone.classList.remove('drag-over'), sig);
        }

        this.dropZone.addEventListener(
            'drop',
            (e: DragEvent) => {
                const droppedFiles = e.dataTransfer?.files;
                if (droppedFiles) this.handleFiles(droppedFiles);
            },
            sig,
        );

        this.dropZone.addEventListener('click', () => this.fileInput.click(), sig);
        this.dropZone.addEventListener(
            'keydown',
            (e: KeyboardEvent) => {
                if (e.target !== this.dropZone || (e.key !== 'Enter' && e.key !== ' ')) return;
                e.preventDefault();
                this.fileInput.click();
            },
            sig,
        );

        this.fileInput.addEventListener(
            'change',
            (e: Event) => {
                const target = e.target as HTMLInputElement;
                if (target.files) {
                    this.handleFiles(target.files);
                    target.value = '';
                }
            },
            sig,
        );

        this.uploadBtn.addEventListener(
            'click',
            async () => {
                if (this.files.size === 0) return;

                this.uploadBtn.disabled = true;
                this.uploadBtn.textContent = this.labels.uploading;

                const uploadPromises = Array.from(this.files.values()).map(({ file, element }) => this.uploadFile(file, element));

                const results = await Promise.allSettled(uploadPromises);

                this.uploadBtn.textContent = this.labels.uploadComplete;

                setTimeout(() => {
                    this.dispatchUploadCompletedEvent(results);
                    this.fileList.innerHTML = '';
                    this.files.clear();
                    this.updateUploadButton();
                }, 1500);
            },
            sig,
        );
    }

    private handleFiles(fileList: FileList): void {
        Array.from(fileList).forEach((file) => {
            const key = this.fileKey(file);
            if (this.validateFile(file) && !this.files.has(key)) {
                const element = this.addFileToUI(file);
                this.files.set(key, { file, element });
            }
        });
        this.updateUploadButton();
    }

    private validateFile(file: File): boolean {
        if (this.maxFileSize && file.size > this.maxFileSize) {
            this.container.dispatchEvent(
                new CustomEvent<FileValidationErrorDetail>('file-validation-error', {
                    detail: { file, reason: 'size' },
                    bubbles: true,
                }),
            );
            return false;
        }

        if (this.allowedTypes && !this.allowedTypes.includes(file.type)) {
            this.container.dispatchEvent(
                new CustomEvent<FileValidationErrorDetail>('file-validation-error', {
                    detail: { file, reason: 'type' },
                    bubbles: true,
                }),
            );
            return false;
        }

        return true;
    }

    private addFileToUI(file: File): HTMLDivElement {
        const key = this.fileKey(file);
        const item = document.createElement('div');
        item.className = 'file-item';

        const escapedFileName = escapeHtml(file.name);

        item.innerHTML = `
      <div class="file-item-header">
        <div class="file-info">
          <div class="file-icon">
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"></path>
              <polyline points="13 2 13 9 20 9"></polyline>
            </svg>
          </div>
          <div class="file-details">
            <span class="file-name" title="${escapeAttr(file.name)}">${escapedFileName}</span>
            <span class="file-size">${this.formatSize(file.size)}</span>
          </div>
        </div>
        <button class="remove-btn" type="button" aria-label="${escapeAttr(this.labels.remove(file.name))}">
          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </button>
      </div>
      <div class="progress-container" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" aria-label="${escapeAttr(this.labels.progress(file.name))}">
        <div class="progress-bar"></div>
      </div>
      <div class="status-text">${escapeHtml(this.labels.waiting)}</div>
    `;

        const removeBtn = item.querySelector<HTMLButtonElement>('.remove-btn');
        if (removeBtn) {
            removeBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.removeFile(key);
            });
        }

        this.fileList.appendChild(item);
        return item;
    }

    private uploadFile(file: File, element: HTMLDivElement): Promise<unknown> {
        return new Promise((resolve, reject) => {
            const progressContainer = element.querySelector<HTMLElement>('.progress-container');
            const progressBar = element.querySelector<HTMLElement>('.progress-bar');
            const statusText = element.querySelector<HTMLElement>('.status-text');
            const removeBtn = element.querySelector<HTMLElement>('.remove-btn');

            if (!progressContainer || !progressBar || !statusText || !removeBtn) {
                reject(new Error('Required UI elements not found'));
                return;
            }

            progressContainer.style.display = 'block';
            statusText.style.display = 'block';
            statusText.textContent = '0%';
            removeBtn.style.display = 'none';

            const xhr = new XMLHttpRequest();
            const key = this.fileKey(file);
            this.xhrAborts.set(key, () => xhr.abort());

            xhr.upload.addEventListener('progress', (e) => {
                if (e.lengthComputable) {
                    const pct = Math.round((e.loaded / e.total) * 100);
                    progressBar.style.width = `${pct}%`;
                    progressContainer.setAttribute('aria-valuenow', String(pct));
                    statusText.textContent = `${pct}%`;
                }
            });

            xhr.addEventListener('load', () => {
                this.xhrAborts.delete(key);
                if (xhr.status >= 200 && xhr.status < 300) {
                    progressBar.style.width = '100%';
                    progressContainer.setAttribute('aria-valuenow', '100');
                    progressBar.style.backgroundColor = 'var(--success)';
                    statusText.textContent = this.labels.completed;
                    announce(`${file.name}: ${this.labels.completed}`);
                    statusText.classList.add('success');
                    try {
                        resolve(JSON.parse(xhr.responseText));
                    } catch {
                        resolve(xhr.responseText);
                    }
                } else {
                    progressBar.style.backgroundColor = 'var(--error)';
                    statusText.textContent = this.labels.failed;
                    announce(`${file.name}: ${this.labels.failed}`, 'assertive');
                    statusText.classList.add('error');
                    removeBtn.style.display = 'flex';
                    reject(new Error(`Upload failed: ${xhr.statusText}`));
                }
            });

            xhr.addEventListener('error', () => {
                this.xhrAborts.delete(key);
                progressBar.style.backgroundColor = 'var(--error)';
                statusText.textContent = this.labels.networkError;
                announce(`${file.name}: ${this.labels.networkError}`, 'assertive');
                statusText.classList.add('error');
                removeBtn.style.display = 'flex';
                reject(new Error('Network error'));
            });

            xhr.addEventListener('abort', () => {
                this.xhrAborts.delete(key);
                statusText.textContent = this.labels.cancelled;
                statusText.classList.add('error');
                removeBtn.style.display = 'flex';
                reject(new Error('Upload aborted'));
            });

            const formData = new FormData();
            formData.append('file', file);
            xhr.open('POST', this.uploadUrl);
            xhr.send(formData);
        });
    }

    private removeFile(key: string): void {
        const abort = this.xhrAborts.get(key);
        if (abort) abort();

        const fileData = this.files.get(key);
        if (fileData) {
            fileData.element.remove();
            this.files.delete(key);
            this.updateUploadButton();
        }
    }

    private updateUploadButton(): void {
        this.uploadBtn.disabled = this.files.size === 0;
        this.uploadBtn.textContent = this.files.size > 0 ? this.labels.upload(this.files.size) : this.labels.uploadEmpty;
    }

    private dispatchUploadCompletedEvent(results: PromiseSettledResult<unknown>[]): void {
        const files = Array.from(this.files.values()).map(({ file }) => file);
        this.container.dispatchEvent(
            new CustomEvent<UploadCompletedDetail>('upload-completed', {
                detail: { fileCount: this.files.size, files, results },
                bubbles: true,
            }),
        );
    }

    private formatSize(bytes: number): string {
        const sizes = this.labels.sizeUnits;
        if (bytes === 0) return `0 ${sizes[0]}`;
        const k = 1024;
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
    }

    public destroy(): void {
        this.xhrAborts.forEach((abort) => abort());
        this.xhrAborts.clear();
        this.listeners.destroy();
        this.files.clear();
        this.fileList.innerHTML = '';
        if (this.addedDropZoneRole) this.dropZone.removeAttribute('role');
    }
}

export { FileUploader };
export type { FileUploaderConfig, FileUploaderLabels, UploadCompletedDetail, FileValidationErrorDetail };
