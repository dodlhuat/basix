interface UploadCompletedDetail {
    fileCount: number;
    files: File[];
    results: PromiseSettledResult<unknown>[];
}
interface FileValidationErrorDetail {
    file: File;
    reason: 'size' | 'type';
}
interface FileUploaderLabels {
    upload: (count: number) => string;
    uploadEmpty: string;
    uploading: string;
    uploadComplete: string;
    waiting: string;
    completed: string;
    failed: string;
    networkError: string;
    cancelled: string;
    remove: (fileName: string) => string;
    progress: (fileName: string) => string;
    sizeUnits: [string, string, string, string, string];
}
interface FileUploaderConfig {
    uploadUrl?: string;
    maxFileSize?: number;
    allowedTypes?: string[];
    labels?: Partial<FileUploaderLabels>;
}
declare class FileUploader {
    private container;
    private dropZone;
    private fileInput;
    private fileList;
    private uploadBtn;
    private files;
    private uploadUrl;
    private maxFileSize?;
    private allowedTypes?;
    private readonly labels;
    private xhrAborts;
    private listeners;
    private addedDropZoneRole;
    constructor(elementOrSelector: string | HTMLElement, config?: FileUploaderConfig);
    private fileKey;
    private setupEventListeners;
    private handleFiles;
    private validateFile;
    private addFileToUI;
    private uploadFile;
    private removeFile;
    private updateUploadButton;
    private dispatchUploadCompletedEvent;
    private formatSize;
    destroy(): void;
}
export { FileUploader };
export type { FileUploaderConfig, FileUploaderLabels, UploadCompletedDetail, FileValidationErrorDetail };
