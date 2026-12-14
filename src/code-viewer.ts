import { ListenerGroup } from './listeners.js';
import { escapeHtml } from './utils.js';
import { announce } from './a11y.js';

// shell and text are shown without highlighting.
type SupportedLanguage = 'javascript' | 'js' | 'html' | 'css' | 'scss' | 'shell' | 'text';

/** Built-in texts, for translation. */
interface CodeViewerLabels {
    /** Copy button. Default `'Copy'`. */
    copy: string;
    /** Copy button after copying, also announced to screen readers. Default `'Copied!'`. */
    copied: string;
    /** Accessible name of the code area. Default `(language) => \`${language} code\``. */
    code: (language: string) => string;
}

interface CodeViewerOptions {
    /** Built-in texts, for translation; missing entries keep their English default. */
    labels?: Partial<CodeViewerLabels>;
}

const DEFAULT_LABELS: CodeViewerLabels = {
    copy: 'Copy',
    copied: 'Copied!',
    code: (language) => `${language} code`,
};

/** Renders syntax-highlighted code inside a container element. */
class CodeViewer {
    private container: HTMLElement;
    private code: string;
    private language: string;
    private readonly labels: CodeViewerLabels;
    private listeners = new ListenerGroup();
    private resizeObserver: ResizeObserver | null = null;

    public constructor(elementOrSelector: string | HTMLElement, code: string, language: SupportedLanguage = 'javascript', options: CodeViewerOptions = {}) {
        const element = typeof elementOrSelector === 'string' ? document.querySelector<HTMLElement>(elementOrSelector) : elementOrSelector;

        if (!element) {
            throw new Error(`CodeViewer: Element not found for selector "${elementOrSelector}"`);
        }

        this.container = element;
        this.code = code;
        this.language = language.toLowerCase();
        this.labels = { ...DEFAULT_LABELS, ...options.labels };
        this.render();
    }

    public destroy(): void {
        this.listeners.destroy();
        this.resizeObserver?.disconnect();
        this.resizeObserver = null;
    }

    private highlight(code: string): string {
        switch (this.language) {
            case 'javascript':
            case 'js':
                return this.highlightJavaScript(code);
            case 'html':
                return this.highlightHTML(code);
            case 'css':
            case 'scss':
                return this.highlightCSS(code);
            default:
                return this.escape(code);
        }
    }

    private escape(str: string): string {
        return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
    }

    private highlightJavaScript(code: string): string {
        const strings: string[] = [];

        code = code.replace(/`(?:[^`\\]|\\[\s\S])*`/g, (match) => {
            strings.push(match);
            return `###STRING${strings.length - 1}###`;
        });

        code = code.replace(/"(?:[^"\\]|\\[\s\S])*"/g, (match) => {
            strings.push(match);
            return `###STRING${strings.length - 1}###`;
        });

        code = code.replace(/'(?:[^'\\]|\\[\s\S])*'/g, (match) => {
            strings.push(match);
            return `###STRING${strings.length - 1}###`;
        });

        const comments: string[] = [];
        code = code.replace(/(\/\/.*$)/gm, (match) => {
            comments.push(match);
            return `###COMMENT${comments.length - 1}###`;
        });
        code = code.replace(/(\/\*[\s\S]*?\*\/)/g, (match) => {
            comments.push(match);
            return `###COMMENT${comments.length - 1}###`;
        });

        code = this.escape(code);

        const keywords =
            'const|let|var|function|class|if|else|for|while|return|new|this|super|extends|import|export|from|default|async|await|try|catch|throw|switch|case|break|continue';
        code = code.replace(new RegExp(`\\b(${keywords})\\b`, 'g'), '<span class="keyword">$1</span>');

        code = code.replace(/\b(\d+(?:\.\d+)?)\b/g, '<span class="number">$1</span>');

        strings.forEach((str, i) => {
            code = code.replace(`###STRING${i}###`, '<span class="string">' + this.escape(str) + '</span>');
        });

        comments.forEach((comment, i) => {
            code = code.replace(`###COMMENT${i}###`, '<span class="comment">' + this.escape(comment) + '</span>');
        });

        return code;
    }

    private highlightHTML(code: string): string {
        code = this.escape(code);

        code = code.replace(/(&lt;!--[\s\S]*?--&gt;)/g, '###COMMENT_START###$1###COMMENT_END###');

        code = code.replace(/(&lt;\/?)([a-zA-Z0-9]+)([^&]*?)(&gt;)/g, (match, open, tagName, attrs, close) => {
            attrs = attrs.replace(
                /\s+([a-zA-Z-]+)(=?)(&quot;[^&]*?&quot;|&#039;[^&]*?&#039;)?/g,
                (m: string, attrName: string, eq: string, attrValue?: string) => {
                    let result = ' <span class="attribute">' + attrName + '</span>';
                    if (eq) result += eq;
                    if (attrValue) result += '<span class="string">' + attrValue + '</span>';
                    return result;
                },
            );

            return open + '<span class="tag">' + tagName + '</span>' + attrs + '<span class="punctuation">' + close + '</span>';
        });

        code = code.replace(/###COMMENT_START###(.*?)###COMMENT_END###/g, '<span class="comment">$1</span>');

        return code;
    }

    private highlightCSS(code: string): string {
        const comments: string[] = [];
        code = code.replace(/(\/\*[\s\S]*?\*\/)/g, (match) => {
            comments.push(match);
            return `###COMMENT${comments.length - 1}###`;
        });

        const strings: string[] = [];
        code = code.replace(/("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/g, (match) => {
            strings.push(match);
            return `###STRING${strings.length - 1}###`;
        });

        code = this.escape(code);

        code = code.replace(/^([^{]+)(?={)/gm, (match) => {
            return '<span class="selector">' + match.trim() + '</span>';
        });

        code = code.replace(/([a-z-]+)(\s*):/gi, '<span class="property">$1</span>$2:');

        code = code.replace(/:\s*([0-9.]+(?:px|em|rem|%|vh|vw|s|ms)?)/g, ': <span class="number">$1</span>');

        strings.forEach((str, i) => {
            code = code.replace(`###STRING${i}###`, '<span class="string">' + this.escape(str) + '</span>');
        });

        comments.forEach((comment, i) => {
            code = code.replace(`###COMMENT${i}###`, '<span class="comment">' + this.escape(comment) + '</span>');
        });

        return code;
    }

    private async copyCode(): Promise<void> {
        try {
            await navigator.clipboard.writeText(this.code);
            const btn = this.container.querySelector<HTMLButtonElement>('.copy-button');

            if (!btn) return;

            btn.textContent = this.labels.copied;
            btn.classList.add('copied');
            announce(this.labels.copied);

            setTimeout(() => {
                btn.textContent = this.labels.copy;
                btn.classList.remove('copied');
            }, 2000);
        } catch (err) {
            console.error('Error:', err);
        }
    }

    private render(): void {
        const highlighted = this.highlight(this.code);

        this.container.innerHTML = `
                    <div class="code-display">
                        <div class="code-header">
                            <span class="code-language">${escapeHtml(this.language)}</span>
                            <button type="button" class="copy-button">${escapeHtml(this.labels.copy)}</button>
                        </div>
                        <div class="code-content" role="group" aria-label="${escapeHtml(this.labels.code(this.language))}">
                            <pre>${highlighted}</pre>
                        </div>
                    </div>
                `;

        const copyButton = this.container.querySelector<HTMLButtonElement>('.copy-button');
        copyButton?.addEventListener('click', () => this.copyCode(), { signal: this.listeners.signal });

        const content = this.container.querySelector<HTMLElement>('.code-content');
        if (content) {
            this.watchScrollable(content);
        }
    }

    // Keyboard users can only scroll a region they can focus, so it becomes a Tab stop only while it overflows.
    private watchScrollable(content: HTMLElement): void {
        const update = (): void => {
            if (content.scrollWidth > content.clientWidth) {
                content.tabIndex = 0;
            } else {
                content.removeAttribute('tabindex');
            }
        };

        update();
        if (typeof ResizeObserver !== 'undefined') {
            this.resizeObserver?.disconnect();
            this.resizeObserver = new ResizeObserver(update);
            this.resizeObserver.observe(content);
        }
    }
}
export { CodeViewer };
export type { SupportedLanguage, CodeViewerOptions, CodeViewerLabels };
