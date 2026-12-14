type NodeType = 'file' | 'folder';
interface TreeOptions {
    onSelect?: (node: TreeNode) => void;
    label?: string;
}
declare class TreeNode {
    label: string;
    type: NodeType;
    children: TreeNode[];
    expanded: boolean;
    selected: boolean;
    element: HTMLDivElement | null;
    childrenContainer: HTMLUListElement | null;
    item: HTMLLIElement | null;
    constructor(label: string, type?: NodeType, children?: TreeNode[]);
}
declare class TreeComponent {
    private container;
    private data;
    private selectedNode;
    private readonly options;
    private readonly idPrefix;
    private parents;
    private nodeIds;
    private listeners;
    constructor(elementOrSelector: string | HTMLElement, data: TreeNode[], options?: TreeOptions);
    render(): void;
    private renderNode;
    private isFolder;
    private createIconElement;
    private createLabelElement;
    private createChildrenContainer;
    private toggleNode;
    private expandChildren;
    private collapseChildren;
    selectNode(node: TreeNode): void;
    expandAll(): void;
    collapseAll(): void;
    private traverseNodes;
    destroy(): void;
    getSelectedNode(): TreeNode | null;
    findNodeByLabel(label: string): TreeNode | null;
    private nodeFromEvent;
    private visibleNodes;
    private updateTabStop;
    private focusNode;
    private activate;
    private handleClick;
    private handleKeydown;
    private typeAhead;
    private findNode;
}
export { TreeComponent, TreeNode };
export type { NodeType, TreeOptions };
