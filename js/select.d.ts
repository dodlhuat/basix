interface SelectOptions {
    iconBasePath?: string;
}
declare class Select {
    private readonly element;
    private readonly isMultiselect;
    private readonly dropdown;
    private listeners;
    constructor(elementOrSelector: string | HTMLSelectElement, options?: SelectOptions);
    destroy(): void;
    value(): string | string[];
    static init(elementOrSelector: string | HTMLSelectElement, options?: SelectOptions): (() => void) | null;
    private static initElement;
    private static closeAllDropdowns;
    private static handleMultiSelect;
    private static handleSingleSelect;
    private static transformSelect;
}
export { Select, type SelectOptions };
