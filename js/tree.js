import { setState } from './utils.js';
import { ListenerGroup } from './listeners.js';
let treeCount = 0;
class TreeNode {
    label;
    type;
    children;
    expanded;
    selected;
    element;
    childrenContainer;
    item = null;
    constructor(label, type = 'file', children = []) {
        this.label = label;
        this.type = type;
        this.children = children;
        this.expanded = false;
        this.selected = false;
        this.element = null;
        this.childrenContainer = null;
    }
}
class TreeComponent {
    container;
    data;
    selectedNode;
    options;
    idPrefix = `tree-${++treeCount}`;
    parents = new Map();
    nodeIds = 0;
    listeners = new ListenerGroup();
    constructor(elementOrSelector, data, options = {}) {
        const container = typeof elementOrSelector === 'string' ? document.querySelector(elementOrSelector) : elementOrSelector;
        if (!container) {
            throw new Error(`TreeComponent: Element not found for selector "${elementOrSelector}"`);
        }
        this.container = container;
        this.data = data;
        this.selectedNode = null;
        this.options = options;
        this.container.setAttribute('role', 'tree');
        if (options.label)
            this.container.setAttribute('aria-label', options.label);
        const sig = { signal: this.listeners.signal };
        this.container.addEventListener('keydown', this.handleKeydown, sig);
        this.container.addEventListener('click', this.handleClick, sig);
        this.render();
    }
    render() {
        this.container.innerHTML = '';
        this.parents.clear();
        this.data.forEach((node) => {
            this.renderNode(node, this.container, null);
        });
        this.updateTabStop(this.selectedNode ?? this.data[0] ?? null);
    }
    renderNode(node, parentElement, parent) {
        this.parents.set(node, parent);
        const li = document.createElement('li');
        li.className = 'tree-node';
        li.setAttribute('role', 'treeitem');
        li.tabIndex = -1;
        node.item = li;
        const itemDiv = document.createElement('div');
        itemDiv.className = `tree-item ${node.type}`;
        if (node.selected)
            setState(itemDiv, 'selected', true);
        if (node.expanded)
            setState(itemDiv, 'expanded', true);
        const iconDiv = this.createIconElement(node.type);
        const labelSpan = this.createLabelElement(node.label);
        labelSpan.id = `${this.idPrefix}-label-${++this.nodeIds}`;
        li.setAttribute('aria-labelledby', labelSpan.id);
        li.setAttribute('aria-selected', String(node.selected));
        itemDiv.append(iconDiv, labelSpan);
        li.appendChild(itemDiv);
        node.element = itemDiv;
        node.childrenContainer = null;
        if (this.isFolder(node)) {
            li.setAttribute('aria-expanded', String(node.expanded));
            const childrenUl = this.createChildrenContainer(node);
            li.appendChild(childrenUl);
            node.childrenContainer = childrenUl;
        }
        parentElement.appendChild(li);
    }
    isFolder(node) {
        return node.type === 'folder' && node.children.length > 0;
    }
    createIconElement(type) {
        const iconDiv = document.createElement('div');
        iconDiv.className = 'tree-icon';
        iconDiv.setAttribute('aria-hidden', 'true');
        if (type === 'folder') {
            iconDiv.innerHTML = `
                <svg class="chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M9 18l6-6-6-6" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
            `;
        }
        else {
            iconDiv.innerHTML = `
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" stroke-linecap="round" stroke-linejoin="round"/>
                    <path d="M13 2v7h7" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
            `;
        }
        return iconDiv;
    }
    createLabelElement(label) {
        const labelSpan = document.createElement('span');
        labelSpan.className = 'tree-label';
        labelSpan.textContent = label;
        return labelSpan;
    }
    createChildrenContainer(node) {
        const childrenUl = document.createElement('ul');
        childrenUl.className = 'tree-children';
        childrenUl.setAttribute('role', 'group');
        childrenUl.inert = !node.expanded;
        if (node.expanded) {
            setState(childrenUl, 'expanded', true);
            childrenUl.style.height = 'auto';
        }
        node.children.forEach((child) => {
            this.renderNode(child, childrenUl, node);
        });
        return childrenUl;
    }
    toggleNode(node, expanded = !node.expanded) {
        if (!this.isFolder(node) || node.expanded === expanded)
            return;
        node.expanded = expanded;
        if (node.element)
            setState(node.element, 'expanded', node.expanded);
        node.item?.setAttribute('aria-expanded', String(node.expanded));
        if (node.childrenContainer) {
            node.childrenContainer.inert = !node.expanded;
            if (node.expanded) {
                this.expandChildren(node.childrenContainer);
            }
            else {
                this.collapseChildren(node.childrenContainer);
            }
            setState(node.childrenContainer, 'expanded', node.expanded);
        }
    }
    expandChildren(container) {
        container.style.height = `${container.scrollHeight}px`;
        container.addEventListener('transitionend', () => {
            container.style.height = 'auto';
        }, { once: true });
    }
    collapseChildren(container) {
        container.style.height = `${container.offsetHeight}px`;
        requestAnimationFrame(() => {
            container.style.height = '0';
        });
    }
    selectNode(node) {
        if (this.selectedNode?.element) {
            setState(this.selectedNode.element, 'selected', false);
            this.selectedNode.item?.setAttribute('aria-selected', 'false');
            this.selectedNode.selected = false;
        }
        node.selected = true;
        if (node.element)
            setState(node.element, 'selected', true);
        node.item?.setAttribute('aria-selected', 'true');
        this.selectedNode = node;
        this.updateTabStop(node);
        this.options.onSelect?.(node);
        this.container.dispatchEvent(new CustomEvent('tree-select', {
            detail: { node },
            bubbles: true,
        }));
    }
    expandAll() {
        this.traverseNodes(this.data, (node) => {
            if (node.type === 'folder' && node.childrenContainer) {
                node.expanded = true;
                if (node.element)
                    setState(node.element, 'expanded', true);
                node.item?.setAttribute('aria-expanded', 'true');
                node.childrenContainer.inert = false;
                setState(node.childrenContainer, 'expanded', true);
                node.childrenContainer.style.height = 'auto';
            }
        });
    }
    collapseAll() {
        this.traverseNodes(this.data, (node) => {
            if (node.type === 'folder' && node.childrenContainer) {
                node.expanded = false;
                if (node.element)
                    setState(node.element, 'expanded', false);
                node.item?.setAttribute('aria-expanded', 'false');
                node.childrenContainer.inert = true;
                setState(node.childrenContainer, 'expanded', false);
                node.childrenContainer.style.height = '0';
            }
        });
    }
    traverseNodes(nodes, callback) {
        nodes.forEach((node) => {
            callback(node);
            if (node.children.length > 0) {
                this.traverseNodes(node.children, callback);
            }
        });
    }
    destroy() {
        this.listeners.destroy();
        this.container.innerHTML = '';
        this.container.removeAttribute('role');
        this.selectedNode = null;
        this.parents.clear();
    }
    getSelectedNode() {
        return this.selectedNode;
    }
    findNodeByLabel(label) {
        return this.findNode(this.data, label);
    }
    nodeFromEvent(e) {
        const li = e.target?.closest('li.tree-node');
        if (!li || !this.container.contains(li))
            return null;
        for (const node of this.parents.keys()) {
            if (node.item === li)
                return node;
        }
        return null;
    }
    visibleNodes() {
        const result = [];
        const walk = (nodes) => {
            nodes.forEach((node) => {
                result.push(node);
                if (this.isFolder(node) && node.expanded)
                    walk(node.children);
            });
        };
        walk(this.data);
        return result;
    }
    updateTabStop(node) {
        this.parents.forEach((_parent, other) => {
            if (other.item)
                other.item.tabIndex = other === node ? 0 : -1;
        });
    }
    focusNode(node) {
        if (!node?.item)
            return;
        this.updateTabStop(node);
        node.item.focus();
    }
    activate(node) {
        if (this.isFolder(node)) {
            this.toggleNode(node);
        }
        else {
            this.selectNode(node);
        }
    }
    handleClick = (e) => {
        const target = e.target;
        if (!target?.closest('.tree-item'))
            return;
        const node = this.nodeFromEvent(e);
        if (!node)
            return;
        this.focusNode(node);
        this.activate(node);
    };
    handleKeydown = (e) => {
        if (e.altKey || e.ctrlKey || e.metaKey)
            return;
        const node = this.nodeFromEvent(e);
        if (!node)
            return;
        const visible = this.visibleNodes();
        const index = visible.indexOf(node);
        let handled = true;
        switch (e.key) {
            case 'ArrowDown':
                this.focusNode(visible[index + 1]);
                break;
            case 'ArrowUp':
                this.focusNode(visible[index - 1]);
                break;
            case 'ArrowRight':
                if (this.isFolder(node)) {
                    if (node.expanded)
                        this.focusNode(node.children[0]);
                    else
                        this.toggleNode(node, true);
                }
                break;
            case 'ArrowLeft':
                if (this.isFolder(node) && node.expanded)
                    this.toggleNode(node, false);
                else
                    this.focusNode(this.parents.get(node));
                break;
            case 'Home':
                this.focusNode(visible[0]);
                break;
            case 'End':
                this.focusNode(visible[visible.length - 1]);
                break;
            case 'Enter':
            case ' ':
                this.activate(node);
                break;
            default:
                handled = this.typeAhead(e.key, visible, index);
        }
        if (handled)
            e.preventDefault();
    };
    typeAhead(key, visible, index) {
        if (key.length !== 1 || key === ' ')
            return false;
        const char = key.toLocaleLowerCase();
        for (let i = 1; i <= visible.length; i++) {
            const candidate = visible[(index + i) % visible.length];
            if (candidate.label.toLocaleLowerCase().startsWith(char)) {
                this.focusNode(candidate);
                return true;
            }
        }
        return false;
    }
    findNode(nodes, label) {
        for (const node of nodes) {
            if (node.label === label)
                return node;
            if (node.children.length > 0) {
                const found = this.findNode(node.children, label);
                if (found)
                    return found;
            }
        }
        return null;
    }
}
export { TreeComponent, TreeNode };
