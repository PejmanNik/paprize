import {
    describe,
    it,
    expect,
    beforeEach,
    vi,
    type MockInstance,
    type Mock,
} from 'vitest';
import { Paginator } from './Paginator';
import { PageManager } from './PageManager';
import { DomState } from './DomState';
import { PageElement, PageNodeType, PageText } from './PageNodes';
import { SplitResult } from './SplitResult';
import type { RealizedPageSize } from './RealizedPageSize';
import {
    defaultPaginationOptions,
    type PaginationOptions,
} from './PaginationOptions';
import { tempContainerClassName } from '../constants';
import { paginateTextByWord } from './paginateText';
import { paginateElementAcrossPages } from './paginateElement';
import { disableDebugMode, enableDebugMode } from '../debugUtilities/debugMode';
import { pageNodeToString } from '../utils';

vi.mock('./DomState');
vi.mock('./PageManager');
vi.mock('./Transaction');
vi.mock('./paginateElement');
vi.mock('./paginateText');
vi.mock('../debugUtilities/pageNodeMarker');
vi.mock('../utils');

describe('Paginator', () => {
    let root: Element;
    let pageSize: RealizedPageSize;
    let config: PaginationOptions;

    let mockDomState: {
        goToNextNode: Mock;
        currentNode: PageElement | PageText | null;
        completed: boolean;
        goToNextSiblingOrParentSibling: MockInstance;
        goToFirstChildOrNextNode: MockInstance;
        previousNode: PageElement | null;
    };
    let mockPageManager: {
        enterElement: MockInstance;
        leaveElement: MockInstance;
    };

    beforeEach(() => {
        disableDebugMode();
        document.body.innerHTML = '';
        root = document.createElement('div');
        pageSize = { width: 100, height: 100 };
        config = { id: 'X' } as PaginationOptions;

        mockDomState = {
            goToNextNode: vi.fn(),
            currentNode: null,
            completed: true,
            goToNextSiblingOrParentSibling: vi
                .fn()
                .mockReturnValue({ parentsTraversed: 0 }),
            goToFirstChildOrNextNode: vi
                .fn()
                .mockReturnValue({ parentsTraversed: 0 }),
            previousNode: null,
        };

        mockPageManager = {
            enterElement: vi.fn(),
            leaveElement: vi.fn(),
        };

        vi.mocked(DomState).mockImplementation(function () {
            return mockDomState as unknown as DomState;
        });
        vi.mocked(PageManager).mockImplementation(function () {
            return mockPageManager as unknown as PageManager;
        });
    });

    it('should return plugin result for element node if plugin sets ctx.result', () => {
        config.plugins = [
            {
                name: 'test-plugin',
                order: 1,
                onVisitElement: (_id, _pe, _pm, ctx) => {
                    ctx.result = SplitResult.SplitChildren;
                },
            },
        ];

        const elementNode = { type: PageNodeType.Element } as PageElement;
        mockDomState.currentNode = elementNode;
        mockDomState.completed = false;

        mockDomState.goToNextNode.mockImplementation(() => {
            mockDomState.completed = true;
        });

        Paginator.paginate(root, pageSize, config);

        expect(mockDomState.goToNextNode).toBeCalledTimes(1);
        // The plugin result should have been used, so paginateElementAcrossPages should not be called
        expect(paginateElementAcrossPages).not.toHaveBeenCalled();
    });

    it('should return plugin result for text node if plugin sets ctx.result', () => {
        config.plugins = [
            {
                name: 'test-plugin',
                order: 1,
                onVisitText: (_id, _pe, _pm, ctx) => {
                    ctx.result = SplitResult.SplitChildren;
                },
            },
        ];

        const textNode = { type: PageNodeType.Text } as PageText;
        mockDomState.currentNode = textNode;
        mockDomState.completed = false;

        mockDomState.goToNextNode.mockImplementation(() => {
            mockDomState.completed = true;
        });

        Paginator.paginate(root, pageSize, config);
        expect(mockDomState.goToNextNode).toBeCalledTimes(1);
        // The plugin result should have been used, so paginateTextByWord should not be called
        expect(paginateTextByWord).not.toHaveBeenCalled();
    });

    it('should use default config when input config is undefined', () => {
        Paginator.paginate(root, pageSize, config);
        expect(PageManager).toHaveBeenCalledWith(
            expect.anything(),
            expect.anything(),
            expect.anything(),
            { ...defaultPaginationOptions, ...config }
        );
        expect(DomState).toHaveBeenCalledWith(root, expect.anything(), {
            ...defaultPaginationOptions,
            ...config,
        });
    });

    it('should create a tempContainer element appended to the body and remove it', () => {
        const mockedAppendChild = vi.spyOn(document.body, 'appendChild');

        Paginator.paginate(root, pageSize, config);
        const tempContainer = document.body.querySelector(
            `.${tempContainerClassName}`
        );

        expect(mockedAppendChild).toHaveBeenCalled();
        expect(
            (mockedAppendChild.mock.calls[0][0] as Element).classList.contains(
                tempContainerClassName
            )
        ).toBe(true);
        expect(tempContainer).toBeNull();
    });

    it('should create keep tempContainer element in debug mode', () => {
        enableDebugMode();

        vi.mocked(mockDomState).goToNextNode.mockImplementation(() => {
            const page = document.createElement('div');
            document.body
                .querySelector(`.${tempContainerClassName}`)
                ?.appendChild(page);
        });

        Paginator.paginate(root, pageSize, config);
        const tempContainer = document.body.querySelector(
            `.${tempContainerClassName}`
        );

        expect(tempContainer).toBeDefined();
    });

    it('paginate() returns empty array if there is no result', () => {
        const result = Paginator.paginate(root, pageSize, config);

        expect(result.length).toBe(0);
    });

    it('should handle text node pagination', () => {
        const textNode = { type: PageNodeType.Text } as PageText;

        mockDomState.currentNode = textNode;
        mockDomState.completed = true;

        vi.mocked(paginateTextByWord).mockReturnValue(
            SplitResult.FullNodePlaced
        );

        Paginator.paginate(root, pageSize, config);

        expect(paginateTextByWord).toHaveBeenCalledWith(
            textNode,
            mockPageManager
        );
        expect(mockDomState.goToNextNode).toHaveBeenCalledOnce();
    });

    it('should handle element node pagination', () => {
        const elementNode = { type: PageNodeType.Element } as PageElement;

        mockDomState.currentNode = elementNode;
        mockDomState.completed = true;
        vi.mocked(paginateElementAcrossPages).mockReturnValue(
            SplitResult.FullNodePlaced
        );

        Paginator.paginate(root, pageSize, config);

        expect(paginateElementAcrossPages).toHaveBeenCalledWith(
            elementNode,
            mockPageManager
        );
        expect(mockDomState.goToNextNode).toHaveBeenCalledOnce();
    });

    it('should handle node skipping when pagination returns None', () => {
        const node = { type: PageNodeType.Element } as PageElement;

        mockDomState.currentNode = node;
        mockDomState.completed = true;
        vi.mocked(paginateElementAcrossPages).mockReturnValue(SplitResult.None);

        Paginator.paginate(root, pageSize, config);

        expect(vi.mocked(pageNodeToString)).toHaveBeenCalledWith(node);
        expect(mockDomState.goToNextNode).toHaveBeenCalledTimes(1);
        expect(
            mockDomState.goToNextSiblingOrParentSibling
        ).toHaveBeenCalledTimes(1);
    });

    it('should handle split children scenario', () => {
        const elementNode = { type: PageNodeType.Element } as PageElement;

        mockDomState.currentNode = elementNode;
        mockDomState.previousNode = {
            type: PageNodeType.Element,
        } as PageElement;
        mockDomState.completed = true;

        vi.mocked(paginateElementAcrossPages).mockReturnValue(
            SplitResult.SplitChildren
        );
        mockDomState.goToFirstChildOrNextNode.mockReturnValue({
            parentsTraversed: 1,
        });

        Paginator.paginate(root, pageSize, config);

        expect(mockPageManager.enterElement).toHaveBeenCalled();
    });

    it('should handle multiple parent traversals when placing full node', () => {
        const node = { type: PageNodeType.Element } as PageElement;

        mockDomState.currentNode = node;
        mockDomState.completed = true;
        vi.mocked(paginateElementAcrossPages).mockReturnValue(
            SplitResult.FullNodePlaced
        );
        mockDomState.goToNextSiblingOrParentSibling.mockReturnValue({
            parentsTraversed: 2,
        });

        Paginator.paginate(root, pageSize, config);

        expect(mockPageManager.leaveElement).toHaveBeenCalledTimes(2);
    });

    it('should leave the traversed parents when skipping a node', () => {
        const node = { type: PageNodeType.Element } as PageElement;

        mockDomState.currentNode = node;
        mockDomState.completed = true;
        vi.mocked(paginateElementAcrossPages).mockReturnValue(SplitResult.None);
        mockDomState.goToNextSiblingOrParentSibling.mockReturnValue({
            parentsTraversed: 2,
        });

        Paginator.paginate(root, pageSize, config);

        expect(mockPageManager.leaveElement).toHaveBeenCalledTimes(2);
    });

    it('should call afterVisitNode plugin hook after each node visit', () => {
        const afterVisitNode = vi.fn();
        config.plugins = [
            {
                name: 'test-plugin',
                order: 1,
                afterVisitNode,
            },
        ];

        // setup a node and make sure pagination completes after one iteration
        const node = { type: PageNodeType.Element } as PageElement;
        mockDomState.currentNode = node;
        mockDomState.completed = false;
        mockDomState.goToNextNode.mockImplementation(() => {
            mockDomState.completed = true;
        });
        vi.mocked(paginateElementAcrossPages).mockReturnValue(
            SplitResult.FullNodePlaced
        );

        Paginator.paginate(root, pageSize, config);

        expect(afterVisitNode).toHaveBeenCalledWith(
            config.id,
            SplitResult.FullNodePlaced,
            mockDomState,
            mockPageManager
        );
        expect(afterVisitNode).toHaveBeenCalledTimes(1);
    });

    it('should call beforePagination and afterPagination plugin hooks', () => {
        const beforePagination = vi.fn();
        const afterPagination = vi.fn();
        config.plugins = [
            {
                name: 'test-plugin',
                order: 1,
                beforePagination,
                afterPagination,
            },
        ];

        const node = { type: PageNodeType.Element } as PageElement;
        mockDomState.currentNode = node;
        mockDomState.completed = false;
        mockDomState.goToNextNode.mockImplementation(() => {
            mockDomState.completed = true;
        });

        vi.mocked(paginateElementAcrossPages).mockReturnValue(
            SplitResult.FullNodePlaced
        );

        Paginator.paginate(root, pageSize, config);

        expect(beforePagination).toHaveBeenCalledWith(
            config.id,
            mockDomState,
            mockPageManager
        );
        expect(beforePagination).toHaveBeenCalledTimes(1);
        expect(beforePagination).toHaveBeenCalledWith(
            config.id,
            mockDomState,
            mockPageManager
        );
        expect(beforePagination).toHaveBeenCalledBefore(afterPagination);

        expect(afterPagination).toHaveBeenCalledTimes(1);
        expect(afterPagination).toHaveBeenCalledWith(
            config.id,
            mockDomState,
            mockPageManager
        );
    });
});
