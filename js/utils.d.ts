interface Utils {
    ready(fn: () => void): void;
    value(element: HTMLElement): string;
    text(element: HTMLElement): string;
    attribute(element: HTMLElement, attribute: string): string | undefined;
    isList(element: HTMLElement | NodeList): boolean;
    isHidden(element: HTMLElement): boolean;
}
declare const utils: Utils;
declare function escapeHtml(text: string): string;
declare function escapeAttr(text: string): string;
declare function isSafeUrl(url: string, allowDataImage?: boolean): boolean;
interface SanitizeOptions {
    strict?: boolean;
}
declare function sanitizeHtml(html: string, options?: SanitizeOptions): string;
declare function setState(element: Element, state: string, on: boolean, legacy?: string): void;
declare function hasState(element: Element, state: string, legacy?: string): boolean;
declare function closeButtonHtml(iconBasePath: string, label: string): string;
export { utils, escapeHtml, escapeAttr, isSafeUrl, sanitizeHtml, closeButtonHtml, setState, hasState };
export type { SanitizeOptions };
