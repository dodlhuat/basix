import { ListenerGroup } from './listeners.js';

let pickerCount = 0;

/** Color value as r/g/b channels, each 0–255. */
interface ColorRGB {
    r: number;
    g: number;
    b: number;
}

/** Configuration options for a ColorPicker instance. */
interface ColorPickerOptions {
    /** Initial hex color (e.g. '#3d63dd'). Default: '#ff0000' */
    value?: string;
    /** Called whenever the selected color changes. */
    onChange?: (hex: string, rgb: ColorRGB) => void;
    /** Accessible names of the controls, for localisation. */
    labels?: Partial<ColorPickerLabels>;
}

/** Accessible names used by a ColorPicker. */
interface ColorPickerLabels {
    /** Name of the 2D saturation/brightness field. */
    field: string;
    /** Value text of the field, e.g. `'Saturation 40%, brightness 80%'`. */
    fieldValue: (saturation: number, brightness: number) => string;
    hue: string;
    hex: string;
    red: string;
    green: string;
    blue: string;
}

const DEFAULT_LABELS: ColorPickerLabels = {
    field: 'Saturation and brightness',
    fieldValue: (saturation, brightness) => `Saturation ${saturation}%, brightness ${brightness}%`,
    hue: 'Hue',
    hex: 'Hex colour',
    red: 'Red',
    green: 'Green',
    blue: 'Blue',
};

/** Canvas-based HSB color picker with hue slider, hex and RGB inputs. */
class ColorPicker {
    private readonly container: HTMLElement;
    private readonly onChange?: (hex: string, rgb: ColorRGB) => void;
    private readonly labels: ColorPickerLabels;
    private field!: HTMLElement;

    private canvas!: HTMLCanvasElement;
    private ctx!: CanvasRenderingContext2D;
    private cursor!: HTMLElement;
    private hueSlider!: HTMLInputElement;
    private hexInput!: HTMLInputElement;
    private rInput!: HTMLInputElement;
    private gInput!: HTMLInputElement;
    private bInput!: HTMLInputElement;
    private preview!: HTMLElement;

    private hue = 0;
    private saturation = 100;
    private brightness = 100;
    private isDragging = false;

    private listeners = new ListenerGroup();
    private resizeObserver!: ResizeObserver;

    public constructor(elementOrSelector: string | HTMLElement, options: ColorPickerOptions = {}) {
        const el = typeof elementOrSelector === 'string' ? document.querySelector<HTMLElement>(elementOrSelector) : elementOrSelector;
        if (!el) throw new Error(`ColorPicker: element not found for "${elementOrSelector}"`);

        this.container = el;
        this.onChange = options.onChange;
        this.labels = { ...DEFAULT_LABELS, ...options.labels };

        this.build();
        this.bindEvents();

        this.resizeObserver = new ResizeObserver(() => this.resizeCanvas());
        this.resizeObserver.observe(this.canvas.parentElement!);

        this.resizeCanvas();

        if (options.value) {
            this.setValue(options.value);
        } else {
            this.updateFromHSB();
        }
    }

    private build(): void {
        this.container.classList.add('color-picker');
        const id = `color-picker-${++pickerCount}`;
        const esc = (text: string): string => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
        // Visible labels stay short (HEX, R, G, B); the inputs carry the full name, which starts with that text.
        const channel = (cls: string, label: string, name: string, value: number): string => `
                <div class="color-picker__input-group">
                    <label for="${id}-${cls}">${label}</label>
                    <input type="number" id="${id}-${cls}" class="color-picker__${cls}" min="0" max="255" value="${value}" aria-label="${esc(name)}">
                </div>`;
        this.container.innerHTML = `
            <div class="color-picker__field" tabindex="0" role="slider" aria-label="${esc(this.labels.field)}"
                 aria-valuemin="0" aria-valuemax="100">
                <canvas class="color-picker__canvas" aria-hidden="true"></canvas>
                <div class="color-picker__cursor" aria-hidden="true"></div>
            </div>
            <div class="color-picker__controls">
                <div class="color-picker__hue-track">
                    <input type="range" class="color-picker__hue-slider" min="0" max="360" value="0" aria-label="${esc(this.labels.hue)}">
                </div>
                <div class="color-picker__preview" aria-hidden="true"></div>
            </div>
            <div class="color-picker__inputs">
                <div class="color-picker__input-group color-picker__input-group--hex">
                    <label for="${id}-hex">HEX</label>
                    <input type="text" id="${id}-hex" class="color-picker__hex" value="#FF0000" spellcheck="false" autocomplete="off" maxlength="7" aria-label="${esc(this.labels.hex)}">
                </div>
                ${channel('r', 'R', this.labels.red, 255)}
                ${channel('g', 'G', this.labels.green, 0)}
                ${channel('b', 'B', this.labels.blue, 0)}
            </div>
        `;

        const canvas = this.container.querySelector<HTMLCanvasElement>('.color-picker__canvas');
        const ctx = canvas?.getContext('2d');
        if (!canvas || !ctx) throw new Error('ColorPicker: canvas context unavailable');

        this.canvas = canvas;
        this.ctx = ctx;
        this.field = this.container.querySelector<HTMLElement>('.color-picker__field')!;
        this.cursor = this.container.querySelector<HTMLElement>('.color-picker__cursor')!;
        this.hueSlider = this.container.querySelector<HTMLInputElement>('.color-picker__hue-slider')!;
        this.hexInput = this.container.querySelector<HTMLInputElement>('.color-picker__hex')!;
        this.rInput = this.container.querySelector<HTMLInputElement>('.color-picker__r')!;
        this.gInput = this.container.querySelector<HTMLInputElement>('.color-picker__g')!;
        this.bInput = this.container.querySelector<HTMLInputElement>('.color-picker__b')!;
        this.preview = this.container.querySelector<HTMLElement>('.color-picker__preview')!;
    }

    private bindEvents(): void {
        const sig = { signal: this.listeners.signal };

        this.canvas.addEventListener(
            'pointerdown',
            (e: PointerEvent) => {
                e.preventDefault();
                this.canvas.setPointerCapture(e.pointerId);
                this.isDragging = true;
                this.handleFieldInteraction(e);
            },
            sig,
        );

        this.canvas.addEventListener(
            'pointermove',
            (e: PointerEvent) => {
                if (!this.isDragging) return;
                this.handleFieldInteraction(e);
            },
            sig,
        );

        for (const type of ['pointerup', 'pointercancel'] as const) {
            this.canvas.addEventListener(
                type,
                () => {
                    this.isDragging = false;
                },
                sig,
            );
        }

        this.field.addEventListener('keydown', this.handleFieldKeydown, sig);

        this.hueSlider.addEventListener(
            'input',
            () => {
                this.hue = +this.hueSlider.value;
                this.drawField();
                this.updateFromHSB();
            },
            sig,
        );

        this.hexInput.addEventListener('change', () => this.handleHexInput(), sig);
        this.rInput.addEventListener('change', () => this.handleRGBInput(), sig);
        this.gInput.addEventListener('change', () => this.handleRGBInput(), sig);
        this.bInput.addEventListener('change', () => this.handleRGBInput(), sig);
    }

    private resizeCanvas(): void {
        const w = this.canvas.offsetWidth;
        const h = this.canvas.offsetHeight;
        if (w === 0 || h === 0) return;
        if (this.canvas.width === w && this.canvas.height === h) return;
        this.canvas.width = w;
        this.canvas.height = h;
        this.drawField();
        this.updateCursor();
    }

    private drawField(): void {
        const { width, height } = this.canvas;
        if (width === 0 || height === 0) return;

        const gradH = this.ctx.createLinearGradient(0, 0, width, 0);
        gradH.addColorStop(0, '#fff');
        gradH.addColorStop(1, `hsl(${this.hue}, 100%, 50%)`);
        this.ctx.fillStyle = gradH;
        this.ctx.fillRect(0, 0, width, height);

        const gradV = this.ctx.createLinearGradient(0, 0, 0, height);
        gradV.addColorStop(0, 'rgba(0,0,0,0)');
        gradV.addColorStop(1, '#000');
        this.ctx.fillStyle = gradV;
        this.ctx.fillRect(0, 0, width, height);
    }

    private handleFieldInteraction(e: PointerEvent): void {
        const rect = this.canvas.getBoundingClientRect();
        const x = Math.max(0, Math.min(e.clientX - rect.left, rect.width));
        const y = Math.max(0, Math.min(e.clientY - rect.top, rect.height));

        this.saturation = (x / rect.width) * 100;
        this.brightness = 100 - (y / rect.height) * 100;

        this.updateCursor(rect);
        this.updateFromHSB();
    }

    private updateCursor(rect?: DOMRect): void {
        const r = rect ?? this.canvas.getBoundingClientRect();
        const x = (this.saturation / 100) * r.width;
        const y = (1 - this.brightness / 100) * r.height;
        this.cursor.style.left = `${x}px`;
        this.cursor.style.top = `${y}px`;
        this.cursor.classList.toggle('color-picker__cursor--dark', this.brightness > 50 && this.saturation < 80);
    }

    // Arrows: ←/→ saturation, ↑/↓ brightness; Shift or PageUp/PageDown move by 10; Home/End jump to the edges.
    private handleFieldKeydown = (e: KeyboardEvent): void => {
        const step = e.shiftKey ? 10 : 1;
        let { saturation, brightness } = this;
        switch (e.key) {
            case 'ArrowLeft':
                saturation -= step;
                break;
            case 'ArrowRight':
                saturation += step;
                break;
            case 'ArrowUp':
                brightness += step;
                break;
            case 'ArrowDown':
                brightness -= step;
                break;
            case 'PageUp':
                brightness += 10;
                break;
            case 'PageDown':
                brightness -= 10;
                break;
            case 'Home':
                saturation = 0;
                break;
            case 'End':
                saturation = 100;
                break;
            default:
                return;
        }
        e.preventDefault();
        this.saturation = Math.max(0, Math.min(100, Math.round(saturation)));
        this.brightness = Math.max(0, Math.min(100, Math.round(brightness)));
        this.updateCursor();
        this.updateFromHSB();
    };

    private updateFromHSB(): void {
        const s = Math.round(this.saturation);
        const v = Math.round(this.brightness);
        this.field.setAttribute('aria-valuenow', String(s));
        this.field.setAttribute('aria-valuetext', this.labels.fieldValue(s, v));
        this.hueSlider.setAttribute('aria-valuetext', `${Math.round(this.hue)}°`);
        const rgb = this.hsbToRgb(this.hue, this.saturation, this.brightness);
        const hex = this.rgbToHex(rgb);
        this.syncInputs(rgb, hex);
        this.syncPreview(rgb);
        this.onChange?.(hex, rgb);
    }

    private syncInputs(rgb: ColorRGB, hex: string): void {
        this.hexInput.value = hex;
        this.rInput.value = String(rgb.r);
        this.gInput.value = String(rgb.g);
        this.bInput.value = String(rgb.b);
    }

    private syncPreview(rgb: ColorRGB): void {
        this.preview.style.backgroundColor = `rgb(${rgb.r},${rgb.g},${rgb.b})`;
    }

    private handleHexInput(): void {
        const hex = this.hexInput.value.trim();
        if (/^#[0-9a-f]{6}$/i.test(hex)) {
            this.setFromRGB(this.hexToRgb(hex));
        } else {
            this.hexInput.value = this.rgbToHex(this.hsbToRgb(this.hue, this.saturation, this.brightness));
        }
    }

    private handleRGBInput(): void {
        const clamp = (v: number) => Math.max(0, Math.min(255, isNaN(v) ? 0 : v));
        this.setFromRGB({
            r: clamp(+this.rInput.value),
            g: clamp(+this.gInput.value),
            b: clamp(+this.bInput.value),
        });
    }

    private setFromRGB(rgb: ColorRGB): void {
        const { h, s, v } = this.rgbToHsb(rgb);
        this.hue = h;
        this.saturation = s;
        this.brightness = v;
        this.hueSlider.value = String(this.hue);
        this.drawField();
        this.updateCursor();
        this.updateFromHSB();
    }

    public getValue(): string {
        return this.rgbToHex(this.hsbToRgb(this.hue, this.saturation, this.brightness));
    }

    public setValue(hex: string): void {
        if (!/^#[0-9a-f]{6}$/i.test(hex)) return;
        this.setFromRGB(this.hexToRgb(hex));
    }

    public destroy(): void {
        this.listeners.destroy();
        this.resizeObserver.disconnect();
        this.container.classList.remove('color-picker');
        this.container.innerHTML = '';
    }

    private hsbToRgb(h: number, s: number, v: number): ColorRGB {
        s /= 100;
        v /= 100;
        const c = v * s;
        const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
        const m = v - c;
        let r = 0,
            g = 0,
            b = 0;

        if (h < 60) {
            r = c;
            g = x;
            b = 0;
        } else if (h < 120) {
            r = x;
            g = c;
            b = 0;
        } else if (h < 180) {
            r = 0;
            g = c;
            b = x;
        } else if (h < 240) {
            r = 0;
            g = x;
            b = c;
        } else if (h < 300) {
            r = x;
            g = 0;
            b = c;
        } else {
            r = c;
            g = 0;
            b = x;
        }

        return {
            r: Math.round((r + m) * 255),
            g: Math.round((g + m) * 255),
            b: Math.round((b + m) * 255),
        };
    }

    private rgbToHsb({ r, g, b }: ColorRGB): { h: number; s: number; v: number } {
        r /= 255;
        g /= 255;
        b /= 255;
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        const d = max - min;

        let h = 0;
        if (d !== 0) {
            if (max === r) h = ((g - b) / d) % 6;
            else if (max === g) h = (b - r) / d + 2;
            else h = (r - g) / d + 4;
        }
        h = Math.round(h * 60);
        if (h < 0) h += 360;

        return {
            h,
            s: max === 0 ? 0 : Math.round((d / max) * 100),
            v: Math.round(max * 100),
        };
    }

    private rgbToHex({ r, g, b }: ColorRGB): string {
        return '#' + [r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('');
    }

    private hexToRgb(hex: string): ColorRGB {
        const m = hex.match(/^#([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i)!;
        return { r: parseInt(m[1], 16), g: parseInt(m[2], 16), b: parseInt(m[3], 16) };
    }
}

export { ColorPicker };
export type { ColorPickerOptions, ColorPickerLabels, ColorRGB };
