declare class Accordion {
    private readonly container;
    private readonly items;
    private readonly listeners;
    constructor(elementOrSelector: string | HTMLElement);
    toggle(index: number, open?: boolean): void;
    destroy(): void;
    static initAll(selector?: string): Accordion[];
    private enhanceItem;
    private sync;
}
export { Accordion };
