type SupportedLanguage = 'javascript' | 'js' | 'html' | 'css' | 'scss' | 'shell' | 'text';
interface CodeViewerLabels {
    copy: string;
    copied: string;
    code: (language: string) => string;
}
interface CodeViewerOptions {
    labels?: Partial<CodeViewerLabels>;
}
declare class CodeViewer {
    private container;
    private code;
    private language;
    private readonly labels;
    private listeners;
    private resizeObserver;
    constructor(elementOrSelector: string | HTMLElement, code: string, language?: SupportedLanguage, options?: CodeViewerOptions);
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
export type { SupportedLanguage, CodeViewerOptions, CodeViewerLabels };
