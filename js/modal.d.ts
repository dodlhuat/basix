type ModalType = 'default' | 'success' | 'error' | 'warning' | 'info';
interface ModalOptions {
    content: string;
    header?: string;
    footer?: string;
    closeable?: boolean;
    type?: ModalType;
    iconBasePath?: string;
    closeLabel?: string;
}
declare class Modal {
    private content;
    private readonly header?;
    private readonly footer?;
    private readonly closeable;
    private readonly type;
    private readonly iconBasePath;
    private readonly closeLabel;
    private template;
    private modalWrapper;
    private listeners;
    constructor(options: ModalOptions);
    constructor(content: string, header?: string, footer?: string, closeable?: boolean, type?: ModalType);
    show(): void;
    hide(): void;
    private handleEscape;
    private handleBackgroundClick;
    private buildTemplate;
    updateContent(content: string): void;
    isVisible(): boolean;
    destroy(): void;
}
export { Modal, type ModalOptions, type ModalType };
