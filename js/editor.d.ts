interface EditorOptions {
    simple?: boolean;
    root?: string | HTMLElement;
    label?: string;
    toolbarLabel?: string;
    clearConfirm?: string;
}
declare class Editor {
    private readonly root;
    private readonly editable;
    private readonly code;
    private readonly preview;
    private readonly sidePanel;
    private readonly wordCount;
    private undoStack;
    private redoStack;
    private listeners;
    private toolbarFocus;
    private readonly clearConfirm;
    constructor(options?: EditorOptions);
    private q;
    private qAll;
    private bindToolbar;
    private bindActions;
    private bindKeyboard;
    private bindEditable;
    private bindTabs;
    private onContentChange;
    private syncViews;
    private updateWordCount;
    private saveState;
    private undo;
    private redo;
    private exec;
    private insertText;
    private insertImage;
    private toggleInlineStyle;
    private createLink;
    private formatBlock;
    private insertList;
    private setAlignment;
    private setForeColor;
    private downloadHTML;
    private setupSemantics;
    private refreshActiveState;
    destroy(): void;
}
export { Editor };
