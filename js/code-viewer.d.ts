type SupportedLanguage = 'javascript' | 'js' | 'html' | 'css';
declare class CodeViewer {
    private container;
    private code;
    private language;
    private listeners;
    private resizeObserver;
    constructor(elementOrSelector: string | HTMLElement, code: string, language?: SupportedLanguage);
    destroy(): void;
    private highlight;
    private escape;
    private highlightJavaScript;
    private highlightHTML;
    private highlightCSS;
    private copyCode;
    private render;
    private watchScrollable;
}
export { CodeViewer };
export type { SupportedLanguage };
