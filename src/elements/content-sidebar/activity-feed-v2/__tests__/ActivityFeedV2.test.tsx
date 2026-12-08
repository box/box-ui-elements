import * as React from 'react';

import { ActivityFeed } from '@box/activity-feed';

import { act, render, screen } from '../../../../test-utils/testing-library';
import ActivityFeedV2 from '..';
import CommentRangeDragCreateProvider from '../CommentRangeDragCreateProvider';
import type { ActivityFeedV2Props } from '../ActivityFeedV2';
import type { TaskModalV2Props } from '../task-modal-v2';
import type { CreateTaskCallback } from '../task-modal-v2/types';
import type { Comment } from '../../../../common/types/feed';
import type { TaskNew } from '../../../../common/types/tasks';
import { letPreviewSizeSettle } from './testUtils';

type EditorProps = React.ComponentProps<typeof ActivityFeed.Editor> & {
    isRichTextEnabled?: boolean;
};

const mockSerializeMentionMarkup = jest.fn((doc: unknown) => ({ hasMention: false, text: JSON.stringify(doc) }));
const mockSerializeMessageToMarkdown = jest.fn<string, [unknown]>(() => '');
const mockParseMessageMarkdown = jest.fn();

jest.mock('@box/threaded-annotations', () => ({
    AnnotationBadgeType: {
        Drawing: 'drawing',
        Frame: 'frame',
        Highlight: 'highlight',
        Point: 'point',
        Region: 'region',
    },
    isListNode: (node: { type?: string }) => node.type === 'bulletList' || node.type === 'orderedList',
    parseMessageMarkdown: (text: string) => mockParseMessageMarkdown(text),
    serializeMentionMarkup: (doc: unknown) => mockSerializeMentionMarkup(doc),
    serializeMessageToMarkdown: (doc: unknown) => mockSerializeMessageToMarkdown(doc),
}));

const mockScrollTo = jest.fn<boolean, [string, { block?: string }?]>(() => true);

type FilterMenuProps = { children?: React.ReactNode; hasActiveFilters?: boolean };
type FilterOptionProps = { checked?: boolean; onCheckedChange?: (checked: boolean) => void };
type RootProps = React.ComponentProps<typeof ActivityFeed.Root>;
type TaskListItemProps = {
    hasNextPage?: boolean;
    id: string;
    onLoadAllAssignee?: () => Promise<unknown>;
};
let lastThreadedAnnotationProps: {
    isHighlighted?: boolean;
    messages?: Array<{ id: string }>;
    onAnnotationBadgeClick?: (id: string) => void;
} = {};
let lastFilterMenuProps: FilterMenuProps = {};
let lastShowResolvedOptionProps: FilterOptionProps = {};
let lastMentionMeOptionProps: FilterOptionProps = {};
let lastEditorProps: Partial<EditorProps> = {};
let lastRootProps: Partial<RootProps> = {};
let lastTaskModalProps: Partial<TaskModalV2Props> = {};
let lastTaskItemProps: Partial<TaskListItemProps> = {};

jest.mock('../task-modal-v2', () => ({
    __esModule: true,
    default: (props: Partial<TaskModalV2Props>) => {
        lastTaskModalProps = props;
        return props.isOpen ? <div data-testid="task-modal-v2" /> : null;
    },
}));

jest.mock('@box/activity-feed', () => {
    const actual = jest.requireActual('@box/activity-feed');
    const ActivityFeedRoot = (props: Partial<RootProps>) => {
        lastRootProps = props;
        return (
            <div data-testid="activity-feed-root">
                {props.children}
                {props.areCommentsDisabled ? (
                    <div data-testid="activity-feed-comments-disabled">CommentsDisabled</div>
                ) : null}
            </div>
        );
    };
    const ActivityFeedList = ({ children }: { children: React.ReactNode }) => (
        <div data-testid="activity-feed-list">{children}</div>
    );
    ActivityFeedList.AppActivity = (props: { id: string }) => (
        <div data-testid={`app-activity-${props.id}`}>AppActivity</div>
    );
    ActivityFeedList.Task = (props: TaskListItemProps) => {
        lastTaskItemProps = props;
        return <div data-testid={`task-${props.id}`}>Task</div>;
    };
    ActivityFeedList.ThreadedAnnotation = (props: {
        isHighlighted?: boolean;
        messages?: Array<{ id: string }>;
        onAnnotationBadgeClick?: (id: string) => void;
    }) => {
        lastThreadedAnnotationProps = props;
        return <div data-testid={`threaded-annotation-${props.messages?.[0]?.id}`}>ThreadedAnnotation</div>;
    };
    ActivityFeedList.Version = (props: { id: string }) => <div data-testid={`version-${props.id}`}>Version</div>;
    const ActivityFeedEditor = (props: Partial<EditorProps>) => {
        lastEditorProps = props;
        return (
            <div data-testid="activity-feed-editor">
                <div contentEditable="true" data-testid="activity-feed-composer" suppressContentEditableWarning />
            </div>
        );
    };
    const ActivityFeedHeader = ({ children }: { children: React.ReactNode }) => (
        <div data-testid="activity-feed-header">{children}</div>
    );
    ActivityFeedHeader.Actions = ({ children }: { children: React.ReactNode }) => <div>{children}</div>;
    ActivityFeedHeader.FilterMenu = (props: FilterMenuProps) => {
        lastFilterMenuProps = props;
        return <div data-testid="filter-menu">{props.children}</div>;
    };
    ActivityFeedHeader.ShowResolvedOption = (props: FilterOptionProps) => {
        lastShowResolvedOptionProps = props;
        return <div data-testid="show-resolved-option">{String(props.checked)}</div>;
    };
    ActivityFeedHeader.MentionMeOption = (props: FilterOptionProps) => {
        lastMentionMeOptionProps = props;
        return <div data-testid="mention-me-option">{String(props.checked)}</div>;
    };
    ActivityFeedHeader.TaskButton = () => <div data-testid="task-button" />;

    return {
        ...actual,
        ActivityFeed: {
            Editor: ActivityFeedEditor,
            Header: ActivityFeedHeader,
            List: ActivityFeedList,
            Root: ActivityFeedRoot,
        },
        useActivityFeedScroll: () => ({ scrollTo: mockScrollTo }),
    };
});

const mockCurrentUser: ActivityFeedV2Props['currentUser'] = {
    id: 'user-1',
    name: 'Current User',
    type: 'user',
};

const mockFileWithCommentPermission: NonNullable<ActivityFeedV2Props['file']> = {
    id: '12345',
    permissions: { can_comment: true },
};

const mockComment: Comment = {
    created_at: '2024-01-01T00:00:00Z',
    created_by: { id: '2', name: 'Commenter', type: 'user' },
    id: 'comment-1',
    message: '',
    modified_at: '2024-01-01T00:00:00Z',
    permissions: { can_delete: true, can_edit: true, can_reply: true, can_resolve: false },
    tagged_message: 'Hello world',
    type: 'comment',
};

const mockAnnotation = {
    created_at: '2024-02-01T00:00:00Z',
    created_by: { id: '3', name: 'Annotator', type: 'user' },
    description: { message: 'Annotation text' },
    file_version: { id: 'fv-1', type: 'version', version_number: '1' },
    id: 'annotation-1',
    modified_at: '2024-02-01T00:00:00Z',
    modified_by: { id: '3', name: 'Annotator', type: 'user' },
    permissions: { can_delete: true, can_edit: true, can_reply: true, can_resolve: true },
    target: { location: { type: 'page', value: 1 }, type: 'point', x: 0, y: 0 },
    type: 'annotation',
};

const mockTask: TaskNew = {
    assigned_to: { entries: [], limit: 20, next_marker: null },
    completion_rule: 'ALL_ASSIGNEES',
    created_at: '2024-03-01T00:00:00Z',
    created_by: {
        id: 'tc',
        role: 'CREATOR',
        status: 'NOT_STARTED',
        target: { id: 'user-1', name: 'Current User', type: 'user' },
        type: 'task_collaborator',
    },
    description: 'Review document',
    id: 'task-1',
    permissions: {
        can_create_task_collaborator: false,
        can_create_task_link: false,
        can_delete: true,
        can_update: true,
    },
    status: 'NOT_STARTED',
    task_links: { entries: [], limit: 20, next_marker: null },
    task_type: 'GENERAL',
    type: 'task',
};

const mockVersion = {
    action_type: 'created',
    created_at: '2024-04-01T00:00:00Z',
    id: 'version-1',
    modified_by: { id: '4', name: 'Uploader', type: 'user' },
    type: 'file_version',
    version_number: '3',
};

const mockAppActivity = {
    activity_template: { id: 'tmpl-1', type: 'activity_template' },
    app: { icon_url: 'icon.png', id: 'app-1', name: 'Slack', type: 'app' },
    created_at: '2024-05-01T00:00:00Z',
    created_by: { id: '5', name: 'Bot', type: 'user' },
    id: 'app-activity-1',
    permissions: { can_delete: false },
    rendered_text: 'Shared in #general',
    type: 'app_activity',
};

const feedItems = [
    mockComment,
    mockAnnotation,
    mockTask,
    mockVersion,
    mockAppActivity,
] as ActivityFeedV2Props['feedItems'];

describe('elements/content-sidebar/activity-feed-v2/ActivityFeedV2', () => {
    beforeEach(() => {
        mockScrollTo.mockReturnValue(true);
        lastFilterMenuProps = {};
        lastShowResolvedOptionProps = {};
        lastMentionMeOptionProps = {};
        lastEditorProps = {};
        lastRootProps = {};
        lastTaskModalProps = {};
        lastTaskItemProps = {};
        mockSerializeMentionMarkup.mockImplementation((doc: unknown) => ({
            hasMention: false,
            text: JSON.stringify(doc),
        }));
        mockSerializeMessageToMarkdown.mockReset();
        mockParseMessageMarkdown.mockReset();
    });

    afterEach(() => {
        jest.clearAllMocks();
    });

    test('should render the ActivityFeed root, list, and editor when feedItems is provided', () => {
        render(
            <ActivityFeedV2
                currentUser={mockCurrentUser}
                feedItems={[] as ActivityFeedV2Props['feedItems']}
                file={mockFileWithCommentPermission}
            />,
        );

        expect(lastRootProps.areCommentsDisabled).toBe(false);
        expect(screen.getByTestId('activity-feed-root')).toBeVisible();
        expect(screen.getByTestId('activity-feed-list')).toBeVisible();
        expect(screen.getByTestId('activity-feed-editor')).toBeVisible();
    });

    test.each`
        description                   | file
        ${'can_comment is false'}     | ${{ id: '12345', permissions: { can_comment: false } }}
        ${'file is missing'}          | ${undefined}
        ${'permissions are missing'}  | ${{ id: '12345' }}
        ${'can_comment is undefined'} | ${{ id: '12345', permissions: {} }}
    `('should replace the editor with CommentsDisabled when $description', ({ file }) => {
        render(
            <ActivityFeedV2
                currentUser={mockCurrentUser}
                feedItems={[] as ActivityFeedV2Props['feedItems']}
                file={file}
            />,
        );

        expect(lastRootProps.areCommentsDisabled).toBe(true);
        expect(screen.getByTestId('activity-feed-comments-disabled')).toBeVisible();
        expect(screen.queryByTestId('activity-feed-editor')).not.toBeInTheDocument();
    });

    test('should tag the feed wrapper with resin feature and fileid', () => {
        const { container } = render(
            <ActivityFeedV2
                currentUser={mockCurrentUser}
                feedItems={[] as ActivityFeedV2Props['feedItems']}
                file={{ id: '12345' }}
            />,
        );

        expect(container.firstChild).toHaveAttribute('data-resin-feature', 'activityfeedv2');
        expect(container.firstChild).toHaveAttribute('data-resin-fileid', '12345');
    });

    test('should not render the list when feedItems is undefined', () => {
        render(<ActivityFeedV2 currentUser={mockCurrentUser} />);
        expect(screen.queryByTestId('activity-feed-list')).not.toBeInTheDocument();
    });

    test('should render comment feed items as ThreadedAnnotation', () => {
        render(
            <ActivityFeedV2
                currentUser={mockCurrentUser}
                feedItems={[mockComment] as ActivityFeedV2Props['feedItems']}
            />,
        );

        expect(screen.getByTestId('threaded-annotation-comment-1')).toBeVisible();
    });

    test('should render annotation feed items as ThreadedAnnotation', () => {
        render(
            <ActivityFeedV2
                currentUser={mockCurrentUser}
                feedItems={[mockAnnotation] as ActivityFeedV2Props['feedItems']}
            />,
        );

        expect(screen.getByTestId('threaded-annotation-annotation-1')).toBeVisible();
    });

    test('should render task feed items', () => {
        render(
            <ActivityFeedV2
                currentUser={mockCurrentUser}
                feedItems={[mockTask] as unknown as ActivityFeedV2Props['feedItems']}
            />,
        );

        expect(screen.getByTestId('task-task-1')).toBeVisible();
    });

    describe('task assignee loading', () => {
        // First page of assignees is partial (next_marker set), so hasNextPage is passed as true
        // to the Task item (which is what makes the real AssigneeList offer "Show more")
        const taskWithMoreAssignees = {
            ...mockTask,
            assigned_to: {
                entries: [
                    {
                        id: 'assignment-1',
                        permissions: { can_delete: true, can_update: true },
                        role: 'ASSIGNEE',
                        status: 'NOT_STARTED',
                        target: { id: 'user-2', name: 'Assignee One', type: 'user' },
                        type: 'task_collaborator',
                    },
                ],
                limit: 20,
                next_marker: 'marker-1',
            },
        };

        test('should fetch and transform the full assignee list when onLoadAllAssignee fires', async () => {
            const getTaskCollaborators = jest.fn().mockResolvedValue({
                entries: [
                    {
                        id: 'assignment-1',
                        permissions: { can_delete: true, can_update: true },
                        role: 'ASSIGNEE',
                        status: 'NOT_STARTED',
                        target: { id: 'user-2', name: 'Assignee One', type: 'user' },
                        type: 'task_collaborator',
                    },
                    {
                        completed_at: '2024-03-02T00:00:00Z',
                        id: 'assignment-2',
                        permissions: { can_delete: false, can_update: false },
                        role: 'ASSIGNEE',
                        status: 'COMPLETED',
                        target: { id: 'user-3', name: 'Assignee Two', type: 'user' },
                        type: 'task_collaborator',
                    },
                ],
                limit: 1000,
                next_marker: null,
            });
            render(
                <ActivityFeedV2
                    currentUser={mockCurrentUser}
                    feedItems={[taskWithMoreAssignees] as unknown as ActivityFeedV2Props['feedItems']}
                    getTaskCollaborators={getTaskCollaborators}
                />,
            );

            expect(lastTaskItemProps.hasNextPage).toBe(true);

            const result = await lastTaskItemProps.onLoadAllAssignee?.();

            expect(getTaskCollaborators).toHaveBeenCalledWith(taskWithMoreAssignees);
            expect(result).toEqual([
                expect.objectContaining({ id: 'user-2', name: 'Assignee One', status: 'NOT_STARTED' }),
                expect.objectContaining({
                    completedAt: new Date('2024-03-02T00:00:00Z').getTime(),
                    id: 'user-3',
                    name: 'Assignee Two',
                    status: 'COMPLETED',
                }),
            ]);
        });

        const fullAssigneeCollection = {
            entries: [
                {
                    id: 'assignment-1',
                    permissions: { can_delete: true, can_update: true },
                    role: 'ASSIGNEE',
                    status: 'NOT_STARTED',
                    target: { id: 'user-2', name: 'Assignee One', type: 'user' },
                    type: 'task_collaborator',
                },
                {
                    id: 'assignment-2',
                    permissions: { can_delete: false, can_update: false },
                    role: 'ASSIGNEE',
                    status: 'COMPLETED',
                    target: { id: 'user-3', name: 'Assignee Two', type: 'user' },
                    type: 'task_collaborator',
                },
            ],
            limit: 1000,
            next_marker: null,
        };

        test('should resolve avatar urls for assignees revealed by onLoadAllAssignee', async () => {
            const getTaskCollaborators = jest.fn().mockResolvedValue(fullAssigneeCollection);
            const avatarUrlsByUserId: Record<string, string> = {
                'user-2': 'https://example.com/avatar-2.png',
                'user-3': 'https://example.com/avatar-3.png',
            };
            const getAvatarUrl = jest.fn(async (userId: string) => avatarUrlsByUserId[userId] ?? null);
            render(
                <ActivityFeedV2
                    currentUser={mockCurrentUser}
                    feedItems={[taskWithMoreAssignees] as unknown as ActivityFeedV2Props['feedItems']}
                    getAvatarUrl={getAvatarUrl}
                    getTaskCollaborators={getTaskCollaborators}
                />,
            );

            // Let useAvatarUrls resolve the first-page ids (author user-1, assignee user-2)
            await act(() => Promise.resolve());
            getAvatarUrl.mockClear();

            const result = await lastTaskItemProps.onLoadAllAssignee?.();

            // Only user-3 was missing from the avatar map; user-2 was already resolved
            expect(getAvatarUrl.mock.calls.map(([id]) => id)).toEqual(['user-3']);
            expect(result).toEqual([
                expect.objectContaining({ avatarUrl: 'https://example.com/avatar-2.png', id: 'user-2' }),
                expect.objectContaining({ avatarUrl: 'https://example.com/avatar-3.png', id: 'user-3' }),
            ]);
        });

        test('should fall back to initials (no avatarUrl) when getAvatarUrl rejects for a revealed assignee', async () => {
            const getTaskCollaborators = jest.fn().mockResolvedValue(fullAssigneeCollection);
            const avatarError = new Error('avatar service down');
            const getAvatarUrl = jest.fn().mockRejectedValue(avatarError);
            const consoleWarnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
            render(
                <ActivityFeedV2
                    currentUser={mockCurrentUser}
                    feedItems={[taskWithMoreAssignees] as unknown as ActivityFeedV2Props['feedItems']}
                    getAvatarUrl={getAvatarUrl}
                    getTaskCollaborators={getTaskCollaborators}
                />,
            );
            await act(() => Promise.resolve());

            const result = await lastTaskItemProps.onLoadAllAssignee?.();

            expect(result).toEqual([
                expect.objectContaining({ avatarUrl: undefined, id: 'user-2' }),
                expect.objectContaining({ avatarUrl: undefined, id: 'user-3' }),
            ]);
            expect(consoleWarnSpy).toHaveBeenCalledWith(
                'ActivityFeedV2: failed to load avatar for user "user-2"',
                avatarError,
            );
            expect(consoleWarnSpy).toHaveBeenCalledWith(
                'ActivityFeedV2: failed to load avatar for user "user-3"',
                avatarError,
            );
            consoleWarnSpy.mockRestore();
        });

        test('should omit onLoadAllAssignee when getTaskCollaborators is not provided', () => {
            render(
                <ActivityFeedV2
                    currentUser={mockCurrentUser}
                    feedItems={[taskWithMoreAssignees] as unknown as ActivityFeedV2Props['feedItems']}
                />,
            );

            expect(lastTaskItemProps.hasNextPage).toBe(true);
            expect(lastTaskItemProps.onLoadAllAssignee).toBeUndefined();
        });

        test('should log and rethrow when getTaskCollaborators rejects so AssigneeList can show its error state', async () => {
            const loadError = new Error('network failure');
            const getTaskCollaborators = jest.fn().mockRejectedValue(loadError);
            const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
            render(
                <ActivityFeedV2
                    currentUser={mockCurrentUser}
                    feedItems={[taskWithMoreAssignees] as unknown as ActivityFeedV2Props['feedItems']}
                    getTaskCollaborators={getTaskCollaborators}
                />,
            );

            await expect(lastTaskItemProps.onLoadAllAssignee?.()).rejects.toThrow('network failure');

            expect(consoleSpy).toHaveBeenCalledWith(
                'ActivityFeedV2: failed to load assignees for task "task-1"',
                loadError,
            );
            consoleSpy.mockRestore();
        });
    });

    test('should render version feed items alongside other items', () => {
        render(
            <ActivityFeedV2
                currentUser={mockCurrentUser}
                feedItems={[mockComment, mockVersion] as ActivityFeedV2Props['feedItems']}
            />,
        );

        expect(screen.getByTestId('version-version-1')).toBeVisible();
    });

    test('should suppress version-only feeds so the empty state can render', () => {
        render(
            <ActivityFeedV2
                currentUser={mockCurrentUser}
                feedItems={[mockVersion] as ActivityFeedV2Props['feedItems']}
            />,
        );

        expect(screen.queryByTestId('version-version-1')).not.toBeInTheDocument();
        expect(screen.getByTestId('activity-feed-list').children).toHaveLength(0);
    });

    test('should keep version rows when filters dropped other items', () => {
        const resolvedComment = { ...mockComment, id: 'resolved-1', status: 'resolved' };
        render(
            <ActivityFeedV2
                currentUser={mockCurrentUser}
                feedItems={[resolvedComment, mockVersion] as ActivityFeedV2Props['feedItems']}
            />,
        );

        expect(screen.queryByTestId('threaded-annotation-resolved-1')).not.toBeInTheDocument();
        expect(screen.getByTestId('version-version-1')).toBeVisible();
    });

    test('should render app activity feed items', () => {
        render(
            <ActivityFeedV2
                currentUser={mockCurrentUser}
                feedItems={[mockAppActivity] as ActivityFeedV2Props['feedItems']}
            />,
        );

        expect(screen.getByTestId('app-activity-app-activity-1')).toBeVisible();
    });

    test('should render all feed item types together', () => {
        render(<ActivityFeedV2 currentUser={mockCurrentUser} feedItems={feedItems} />);

        expect(screen.getByTestId('threaded-annotation-comment-1')).toBeVisible();
        expect(screen.getByTestId('threaded-annotation-annotation-1')).toBeVisible();
        expect(screen.getByTestId('task-task-1')).toBeVisible();
        expect(screen.getByTestId('version-version-1')).toBeVisible();
        expect(screen.getByTestId('app-activity-app-activity-1')).toBeVisible();
    });

    test('should skip unknown feed item types', () => {
        const unknownItem = { type: 'unknown', id: 'unknown-1' };
        render(
            <ActivityFeedV2
                currentUser={mockCurrentUser}
                feedItems={[unknownItem, mockComment] as ActivityFeedV2Props['feedItems']}
            />,
        );

        expect(screen.getByTestId('threaded-annotation-comment-1')).toBeVisible();
        expect(screen.getByTestId('activity-feed-list').children).toHaveLength(1);
    });

    test('should hide resolved comments by default (showResolved is false)', () => {
        const resolvedComment = {
            ...mockComment,
            id: 'resolved-1',
            status: 'resolved',
        };
        render(
            <ActivityFeedV2
                currentUser={mockCurrentUser}
                feedItems={[mockComment, resolvedComment] as ActivityFeedV2Props['feedItems']}
            />,
        );

        expect(screen.getByTestId('threaded-annotation-comment-1')).toBeVisible();
        expect(screen.queryByTestId('threaded-annotation-resolved-1')).not.toBeInTheDocument();
    });

    test('should hide resolved annotations by default', () => {
        const resolvedAnnotation = {
            ...mockAnnotation,
            id: 'resolved-ann-1',
            status: 'resolved',
        };
        render(
            <ActivityFeedV2
                currentUser={mockCurrentUser}
                feedItems={[mockAnnotation, resolvedAnnotation] as ActivityFeedV2Props['feedItems']}
            />,
        );

        expect(screen.getByTestId('threaded-annotation-annotation-1')).toBeVisible();
        expect(screen.queryByTestId('threaded-annotation-resolved-ann-1')).not.toBeInTheDocument();
    });

    test('should always show tasks, versions, and app activities regardless of filter state', () => {
        render(
            <ActivityFeedV2
                currentUser={mockCurrentUser}
                feedItems={[mockTask, mockVersion, mockAppActivity] as ActivityFeedV2Props['feedItems']}
            />,
        );

        expect(screen.getByTestId('task-task-1')).toBeVisible();
        expect(screen.getByTestId('version-version-1')).toBeVisible();
        expect(screen.getByTestId('app-activity-app-activity-1')).toBeVisible();
    });

    test('should not render TaskButton when hasTasks is false', () => {
        render(
            <ActivityFeedV2
                currentUser={mockCurrentUser}
                feedItems={[] as ActivityFeedV2Props['feedItems']}
                hasTasks={false}
            />,
        );

        expect(screen.getByTestId('activity-feed-root')).toBeVisible();
    });

    describe('mention popover behavior', () => {
        test('should pass allowEmptyQuery=true so the popover opens on @ before any character is typed', () => {
            render(
                <ActivityFeedV2
                    currentUser={mockCurrentUser}
                    feedItems={[] as ActivityFeedV2Props['feedItems']}
                    file={mockFileWithCommentPermission}
                />,
            );

            expect(lastEditorProps.userSelectorProps?.allowEmptyQuery).toBe(true);
        });

        test('should report every mentioned user as a collaborator so the invite popover never opens', async () => {
            render(
                <ActivityFeedV2
                    currentUser={mockCurrentUser}
                    feedItems={[] as ActivityFeedV2Props['feedItems']}
                    file={mockFileWithCommentPermission}
                />,
            );

            const { fetchCollaboratorState } = lastRootProps.mentionContext ?? {};
            await expect(fetchCollaboratorState?.({ email: 'a@box.com', id: 1, name: 'A', value: '1' })).resolves.toBe(
                true,
            );
        });

        test('should return an empty array from fetchUsers when getMentionAsync is not provided', async () => {
            render(
                <ActivityFeedV2
                    currentUser={mockCurrentUser}
                    feedItems={[] as ActivityFeedV2Props['feedItems']}
                    file={mockFileWithCommentPermission}
                />,
            );

            await expect(lastEditorProps.userSelectorProps?.fetchUsers?.('alice')).resolves.toEqual([]);
        });

        test('should return an empty array from fetchUsers when getMentionAsync rejects', async () => {
            const getMentionAsync = jest.fn().mockRejectedValue(new Error('API error'));
            render(
                <ActivityFeedV2
                    currentUser={mockCurrentUser}
                    feedItems={[] as ActivityFeedV2Props['feedItems']}
                    file={mockFileWithCommentPermission}
                    getMentionAsync={getMentionAsync}
                />,
            );

            await expect(lastEditorProps.userSelectorProps?.fetchUsers?.('alice')).resolves.toEqual([]);
            expect(getMentionAsync).toHaveBeenCalledWith('alice');
        });

        test('should skip the API call when fetchUsers is invoked with an empty query', async () => {
            const getMentionAsync = jest
                .fn()
                .mockResolvedValue([{ id: '1', item: { id: '1', name: 'foo', type: 'user' }, name: 'foo' }]);
            render(
                <ActivityFeedV2
                    currentUser={mockCurrentUser}
                    feedItems={[] as ActivityFeedV2Props['feedItems']}
                    file={mockFileWithCommentPermission}
                    getMentionAsync={getMentionAsync}
                />,
            );

            const result = await lastEditorProps.userSelectorProps?.fetchUsers?.('');

            expect(getMentionAsync).not.toHaveBeenCalled();
            expect(result).toEqual([]);
        });

        test('should skip the API call when fetchUsers is invoked with a whitespace-only query', async () => {
            const getMentionAsync = jest
                .fn()
                .mockResolvedValue([{ id: '1', item: { id: '1', name: 'foo', type: 'user' }, name: 'foo' }]);
            render(
                <ActivityFeedV2
                    currentUser={mockCurrentUser}
                    feedItems={[] as ActivityFeedV2Props['feedItems']}
                    file={mockFileWithCommentPermission}
                    getMentionAsync={getMentionAsync}
                />,
            );

            const result = await lastEditorProps.userSelectorProps?.fetchUsers?.('   ');

            expect(getMentionAsync).not.toHaveBeenCalled();
            expect(result).toEqual([]);
        });

        test('should call getMentionAsync with the trimmed value and map SelectorItem.item email into contacts', async () => {
            const getMentionAsync = jest.fn().mockResolvedValue([
                {
                    id: '7',
                    item: { email: 'a@b.com', id: '7', login: 'a@b.com', name: 'Alice', type: 'user' },
                    name: 'Alice',
                },
                {
                    id: '8',
                    item: { email: 'bob@b.com', id: '8', login: 'bob@b.com', name: 'Bob', type: 'user' },
                    name: 'Bob',
                },
            ]);
            render(
                <ActivityFeedV2
                    currentUser={mockCurrentUser}
                    feedItems={[] as ActivityFeedV2Props['feedItems']}
                    file={mockFileWithCommentPermission}
                    getMentionAsync={getMentionAsync}
                />,
            );

            const result = await lastEditorProps.userSelectorProps?.fetchUsers?.('  al  ');

            expect(getMentionAsync).toHaveBeenCalledWith('al');
            expect(result).toEqual([
                { email: 'a@b.com', id: 7, name: 'Alice', type: 'user', value: '7' },
                { email: 'bob@b.com', id: 8, name: 'Bob', type: 'user', value: '8' },
            ]);
        });

        test('should map mention contacts with empty email when SelectorItem.item.email is missing', async () => {
            const getMentionAsync = jest.fn().mockResolvedValue([
                {
                    id: '11',
                    item: { id: '11', login: 'login-only@b.com', name: 'Carol', type: 'user' },
                    name: 'Carol',
                },
            ]);
            render(
                <ActivityFeedV2
                    currentUser={mockCurrentUser}
                    feedItems={[] as ActivityFeedV2Props['feedItems']}
                    file={mockFileWithCommentPermission}
                    getMentionAsync={getMentionAsync}
                />,
            );

            const result = await lastEditorProps.userSelectorProps?.fetchUsers?.('car');

            expect(result).toEqual([{ email: '', id: 11, name: 'Carol', type: 'user', value: '11' }]);
        });

        test('should render the V1-style start prompt via renderEmpty when value is empty', () => {
            render(
                <ActivityFeedV2
                    currentUser={mockCurrentUser}
                    feedItems={[] as ActivityFeedV2Props['feedItems']}
                    file={mockFileWithCommentPermission}
                />,
            );

            const empty = lastEditorProps.userSelectorProps?.renderEmpty?.('');
            render(<>{empty}</>);

            expect(screen.getByText('Mention someone to notify them')).toBeVisible();
        });

        test('should render the V1-style start prompt via renderEmpty when value is whitespace-only', () => {
            render(
                <ActivityFeedV2
                    currentUser={mockCurrentUser}
                    feedItems={[] as ActivityFeedV2Props['feedItems']}
                    file={mockFileWithCommentPermission}
                />,
            );

            const empty = lastEditorProps.userSelectorProps?.renderEmpty?.('   ');
            render(<>{empty}</>);

            expect(screen.getByText('Mention someone to notify them')).toBeVisible();
        });

        test('should render the no-users-found message via renderEmpty when value is non-empty', () => {
            render(
                <ActivityFeedV2
                    currentUser={mockCurrentUser}
                    feedItems={[] as ActivityFeedV2Props['feedItems']}
                    file={mockFileWithCommentPermission}
                />,
            );

            const empty = lastEditorProps.userSelectorProps?.renderEmpty?.('xyz');
            render(<>{empty}</>);

            expect(screen.getByText('No users found')).toBeVisible();
        });
    });

    describe('comment posting', () => {
        test('should call onCommentCreate with trimmed text when the editor posts content', async () => {
            mockSerializeMentionMarkup.mockReturnValue({ hasMention: true, text: '   hello world   ' });
            const onCommentCreate = jest.fn();
            render(
                <ActivityFeedV2
                    currentUser={mockCurrentUser}
                    feedItems={[] as ActivityFeedV2Props['feedItems']}
                    file={mockFileWithCommentPermission}
                    onCommentCreate={onCommentCreate}
                />,
            );

            await lastEditorProps.onPost?.({ type: 'doc', content: [] });

            expect(onCommentCreate).toHaveBeenCalledWith('hello world', true);
        });

        test('should skip onCommentCreate when the trimmed text is empty', async () => {
            mockSerializeMentionMarkup.mockReturnValue({ hasMention: false, text: '   \n\t   ' });
            const onCommentCreate = jest.fn();
            render(
                <ActivityFeedV2
                    currentUser={mockCurrentUser}
                    feedItems={[] as ActivityFeedV2Props['feedItems']}
                    file={mockFileWithCommentPermission}
                    onCommentCreate={onCommentCreate}
                />,
            );

            await lastEditorProps.onPost?.({ type: 'doc', content: [] });

            expect(onCommentCreate).not.toHaveBeenCalled();
        });
    });

    describe('isRichTextEnabled', () => {
        test('should pass isRichTextEnabled to ActivityFeed.Editor', () => {
            render(
                <ActivityFeedV2
                    currentUser={mockCurrentUser}
                    feedItems={[] as ActivityFeedV2Props['feedItems']}
                    file={mockFileWithCommentPermission}
                    isRichTextEnabled
                />,
            );

            expect(lastEditorProps.isRichTextEnabled).toBe(true);
        });

        test('should default isRichTextEnabled to false on ActivityFeed.Editor', () => {
            render(
                <ActivityFeedV2
                    currentUser={mockCurrentUser}
                    feedItems={[] as ActivityFeedV2Props['feedItems']}
                    file={mockFileWithCommentPermission}
                />,
            );

            expect(lastEditorProps.isRichTextEnabled).toBe(false);
        });

        test('should call onCommentCreate with markdown text when isRichTextEnabled is true', async () => {
            mockSerializeMentionMarkup.mockReturnValue({ hasMention: true, text: 'plain-markup' });
            mockSerializeMessageToMarkdown.mockReturnValue('  **hello**  ');
            const onCommentCreate = jest.fn();
            const content = { type: 'doc', content: [] };
            render(
                <ActivityFeedV2
                    currentUser={mockCurrentUser}
                    feedItems={[] as ActivityFeedV2Props['feedItems']}
                    file={mockFileWithCommentPermission}
                    isRichTextEnabled
                    onCommentCreate={onCommentCreate}
                />,
            );

            await lastEditorProps.onPost?.(content);

            expect(mockSerializeMessageToMarkdown).toHaveBeenCalledWith(content);
            expect(onCommentCreate).toHaveBeenCalledWith('**hello**', true);
        });

        test('should skip onCommentCreate when markdown text is whitespace', async () => {
            mockSerializeMessageToMarkdown.mockReturnValue('  \n\t  ');
            const onCommentCreate = jest.fn();
            render(
                <ActivityFeedV2
                    currentUser={mockCurrentUser}
                    feedItems={[] as ActivityFeedV2Props['feedItems']}
                    file={mockFileWithCommentPermission}
                    isRichTextEnabled
                    onCommentCreate={onCommentCreate}
                />,
            );

            await lastEditorProps.onPost?.({ type: 'doc', content: [] });

            expect(onCommentCreate).not.toHaveBeenCalled();
        });
    });

    const createRangeViewer = () => {
        const listeners: Record<string, ((payload: unknown) => void) | undefined> = {};
        const viewer = {
            addListener: jest.fn((event: string, handler: (payload: unknown) => void) => {
                listeners[event] = handler;
            }),
            emit: jest.fn(),
            removeListener: jest.fn((event: string) => {
                delete listeners[event];
            }),
        };
        return {
            commitDrag: (payload: unknown) => listeners.comment_range_draft_change?.(payload),
            dragCreate: (payload: unknown) => listeners.comment_range_compose?.(payload),
            dismissDraft: () => listeners.comment_range_draft_dismiss?.(undefined),
            getViewer: () => viewer,
            rangeEmits: () =>
                viewer.emit.mock.calls.filter(([event]) => String(event).startsWith('comment_range_draft')),
            viewer,
        };
    };

    describe('media timestamp', () => {
        const mountMedia = (tag: 'video' | 'audio' = 'video', currentTime: number = 0) => {
            const container = document.createElement('div');
            container.className = 'bp-media-container';
            const media = document.createElement(tag);
            Object.defineProperty(media, 'currentTime', {
                configurable: true,
                value: currentTime,
                writable: true,
            });
            Object.defineProperty(media, 'paused', { configurable: true, value: true, writable: true });
            media.pause = jest.fn();
            container.appendChild(media);
            document.body.appendChild(container);
            return { cleanup: () => container.remove(), media };
        };

        const mountVideo = (currentTime: number = 0) => {
            const { cleanup, media } = mountMedia('video', currentTime);
            return { cleanup, video: media };
        };

        test('should not pass videoTimestamp when file is not a video or audio', () => {
            const { cleanup } = mountVideo();
            try {
                render(
                    <ActivityFeedV2
                        currentUser={mockCurrentUser}
                        feedItems={[] as ActivityFeedV2Props['feedItems']}
                        file={{ extension: 'pdf', file_version: { id: '1' }, permissions: { can_comment: true } }}
                        isTimestampedCommentsEnabled
                    />,
                );
                expect(lastEditorProps.videoTimestamp).toBeUndefined();
            } finally {
                cleanup();
            }
        });

        test('should not pass videoTimestamp when isTimestampedCommentsEnabled is false', () => {
            const { cleanup } = mountVideo();
            try {
                render(
                    <ActivityFeedV2
                        currentUser={mockCurrentUser}
                        feedItems={[] as ActivityFeedV2Props['feedItems']}
                        file={{ extension: 'mp4', file_version: { id: '1' }, permissions: { can_comment: true } }}
                    />,
                );
                expect(lastEditorProps.videoTimestamp).toBeUndefined();
            } finally {
                cleanup();
            }
        });

        test('should pass videoTimestamp with default 0:00 for videos when enabled', () => {
            const { cleanup } = mountVideo();
            try {
                render(
                    <ActivityFeedV2
                        currentUser={mockCurrentUser}
                        feedItems={[] as ActivityFeedV2Props['feedItems']}
                        file={{ extension: 'mp4', file_version: { id: '1' }, permissions: { can_comment: true } }}
                        isTimestampedCommentsEnabled
                    />,
                );
                expect(lastEditorProps.videoTimestamp).toEqual({
                    formattedTimestamp: '0:00',
                    isPressed: false,
                    onPressedChange: expect.any(Function),
                });
            } finally {
                cleanup();
            }
        });

        test('should prepend timestamp markup to posted text when toggle is pressed', async () => {
            const { cleanup, video } = mountVideo();
            const { getViewer, rangeEmits } = createRangeViewer();
            mockSerializeMentionMarkup.mockReturnValue({ hasMention: false, text: 'great frame' });
            const onCommentCreate = jest.fn();
            try {
                render(
                    <ActivityFeedV2
                        currentUser={mockCurrentUser}
                        feedItems={[] as ActivityFeedV2Props['feedItems']}
                        file={{ extension: 'mp4', file_version: { id: '99' }, permissions: { can_comment: true } }}
                        getViewer={getViewer}
                        isTimestampedCommentsEnabled
                        onCommentCreate={onCommentCreate}
                    />,
                );
                Object.defineProperty(video, 'currentTime', { configurable: true, value: 8.055, writable: true });
                await act(async () => {
                    lastEditorProps.videoTimestamp?.onPressedChange(true);
                });
                await act(async () => {
                    await lastEditorProps.onPost?.({ type: 'doc', content: [] });
                });
                expect(onCommentCreate).toHaveBeenCalledWith('#[timestamp:8055,versionId:99] great frame', false);
                expect(lastEditorProps.videoTimestamp?.isPressed).toBe(false);
                expect(rangeEmits()).toEqual([]);
            } finally {
                cleanup();
            }
        });

        test('should post the original text when the toggle is not pressed', async () => {
            const { cleanup } = mountVideo();
            mockSerializeMentionMarkup.mockReturnValue({ hasMention: false, text: 'plain comment' });
            const onCommentCreate = jest.fn();
            try {
                render(
                    <ActivityFeedV2
                        currentUser={mockCurrentUser}
                        feedItems={[] as ActivityFeedV2Props['feedItems']}
                        file={{ extension: 'mp4', file_version: { id: '99' }, permissions: { can_comment: true } }}
                        isTimestampedCommentsEnabled
                        onCommentCreate={onCommentCreate}
                    />,
                );
                await act(async () => {
                    await lastEditorProps.onPost?.({ type: 'doc', content: [] });
                });
                expect(onCommentCreate).toHaveBeenCalledWith('plain comment', false);
            } finally {
                cleanup();
            }
        });

        describe('while a previous version is previewed', () => {
            const previousVersionViewer = {
                addListener: jest.fn(),
                emit: jest.fn(),
                isDestroyed: () => false,
                removeListener: jest.fn(),
            };
            const getPreview = () => ({
                getCurrentFile: () => ({ file_version: { id: '1' } }),
                getCurrentViewer: () => previousVersionViewer,
            });

            test('should not show the timestamp toggle', () => {
                const { cleanup } = mountVideo();
                try {
                    render(
                        <ActivityFeedV2
                            currentUser={mockCurrentUser}
                            feedItems={[] as ActivityFeedV2Props['feedItems']}
                            file={{ extension: 'mp4', file_version: { id: '99' }, permissions: { can_comment: true } }}
                            getPreview={getPreview}
                            isTimestampedCommentsEnabled
                        />,
                    );
                    expect(lastEditorProps.videoTimestamp).toBeUndefined();
                } finally {
                    cleanup();
                }
            });

            test('should show the timestamp toggle as soon as the previous version viewer is destroyed', () => {
                jest.useFakeTimers();
                const { cleanup } = mountVideo();
                let isDestroyed = false;
                let previewedVersionId = '1';
                const destroyableViewer = { ...previousVersionViewer, isDestroyed: () => isDestroyed };
                try {
                    render(
                        <ActivityFeedV2
                            currentUser={mockCurrentUser}
                            feedItems={[] as ActivityFeedV2Props['feedItems']}
                            file={{ extension: 'mp4', file_version: { id: '99' }, permissions: { can_comment: true } }}
                            getPreview={() => ({
                                getCurrentFile: () => ({ file_version: { id: previewedVersionId } }),
                                getCurrentViewer: () => (isDestroyed ? null : destroyableViewer),
                            })}
                            isTimestampedCommentsEnabled
                        />,
                    );
                    expect(lastEditorProps.videoTimestamp).toBeUndefined();

                    isDestroyed = true;
                    previewedVersionId = '99';
                    act(() => {
                        jest.advanceTimersByTime(100);
                    });

                    expect(lastEditorProps.videoTimestamp).toBeDefined();
                } finally {
                    cleanup();
                    jest.useRealTimers();
                }
            });

            test('should drop a timestamp picked on the current version', async () => {
                const { cleanup } = mountVideo();
                mockSerializeMentionMarkup.mockReturnValue({ hasMention: false, text: 'old version note' });
                const onCommentCreate = jest.fn();
                const currentVersionViewer = { ...previousVersionViewer };
                const renderFeed = (previewHandle: ActivityFeedV2Props['getPreview']) => (
                    <ActivityFeedV2
                        currentUser={mockCurrentUser}
                        feedItems={[] as ActivityFeedV2Props['feedItems']}
                        file={{ extension: 'mp4', file_version: { id: '99' }, permissions: { can_comment: true } }}
                        getPreview={previewHandle}
                        isTimestampedCommentsEnabled
                        onCommentCreate={onCommentCreate}
                    />
                );
                try {
                    const { rerender } = render(
                        renderFeed(() => ({
                            getCurrentFile: () => ({ file_version: { id: '99' } }),
                            getCurrentViewer: () => currentVersionViewer,
                        })),
                    );
                    await act(async () => {
                        lastEditorProps.videoTimestamp?.onPressedChange(true);
                    });
                    expect(lastEditorProps.videoTimestamp?.isPressed).toBe(true);

                    rerender(renderFeed(getPreview));
                    expect(lastEditorProps.videoTimestamp).toBeUndefined();

                    await act(async () => {
                        await lastEditorProps.onPost?.({ type: 'doc', content: [] });
                    });
                    expect(onCommentCreate).toHaveBeenCalledWith('old version note', false);
                } finally {
                    cleanup();
                }
            });
        });

        test('should not pass videoTimestamp when fileVersionId is missing', () => {
            const { cleanup } = mountVideo();
            try {
                render(
                    <ActivityFeedV2
                        currentUser={mockCurrentUser}
                        feedItems={[] as ActivityFeedV2Props['feedItems']}
                        file={{ extension: 'mp4', permissions: { can_comment: true } }}
                        isTimestampedCommentsEnabled
                    />,
                );
                expect(lastEditorProps.videoTimestamp).toBeUndefined();
            } finally {
                cleanup();
            }
        });

        test('should pass videoTimestamp with default 0:00 for audio when timestamp and audio player flags are enabled', () => {
            const { cleanup } = mountMedia('audio');
            try {
                render(
                    <ActivityFeedV2
                        currentUser={mockCurrentUser}
                        feedItems={[] as ActivityFeedV2Props['feedItems']}
                        file={{ extension: 'mp3', file_version: { id: '1' }, permissions: { can_comment: true } }}
                        isAudioPlayerV2Enabled
                        isTimestampedCommentsEnabled
                    />,
                );
                expect(lastEditorProps.videoTimestamp).toEqual({
                    formattedTimestamp: '0:00',
                    isPressed: false,
                    onPressedChange: expect.any(Function),
                });
            } finally {
                cleanup();
            }
        });

        test('should prepend timestamp markup to posted text when audio toggle is pressed', async () => {
            const { cleanup, media } = mountMedia('audio');
            const { getViewer, rangeEmits } = createRangeViewer();
            mockSerializeMentionMarkup.mockReturnValue({ hasMention: false, text: 'great moment' });
            const onCommentCreate = jest.fn();
            try {
                render(
                    <ActivityFeedV2
                        currentUser={mockCurrentUser}
                        feedItems={[] as ActivityFeedV2Props['feedItems']}
                        file={{ extension: 'mp3', file_version: { id: '99' }, permissions: { can_comment: true } }}
                        getViewer={getViewer}
                        isAudioPlayerV2Enabled
                        isTimestampedCommentsEnabled
                        onCommentCreate={onCommentCreate}
                    />,
                );
                Object.defineProperty(media, 'currentTime', { configurable: true, value: 8.055, writable: true });
                await act(async () => {
                    lastEditorProps.videoTimestamp?.onPressedChange(true);
                });
                await act(async () => {
                    await lastEditorProps.onPost?.({ type: 'doc', content: [] });
                });
                expect(onCommentCreate).toHaveBeenCalledWith('#[timestamp:8055,versionId:99] great moment', false);
                expect(lastEditorProps.videoTimestamp?.isPressed).toBe(false);
                expect(rangeEmits().pop()).toEqual(['comment_range_draft_clear', undefined]);
            } finally {
                cleanup();
            }
        });

        test('should not pass videoTimestamp for audio when isTimestampedCommentsEnabled is false', () => {
            const { cleanup } = mountMedia('audio');
            try {
                render(
                    <ActivityFeedV2
                        currentUser={mockCurrentUser}
                        feedItems={[] as ActivityFeedV2Props['feedItems']}
                        file={{ extension: 'mp3', file_version: { id: '1' }, permissions: { can_comment: true } }}
                        isAudioPlayerV2Enabled
                    />,
                );
                expect(lastEditorProps.videoTimestamp).toBeUndefined();
            } finally {
                cleanup();
            }
        });

        test('should not pass videoTimestamp for audio when audio player v2 is disabled', () => {
            const { cleanup } = mountMedia('audio');
            try {
                render(
                    <ActivityFeedV2
                        currentUser={mockCurrentUser}
                        feedItems={[] as ActivityFeedV2Props['feedItems']}
                        file={{ extension: 'mp3', file_version: { id: '1' }, permissions: { can_comment: true } }}
                        isTimestampedCommentsEnabled
                    />,
                );
                expect(lastEditorProps.videoTimestamp).toBeUndefined();
            } finally {
                cleanup();
            }
        });
    });

    describe('audio comment ranges', () => {
        const mountAudio = (currentTime: number = 0) => {
            const container = document.createElement('div');
            container.className = 'bp-media-container';
            const media = document.createElement('audio');
            Object.defineProperty(media, 'currentTime', { configurable: true, value: currentTime, writable: true });
            Object.defineProperty(media, 'paused', { configurable: true, value: true, writable: true });
            media.pause = jest.fn();
            container.appendChild(media);
            document.body.appendChild(container);
            return { cleanup: () => container.remove(), media };
        };

        const audioFile = { extension: 'mp3', file_version: { id: '99' }, permissions: { can_comment: true } };
        const videoFile = { extension: 'mp4', file_version: { id: '99' }, permissions: { can_comment: true } };

        test('should ask the viewer for handles when the audio toggle is pressed', async () => {
            const { cleanup, media } = mountAudio();
            const { getViewer, rangeEmits } = createRangeViewer();
            try {
                render(
                    <ActivityFeedV2
                        currentUser={mockCurrentUser}
                        feedItems={[] as ActivityFeedV2Props['feedItems']}
                        file={audioFile}
                        getViewer={getViewer}
                        isAudioPlayerV2Enabled
                        isTimestampedCommentsEnabled
                    />,
                );
                Object.defineProperty(media, 'currentTime', { configurable: true, value: 8.055, writable: true });
                await act(async () => {
                    lastEditorProps.videoTimestamp?.onPressedChange(true);
                });

                expect(rangeEmits()).toEqual([['comment_range_draft', { endMs: null, startMs: 8055 }]]);
            } finally {
                cleanup();
            }
        });

        test('should never ask for handles on a video file when video player v2 is off', async () => {
            const { cleanup, media } = mountAudio();
            const { getViewer, rangeEmits } = createRangeViewer();
            try {
                render(
                    <ActivityFeedV2
                        currentUser={mockCurrentUser}
                        feedItems={[] as ActivityFeedV2Props['feedItems']}
                        file={videoFile}
                        getViewer={getViewer}
                        isAudioPlayerV2Enabled
                        isTimestampedCommentsEnabled
                    />,
                );
                Object.defineProperty(media, 'currentTime', { configurable: true, value: 8.055, writable: true });
                await act(async () => {
                    lastEditorProps.videoTimestamp?.onPressedChange(true);
                });

                expect(rangeEmits()).toEqual([]);
            } finally {
                cleanup();
            }
        });

        test('should post range markup after a handle drag commits', async () => {
            const { cleanup, media } = mountAudio();
            const { commitDrag, getViewer } = createRangeViewer();
            mockSerializeMentionMarkup.mockReturnValue({ hasMention: false, text: 'great take' });
            const onCommentCreate = jest.fn();
            try {
                render(
                    <ActivityFeedV2
                        currentUser={mockCurrentUser}
                        feedItems={[] as ActivityFeedV2Props['feedItems']}
                        file={audioFile}
                        getViewer={getViewer}
                        isAudioPlayerV2Enabled
                        isTimestampedCommentsEnabled
                        onCommentCreate={onCommentCreate}
                    />,
                );
                Object.defineProperty(media, 'currentTime', { configurable: true, value: 8.055, writable: true });
                await act(async () => {
                    lastEditorProps.videoTimestamp?.onPressedChange(true);
                });
                await act(async () => {
                    commitDrag({ endMs: 12000, startMs: 8055 });
                });
                await act(async () => {
                    await lastEditorProps.onPost?.({ type: 'doc', content: [] });
                });

                expect(onCommentCreate).toHaveBeenCalledWith(
                    '#[timestamp:8055,endTimestamp:12000,versionId:99] great take',
                    false,
                );
            } finally {
                cleanup();
            }
        });

        test('should uncheck the timestamp toggle and clear the draft after a successful post', async () => {
            const { cleanup, media } = mountAudio();
            const { commitDrag, getViewer, rangeEmits } = createRangeViewer();
            mockSerializeMentionMarkup.mockReturnValue({ hasMention: false, text: 'great take' });
            const onCommentCreate = jest.fn();
            try {
                render(
                    <ActivityFeedV2
                        currentUser={mockCurrentUser}
                        feedItems={[] as ActivityFeedV2Props['feedItems']}
                        file={audioFile}
                        getViewer={getViewer}
                        isAudioPlayerV2Enabled
                        isTimestampedCommentsEnabled
                        onCommentCreate={onCommentCreate}
                    />,
                );
                Object.defineProperty(media, 'currentTime', { configurable: true, value: 8.055, writable: true });
                await act(async () => {
                    lastEditorProps.videoTimestamp?.onPressedChange(true);
                });
                await act(async () => {
                    commitDrag({ endMs: 12000, startMs: 8055 });
                });
                await act(async () => {
                    await lastEditorProps.onPost?.({ type: 'doc', content: [] });
                });

                expect(lastEditorProps.videoTimestamp?.isPressed).toBe(false);
                expect(rangeEmits().pop()).toEqual(['comment_range_draft_clear', undefined]);

                onCommentCreate.mockClear();
                await act(async () => {
                    await lastEditorProps.onPost?.({ type: 'doc', content: [] });
                });

                expect(onCommentCreate).toHaveBeenCalledWith('great take', false);
            } finally {
                cleanup();
            }
        });

        test('should keep the timestamp toggle and draft when posting fails', async () => {
            const { cleanup, media } = mountAudio();
            const { commitDrag, getViewer, rangeEmits } = createRangeViewer();
            mockSerializeMentionMarkup.mockReturnValue({ hasMention: false, text: 'great take' });
            const onCommentCreate = jest.fn().mockRejectedValue(new Error('network error'));
            const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
            try {
                render(
                    <ActivityFeedV2
                        currentUser={mockCurrentUser}
                        feedItems={[] as ActivityFeedV2Props['feedItems']}
                        file={audioFile}
                        getViewer={getViewer}
                        isAudioPlayerV2Enabled
                        isTimestampedCommentsEnabled
                        onCommentCreate={onCommentCreate}
                    />,
                );
                Object.defineProperty(media, 'currentTime', { configurable: true, value: 8.055, writable: true });
                await act(async () => {
                    lastEditorProps.videoTimestamp?.onPressedChange(true);
                });
                await act(async () => {
                    commitDrag({ endMs: 12000, startMs: 8055 });
                });
                const emitsBeforePost = rangeEmits().length;
                await act(async () => {
                    await lastEditorProps.onPost?.({ type: 'doc', content: [] });
                });

                expect(lastEditorProps.videoTimestamp?.isPressed).toBe(true);
                expect(lastEditorProps.videoTimestamp?.formattedTimestamp).toBe('0:08 \u2013 0:12');
                expect(rangeEmits()).toHaveLength(emitsBeforePost);
            } finally {
                consoleError.mockRestore();
                cleanup();
            }
        });

        test('should uncheck the timestamp toggle when the viewer dismisses the draft', async () => {
            const { cleanup, media } = mountAudio();
            const { commitDrag, dismissDraft, getViewer, rangeEmits } = createRangeViewer();
            try {
                render(
                    <ActivityFeedV2
                        currentUser={mockCurrentUser}
                        feedItems={[] as ActivityFeedV2Props['feedItems']}
                        file={audioFile}
                        getViewer={getViewer}
                        isAudioPlayerV2Enabled
                        isTimestampedCommentsEnabled
                    />,
                );
                Object.defineProperty(media, 'currentTime', { configurable: true, value: 8.055, writable: true });
                await act(async () => {
                    lastEditorProps.videoTimestamp?.onPressedChange(true);
                });
                await act(async () => {
                    commitDrag({ endMs: 12000, startMs: 8055 });
                });
                expect(lastEditorProps.videoTimestamp?.isPressed).toBe(true);

                await act(async () => {
                    dismissDraft();
                });

                expect(lastEditorProps.videoTimestamp?.isPressed).toBe(false);
                expect(lastEditorProps.videoTimestamp?.formattedTimestamp).toBe('0:08');
                expect(rangeEmits().pop()).toEqual(['comment_range_draft_clear', undefined]);
            } finally {
                cleanup();
            }
        });

        test('should check the toggle, show the range, and focus the editor when the viewer drag-creates', async () => {
            const { cleanup } = mountAudio();
            const { dragCreate, getViewer, rangeEmits } = createRangeViewer();
            try {
                render(
                    <CommentRangeDragCreateProvider enabled getViewer={getViewer}>
                        <ActivityFeedV2
                            currentUser={mockCurrentUser}
                            feedItems={[] as ActivityFeedV2Props['feedItems']}
                            file={audioFile}
                            getViewer={getViewer}
                            isAudioPlayerV2Enabled
                            isTimestampedCommentsEnabled
                        />
                    </CommentRangeDragCreateProvider>,
                );
                const composer = screen.getByTestId('activity-feed-composer');
                const focus = jest.spyOn(composer, 'focus');

                letPreviewSizeSettle(() => {
                    dragCreate({ endMs: 5000, startMs: 1000 });
                });

                expect(lastEditorProps.videoTimestamp?.isPressed).toBe(true);
                expect(lastEditorProps.videoTimestamp?.formattedTimestamp).toBe('0:01 \u2013 0:05');
                expect(rangeEmits()).toEqual([]);
                expect(focus).toHaveBeenCalled();
            } finally {
                cleanup();
            }
        });

        test('should not focus the editor when the timestamp toggle is checked from the checkbox', async () => {
            const { cleanup, media } = mountAudio();
            const { getViewer } = createRangeViewer();
            try {
                render(
                    <ActivityFeedV2
                        currentUser={mockCurrentUser}
                        feedItems={[] as ActivityFeedV2Props['feedItems']}
                        file={audioFile}
                        getViewer={getViewer}
                        isAudioPlayerV2Enabled
                        isTimestampedCommentsEnabled
                    />,
                );
                const focus = jest.spyOn(screen.getByTestId('activity-feed-composer'), 'focus');
                Object.defineProperty(media, 'currentTime', { configurable: true, value: 8.055, writable: true });

                await act(async () => {
                    lastEditorProps.videoTimestamp?.onPressedChange(true);
                });

                expect(lastEditorProps.videoTimestamp?.isPressed).toBe(true);
                expect(focus).not.toHaveBeenCalled();
            } finally {
                cleanup();
            }
        });

        test('should post range markup after a viewer drag create', async () => {
            const { cleanup } = mountAudio();
            const { dragCreate, getViewer } = createRangeViewer();
            mockSerializeMentionMarkup.mockReturnValue({ hasMention: false, text: 'great take' });
            const onCommentCreate = jest.fn();
            try {
                render(
                    <CommentRangeDragCreateProvider enabled getViewer={getViewer}>
                        <ActivityFeedV2
                            currentUser={mockCurrentUser}
                            feedItems={[] as ActivityFeedV2Props['feedItems']}
                            file={audioFile}
                            getViewer={getViewer}
                            isAudioPlayerV2Enabled
                            isTimestampedCommentsEnabled
                            onCommentCreate={onCommentCreate}
                        />
                    </CommentRangeDragCreateProvider>,
                );
                letPreviewSizeSettle(() => {
                    dragCreate({ endMs: 5000, startMs: 1000 });
                });
                await act(async () => {
                    await lastEditorProps.onPost?.({ type: 'doc', content: [] });
                });

                expect(onCommentCreate).toHaveBeenCalledWith(
                    '#[timestamp:1000,endTimestamp:5000,versionId:99] great take',
                    false,
                );
            } finally {
                cleanup();
            }
        });

        test('should ignore a viewer drag create on a video file when video player v2 is off', async () => {
            const { cleanup } = mountAudio();
            const { dragCreate, getViewer } = createRangeViewer();
            try {
                render(
                    <CommentRangeDragCreateProvider enabled getViewer={getViewer}>
                        <ActivityFeedV2
                            currentUser={mockCurrentUser}
                            feedItems={[] as ActivityFeedV2Props['feedItems']}
                            file={videoFile}
                            getViewer={getViewer}
                            isAudioPlayerV2Enabled
                            isTimestampedCommentsEnabled
                        />
                    </CommentRangeDragCreateProvider>,
                );
                const focus = jest.spyOn(screen.getByTestId('activity-feed-composer'), 'focus');

                await act(async () => {
                    dragCreate({ endMs: 5000, startMs: 1000 });
                });

                expect(lastEditorProps.videoTimestamp?.isPressed).toBe(false);
                expect(focus).not.toHaveBeenCalled();
            } finally {
                cleanup();
            }
        });
    });

    describe('video comment ranges', () => {
        const mountVideoElement = (currentTime: number = 0) => {
            const container = document.createElement('div');
            container.className = 'bp-media-container';
            const media = document.createElement('video');
            Object.defineProperty(media, 'currentTime', { configurable: true, value: currentTime, writable: true });
            Object.defineProperty(media, 'paused', { configurable: true, value: true, writable: true });
            media.pause = jest.fn();
            container.appendChild(media);
            document.body.appendChild(container);
            return { cleanup: () => container.remove(), media };
        };

        const videoFile = { extension: 'mp4', file_version: { id: '99' }, permissions: { can_comment: true } };

        test('should ask the viewer for handles when the video toggle is pressed', async () => {
            const { cleanup, media } = mountVideoElement();
            const { getViewer, rangeEmits } = createRangeViewer();
            try {
                render(
                    <ActivityFeedV2
                        currentUser={mockCurrentUser}
                        feedItems={[] as ActivityFeedV2Props['feedItems']}
                        file={videoFile}
                        getViewer={getViewer}
                        isTimestampedCommentsEnabled
                        isVideoPlayerV2Enabled
                    />,
                );
                Object.defineProperty(media, 'currentTime', { configurable: true, value: 8.055, writable: true });
                await act(async () => {
                    lastEditorProps.videoTimestamp?.onPressedChange(true);
                });

                expect(rangeEmits()).toEqual([['comment_range_draft', { endMs: null, startMs: 8055 }]]);
            } finally {
                cleanup();
            }
        });

        test('should not pass videoTimestamp for video when isTimestampedCommentsEnabled is false', () => {
            const { cleanup } = mountVideoElement();
            try {
                render(
                    <ActivityFeedV2
                        currentUser={mockCurrentUser}
                        feedItems={[] as ActivityFeedV2Props['feedItems']}
                        file={videoFile}
                        isVideoPlayerV2Enabled
                    />,
                );
                expect(lastEditorProps.videoTimestamp).toBeUndefined();
            } finally {
                cleanup();
            }
        });

        test('should post range markup after a handle drag commits', async () => {
            const { cleanup, media } = mountVideoElement();
            const { commitDrag, getViewer, rangeEmits } = createRangeViewer();
            mockSerializeMentionMarkup.mockReturnValue({ hasMention: false, text: 'great shot' });
            const onCommentCreate = jest.fn();
            try {
                render(
                    <ActivityFeedV2
                        currentUser={mockCurrentUser}
                        feedItems={[] as ActivityFeedV2Props['feedItems']}
                        file={videoFile}
                        getViewer={getViewer}
                        isTimestampedCommentsEnabled
                        isVideoPlayerV2Enabled
                        onCommentCreate={onCommentCreate}
                    />,
                );
                Object.defineProperty(media, 'currentTime', { configurable: true, value: 8.055, writable: true });
                await act(async () => {
                    lastEditorProps.videoTimestamp?.onPressedChange(true);
                });
                await act(async () => {
                    commitDrag({ endMs: 12000, startMs: 8055 });
                });
                expect(lastEditorProps.videoTimestamp?.formattedTimestamp).toBe('0:08 \u2013 0:12');

                await act(async () => {
                    await lastEditorProps.onPost?.({ type: 'doc', content: [] });
                });

                expect(onCommentCreate).toHaveBeenCalledWith(
                    '#[timestamp:8055,endTimestamp:12000,versionId:99] great shot',
                    false,
                );
                expect(lastEditorProps.videoTimestamp?.isPressed).toBe(false);
                expect(rangeEmits().pop()).toEqual(['comment_range_draft_clear', undefined]);
            } finally {
                cleanup();
            }
        });

        test('should uncheck the timestamp toggle when the viewer dismisses the draft', async () => {
            const { cleanup, media } = mountVideoElement();
            const { commitDrag, dismissDraft, getViewer } = createRangeViewer();
            try {
                render(
                    <ActivityFeedV2
                        currentUser={mockCurrentUser}
                        feedItems={[] as ActivityFeedV2Props['feedItems']}
                        file={videoFile}
                        getViewer={getViewer}
                        isTimestampedCommentsEnabled
                        isVideoPlayerV2Enabled
                    />,
                );
                Object.defineProperty(media, 'currentTime', { configurable: true, value: 8.055, writable: true });
                await act(async () => {
                    lastEditorProps.videoTimestamp?.onPressedChange(true);
                });
                await act(async () => {
                    commitDrag({ endMs: 12000, startMs: 8055 });
                });
                await act(async () => {
                    dismissDraft();
                });

                expect(lastEditorProps.videoTimestamp?.isPressed).toBe(false);
            } finally {
                cleanup();
            }
        });

        test('should check the toggle and post range markup after a viewer drag create', async () => {
            const { cleanup } = mountVideoElement();
            const { dragCreate, getViewer, rangeEmits } = createRangeViewer();
            mockSerializeMentionMarkup.mockReturnValue({ hasMention: false, text: 'great shot' });
            const onCommentCreate = jest.fn();
            try {
                render(
                    <CommentRangeDragCreateProvider enabled getViewer={getViewer}>
                        <ActivityFeedV2
                            currentUser={mockCurrentUser}
                            feedItems={[] as ActivityFeedV2Props['feedItems']}
                            file={videoFile}
                            getViewer={getViewer}
                            isTimestampedCommentsEnabled
                            isVideoPlayerV2Enabled
                            onCommentCreate={onCommentCreate}
                        />
                    </CommentRangeDragCreateProvider>,
                );
                const focus = jest.spyOn(screen.getByTestId('activity-feed-composer'), 'focus');

                letPreviewSizeSettle(() => {
                    dragCreate({ endMs: 5000, startMs: 1000 });
                });

                expect(lastEditorProps.videoTimestamp?.isPressed).toBe(true);
                expect(lastEditorProps.videoTimestamp?.formattedTimestamp).toBe('0:01 \u2013 0:05');
                expect(rangeEmits()).toEqual([]);
                expect(focus).toHaveBeenCalled();

                await act(async () => {
                    await lastEditorProps.onPost?.({ type: 'doc', content: [] });
                });

                expect(onCommentCreate).toHaveBeenCalledWith(
                    '#[timestamp:1000,endTimestamp:5000,versionId:99] great shot',
                    false,
                );
            } finally {
                cleanup();
            }
        });
    });

    describe('filter controls', () => {
        test('should default showResolved and showOnlyMentionsMe to false in the filter menu', () => {
            render(<ActivityFeedV2 currentUser={mockCurrentUser} feedItems={[] as ActivityFeedV2Props['feedItems']} />);
            expect(lastShowResolvedOptionProps.checked).toBe(false);
            expect(lastMentionMeOptionProps.checked).toBe(false);
            expect(lastFilterMenuProps.hasActiveFilters).toBe(false);
        });

        test.each`
            showOnlyMentionsMe | showResolved | expected
            ${true}            | ${false}     | ${true}
            ${false}           | ${true}      | ${true}
            ${true}            | ${true}      | ${true}
        `(
            'should set hasActiveFilters=$expected when showOnlyMentionsMe=$showOnlyMentionsMe and showResolved=$showResolved',
            ({ showOnlyMentionsMe, showResolved, expected }) => {
                render(
                    <ActivityFeedV2
                        currentUser={mockCurrentUser}
                        feedItems={[] as ActivityFeedV2Props['feedItems']}
                        showOnlyMentionsMe={showOnlyMentionsMe}
                        showResolved={showResolved}
                    />,
                );
                expect(lastFilterMenuProps.hasActiveFilters).toBe(expected);
            },
        );

        test('should reflect the controlled showResolved prop in the filter menu', () => {
            render(
                <ActivityFeedV2
                    currentUser={mockCurrentUser}
                    feedItems={[] as ActivityFeedV2Props['feedItems']}
                    showResolved
                />,
            );
            expect(lastShowResolvedOptionProps.checked).toBe(true);
        });

        test('should reflect the controlled showOnlyMentionsMe prop in the filter menu', () => {
            render(
                <ActivityFeedV2
                    currentUser={mockCurrentUser}
                    feedItems={[] as ActivityFeedV2Props['feedItems']}
                    showOnlyMentionsMe
                />,
            );
            expect(lastMentionMeOptionProps.checked).toBe(true);
        });

        test('should call onShowResolvedChange when the consumer toggles it', () => {
            const onShowResolvedChange = jest.fn();
            render(
                <ActivityFeedV2
                    currentUser={mockCurrentUser}
                    feedItems={[] as ActivityFeedV2Props['feedItems']}
                    onShowResolvedChange={onShowResolvedChange}
                    showResolved={false}
                />,
            );

            act(() => lastShowResolvedOptionProps.onCheckedChange?.(true));

            expect(onShowResolvedChange).toHaveBeenCalledWith(true);
            expect(onShowResolvedChange).toHaveBeenCalledTimes(1);
        });

        test('should call onShowOnlyMentionsMeChange when the consumer toggles it', () => {
            const onShowOnlyMentionsMeChange = jest.fn();
            render(
                <ActivityFeedV2
                    currentUser={mockCurrentUser}
                    feedItems={[] as ActivityFeedV2Props['feedItems']}
                    onShowOnlyMentionsMeChange={onShowOnlyMentionsMeChange}
                    showOnlyMentionsMe={false}
                />,
            );

            act(() => lastMentionMeOptionProps.onCheckedChange?.(true));

            expect(onShowOnlyMentionsMeChange).toHaveBeenCalledWith(true);
            expect(onShowOnlyMentionsMeChange).toHaveBeenCalledTimes(1);
        });

        test('should render a comment that mentions the current user in a paragraph', () => {
            const mentionComment = { ...mockComment, tagged_message: 'Hello @[123:Current User]' };
            render(
                <ActivityFeedV2
                    currentUser={{ ...mockCurrentUser, id: '123' }}
                    feedItems={[mentionComment] as ActivityFeedV2Props['feedItems']}
                    showOnlyMentionsMe
                />,
            );

            expect(screen.getByTestId('threaded-annotation-comment-1')).toBeVisible();
        });

        test('should hide a comment that does not mention the current user', () => {
            render(
                <ActivityFeedV2
                    currentUser={mockCurrentUser}
                    feedItems={[mockComment] as ActivityFeedV2Props['feedItems']}
                    showOnlyMentionsMe
                />,
            );

            expect(screen.queryByTestId('threaded-annotation-comment-1')).not.toBeInTheDocument();
        });

        test('should render a comment that mentions the current user inside a bullet list', () => {
            mockParseMessageMarkdown.mockReturnValue({
                type: 'doc',
                content: [
                    {
                        type: 'bulletList',
                        content: [
                            {
                                type: 'listItem',
                                content: [
                                    {
                                        type: 'paragraph',
                                        content: [
                                            {
                                                type: 'mention',
                                                attrs: {
                                                    mentionId: 'user-1',
                                                    mentionedUserId: 'user-1',
                                                    mentionedUserName: 'Current User',
                                                },
                                            },
                                        ],
                                    },
                                ],
                            },
                        ],
                    },
                ],
            });

            render(
                <ActivityFeedV2
                    currentUser={mockCurrentUser}
                    feedItems={[mockComment] as ActivityFeedV2Props['feedItems']}
                    isRichTextEnabled
                    showOnlyMentionsMe
                />,
            );

            expect(screen.getByTestId('threaded-annotation-comment-1')).toBeVisible();
        });

        test('should hide a comment when the mention is not nested in a paragraph or list', () => {
            mockParseMessageMarkdown.mockReturnValue({
                type: 'doc',
                content: [
                    {
                        type: 'heading',
                        content: [
                            {
                                type: 'mention',
                                attrs: {
                                    mentionId: 'user-1',
                                    mentionedUserId: 'user-1',
                                    mentionedUserName: 'Current User',
                                },
                            },
                        ],
                    },
                ],
            });

            render(
                <ActivityFeedV2
                    currentUser={mockCurrentUser}
                    feedItems={[mockComment] as ActivityFeedV2Props['feedItems']}
                    isRichTextEnabled
                    showOnlyMentionsMe
                />,
            );

            expect(screen.queryByTestId('threaded-annotation-comment-1')).not.toBeInTheDocument();
        });

        test('should manage filter state internally when no controlled props are provided', () => {
            const resolvedComment = { ...mockComment, id: 'resolved-1', status: 'resolved' };
            render(
                <ActivityFeedV2
                    currentUser={mockCurrentUser}
                    feedItems={[mockComment, resolvedComment] as ActivityFeedV2Props['feedItems']}
                />,
            );
            expect(screen.queryByTestId('threaded-annotation-resolved-1')).not.toBeInTheDocument();

            act(() => lastShowResolvedOptionProps.onCheckedChange?.(true));

            expect(screen.getByTestId('threaded-annotation-resolved-1')).toBeVisible();
        });

        test('should not update internal state when a controlled prop is provided', () => {
            const resolvedComment = { ...mockComment, id: 'resolved-1', status: 'resolved' };
            const onShowResolvedChange = jest.fn();
            render(
                <ActivityFeedV2
                    currentUser={mockCurrentUser}
                    feedItems={[mockComment, resolvedComment] as ActivityFeedV2Props['feedItems']}
                    onShowResolvedChange={onShowResolvedChange}
                    showResolved={false}
                />,
            );
            expect(screen.queryByTestId('threaded-annotation-resolved-1')).not.toBeInTheDocument();

            act(() => lastShowResolvedOptionProps.onCheckedChange?.(true));

            expect(onShowResolvedChange).toHaveBeenCalledWith(true);
            expect(screen.queryByTestId('threaded-annotation-resolved-1')).not.toBeInTheDocument();
        });

        test('should update internal state and notify the consumer when only a change handler is provided', () => {
            const resolvedComment = { ...mockComment, id: 'resolved-1', status: 'resolved' };
            const onShowResolvedChange = jest.fn();
            render(
                <ActivityFeedV2
                    currentUser={mockCurrentUser}
                    feedItems={[mockComment, resolvedComment] as ActivityFeedV2Props['feedItems']}
                    onShowResolvedChange={onShowResolvedChange}
                />,
            );
            expect(screen.queryByTestId('threaded-annotation-resolved-1')).not.toBeInTheDocument();

            act(() => lastShowResolvedOptionProps.onCheckedChange?.(true));

            expect(onShowResolvedChange).toHaveBeenCalledWith(true);
            expect(screen.getByTestId('threaded-annotation-resolved-1')).toBeVisible();
        });
    });

    describe('scroll to end on mount', () => {
        test('should scroll to the last rendered items id when the tab opens', () => {
            render(<ActivityFeedV2 currentUser={mockCurrentUser} feedItems={feedItems} />);
            expect(mockScrollTo).toHaveBeenCalledWith('app-activity-1');
        });

        test('should not scroll when activeFeedEntryId is set (deep link takes precedence)', () => {
            render(
                <ActivityFeedV2 activeFeedEntryId="comment-1" currentUser={mockCurrentUser} feedItems={feedItems} />,
            );
            expect(mockScrollTo).toHaveBeenCalledWith('comment-1', { block: 'start' });
            expect(mockScrollTo).not.toHaveBeenCalledWith('app-activity-1');
        });

        test('should scroll to the parent thread when activeFeedEntryId matches a reply', () => {
            const feedItemsWithReply = [
                {
                    ...mockComment,
                    replies: [
                        {
                            ...mockComment,
                            id: 'reply-1',
                            tagged_message: 'Child reply',
                        },
                    ],
                },
                mockAnnotation,
                mockTask,
                mockVersion,
                mockAppActivity,
            ] as ActivityFeedV2Props['feedItems'];

            render(
                <ActivityFeedV2
                    activeFeedEntryId="reply-1"
                    currentUser={mockCurrentUser}
                    feedItems={feedItemsWithReply}
                />,
            );
            expect(mockScrollTo).toHaveBeenCalledWith('comment-1', { block: 'start' });
            expect(mockScrollTo).not.toHaveBeenCalledWith('reply-1', expect.anything());
        });

        test('should retry scroll-to-entry on later renders when first attempt returns false', () => {
            mockScrollTo.mockReturnValueOnce(false).mockReturnValue(true);
            const { rerender } = render(
                <ActivityFeedV2
                    activeFeedEntryId="annotation-1"
                    currentUser={mockCurrentUser}
                    feedItems={[] as ActivityFeedV2Props['feedItems']}
                />,
            );
            expect(mockScrollTo).toHaveBeenCalledWith('annotation-1', { block: 'start' });
            expect(mockScrollTo).toHaveBeenCalledTimes(1);

            rerender(
                <ActivityFeedV2 activeFeedEntryId="annotation-1" currentUser={mockCurrentUser} feedItems={feedItems} />,
            );
            expect(mockScrollTo).toHaveBeenCalledTimes(2);
            expect(mockScrollTo).toHaveBeenLastCalledWith('annotation-1', { block: 'start' });
        });

        test('should not re-scroll to scroll-to-entry target after success', () => {
            const { rerender } = render(
                <ActivityFeedV2 activeFeedEntryId="annotation-1" currentUser={mockCurrentUser} feedItems={feedItems} />,
            );
            expect(mockScrollTo).toHaveBeenCalledTimes(1);

            rerender(
                <ActivityFeedV2
                    activeFeedEntryId="annotation-1"
                    currentUser={mockCurrentUser}
                    feedItems={[...feedItems!]}
                />,
            );
            expect(mockScrollTo).toHaveBeenCalledTimes(1);
        });

        test('should not scroll when feedItems is empty', () => {
            render(<ActivityFeedV2 currentUser={mockCurrentUser} feedItems={[] as ActivityFeedV2Props['feedItems']} />);
            expect(mockScrollTo).not.toHaveBeenCalled();
        });

        test('should scroll to the last visible row after filters remove the tail', () => {
            const trailingAppActivity = { ...mockAppActivity, id: 'app-activity-2' };
            const resolvedCommentAfterTail = { ...mockComment, id: 'resolved-last', status: 'resolved' };
            render(
                <ActivityFeedV2
                    currentUser={mockCurrentUser}
                    feedItems={
                        [mockComment, trailingAppActivity, resolvedCommentAfterTail] as ActivityFeedV2Props['feedItems']
                    }
                />,
            );
            expect(mockScrollTo).toHaveBeenLastCalledWith('app-activity-2');
        });

        test('should retry scroll-to-end on later renders when first attempt returns false', () => {
            mockScrollTo.mockReturnValueOnce(false).mockReturnValue(true);
            const { rerender } = render(<ActivityFeedV2 currentUser={mockCurrentUser} feedItems={feedItems} />);
            expect(mockScrollTo).toHaveBeenCalledTimes(1);
            rerender(<ActivityFeedV2 currentUser={mockCurrentUser} feedItems={[...feedItems!]} />);
            expect(mockScrollTo).toHaveBeenCalledTimes(2);
        });

        test('should not re-scroll to the end after a successful scroll when filters change', () => {
            const { rerender } = render(<ActivityFeedV2 currentUser={mockCurrentUser} feedItems={feedItems} />);
            expect(mockScrollTo).toHaveBeenCalledTimes(1);
            rerender(<ActivityFeedV2 currentUser={mockCurrentUser} feedItems={[mockComment]} />);
            expect(mockScrollTo).toHaveBeenCalledTimes(1);
        });
    });

    describe('scroll to user post', () => {
        const numericCurrentUser: ActivityFeedV2Props['currentUser'] = { id: '10', name: 'Current User', type: 'user' };
        const userComment = {
            ...mockComment,
            created_by: { id: '10', name: 'Current User', type: 'user' },
            id: 'new-comment',
            tagged_message: 'fresh post',
        };
        const strangerComment = {
            ...mockComment,
            created_by: { id: '99', name: 'Stranger', type: 'user' },
            id: 'stranger-comment',
            tagged_message: 'unrelated',
        };

        test('should scroll to the new user item once feedItems updates after a post', async () => {
            const onCommentCreate = jest.fn();
            const { rerender } = render(
                <ActivityFeedV2
                    currentUser={numericCurrentUser}
                    feedItems={[mockComment] as ActivityFeedV2Props['feedItems']}
                    file={mockFileWithCommentPermission}
                    onCommentCreate={onCommentCreate}
                />,
            );
            mockScrollTo.mockClear();

            await lastEditorProps.onPost?.({ type: 'doc', content: [] });
            expect(onCommentCreate).toHaveBeenCalled();
            expect(mockScrollTo).not.toHaveBeenCalled();

            rerender(
                <ActivityFeedV2
                    currentUser={numericCurrentUser}
                    feedItems={[mockComment, userComment] as ActivityFeedV2Props['feedItems']}
                    file={mockFileWithCommentPermission}
                    onCommentCreate={onCommentCreate}
                />,
            );

            expect(mockScrollTo).toHaveBeenLastCalledWith('new-comment');
        });

        test('should not scroll when onCommentCreate rejects (post failed)', async () => {
            const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
            const onCommentCreate = jest.fn().mockRejectedValue(new Error('network error'));
            const { rerender } = render(
                <ActivityFeedV2
                    currentUser={numericCurrentUser}
                    feedItems={[mockComment] as ActivityFeedV2Props['feedItems']}
                    file={mockFileWithCommentPermission}
                    onCommentCreate={onCommentCreate}
                />,
            );
            mockScrollTo.mockClear();

            await lastEditorProps.onPost?.({ type: 'doc', content: [] });
            rerender(
                <ActivityFeedV2
                    currentUser={numericCurrentUser}
                    feedItems={[mockComment, userComment] as ActivityFeedV2Props['feedItems']}
                    file={mockFileWithCommentPermission}
                    onCommentCreate={onCommentCreate}
                />,
            );

            expect(consoleError).toHaveBeenCalledWith('ActivityFeedV2: failed to post comment', expect.any(Error));
            expect(mockScrollTo).not.toHaveBeenCalled();
            consoleError.mockRestore();
        });

        test('should not scroll to a concurrent push that arrives without a user post', async () => {
            const { rerender } = render(
                <ActivityFeedV2
                    currentUser={numericCurrentUser}
                    feedItems={[mockComment] as ActivityFeedV2Props['feedItems']}
                    file={mockFileWithCommentPermission}
                />,
            );
            mockScrollTo.mockClear();

            rerender(
                <ActivityFeedV2
                    currentUser={numericCurrentUser}
                    feedItems={[mockComment, strangerComment] as ActivityFeedV2Props['feedItems']}
                    file={mockFileWithCommentPermission}
                />,
            );

            expect(mockScrollTo).not.toHaveBeenCalled();
        });

        test('should scroll past a stranger insert and target the user-authored item only', async () => {
            const onCommentCreate = jest.fn();
            const { rerender } = render(
                <ActivityFeedV2
                    currentUser={numericCurrentUser}
                    feedItems={[mockComment] as ActivityFeedV2Props['feedItems']}
                    file={mockFileWithCommentPermission}
                    onCommentCreate={onCommentCreate}
                />,
            );
            mockScrollTo.mockClear();

            await lastEditorProps.onPost?.({ type: 'doc', content: [] });
            rerender(
                <ActivityFeedV2
                    currentUser={numericCurrentUser}
                    feedItems={[mockComment, strangerComment, userComment] as ActivityFeedV2Props['feedItems']}
                    file={mockFileWithCommentPermission}
                    onCommentCreate={onCommentCreate}
                />,
            );

            expect(mockScrollTo).toHaveBeenCalledWith('new-comment');
            expect(mockScrollTo).not.toHaveBeenCalledWith('stranger-comment');
        });

        test('should not scroll when only a stranger insert lands after a user post', async () => {
            const onCommentCreate = jest.fn();
            const { rerender } = render(
                <ActivityFeedV2
                    currentUser={numericCurrentUser}
                    feedItems={[mockComment] as ActivityFeedV2Props['feedItems']}
                    file={mockFileWithCommentPermission}
                    onCommentCreate={onCommentCreate}
                />,
            );
            mockScrollTo.mockClear();

            await lastEditorProps.onPost?.({ type: 'doc', content: [] });
            rerender(
                <ActivityFeedV2
                    currentUser={numericCurrentUser}
                    feedItems={[mockComment, strangerComment] as ActivityFeedV2Props['feedItems']}
                    file={mockFileWithCommentPermission}
                    onCommentCreate={onCommentCreate}
                />,
            );

            expect(mockScrollTo).not.toHaveBeenCalled();
        });

        test('should not scroll when serializeEditorContent yields no text', async () => {
            mockSerializeMentionMarkup.mockReturnValue({ hasMention: false, text: '   ' });
            const onCommentCreate = jest.fn();
            const { rerender } = render(
                <ActivityFeedV2
                    currentUser={numericCurrentUser}
                    feedItems={[mockComment] as ActivityFeedV2Props['feedItems']}
                    file={mockFileWithCommentPermission}
                    onCommentCreate={onCommentCreate}
                />,
            );
            mockScrollTo.mockClear();

            await lastEditorProps.onPost?.({ type: 'doc', content: [] });
            rerender(
                <ActivityFeedV2
                    currentUser={numericCurrentUser}
                    feedItems={[mockComment, userComment] as ActivityFeedV2Props['feedItems']}
                    file={mockFileWithCommentPermission}
                    onCommentCreate={onCommentCreate}
                />,
            );

            expect(onCommentCreate).not.toHaveBeenCalled();
            expect(mockScrollTo).not.toHaveBeenCalled();
        });

        test('should retry the scroll on the next feedItems change when scrollTo returns false', async () => {
            mockScrollTo.mockReturnValue(false);
            const onCommentCreate = jest.fn();
            const { rerender } = render(
                <ActivityFeedV2
                    currentUser={numericCurrentUser}
                    feedItems={[mockComment] as ActivityFeedV2Props['feedItems']}
                    file={mockFileWithCommentPermission}
                    onCommentCreate={onCommentCreate}
                />,
            );
            mockScrollTo.mockClear();
            mockScrollTo.mockReturnValue(false);

            await lastEditorProps.onPost?.({ type: 'doc', content: [] });
            rerender(
                <ActivityFeedV2
                    currentUser={numericCurrentUser}
                    feedItems={[mockComment, userComment] as ActivityFeedV2Props['feedItems']}
                    file={mockFileWithCommentPermission}
                    onCommentCreate={onCommentCreate}
                />,
            );
            expect(mockScrollTo).toHaveBeenLastCalledWith('new-comment');

            mockScrollTo.mockClear();
            mockScrollTo.mockReturnValue(true);
            rerender(
                <ActivityFeedV2
                    currentUser={numericCurrentUser}
                    feedItems={[mockComment, userComment, strangerComment] as ActivityFeedV2Props['feedItems']}
                    file={mockFileWithCommentPermission}
                    onCommentCreate={onCommentCreate}
                />,
            );

            expect(mockScrollTo).toHaveBeenLastCalledWith('new-comment');
        });
    });

    describe('comment markers', () => {
        const mockViewer = {
            addListener: jest.fn(),
            emit: jest.fn(),
            removeListener: jest.fn(),
        };
        const mockGetViewer = jest.fn(() => mockViewer);

        const timestampedComment = {
            ...mockComment,
            id: 'ts-comment-1',
            tagged_message: '#[timestamp:5000,versionId:1] Hello',
        };

        const frameAnnotation = {
            ...mockAnnotation,
            file_version: { id: '1', type: 'version', version_number: '1' },
            id: 'frame-ann-1',
            target: { location: { type: 'frame', value: 10000 }, type: 'region' },
        };

        const renderComponentWithMarkers = (props: Partial<ActivityFeedV2Props> = {}) =>
            render(
                <ActivityFeedV2
                    currentUser={mockCurrentUser}
                    feedItems={[timestampedComment] as ActivityFeedV2Props['feedItems']}
                    file={{ extension: 'mp4', file_version: { id: '1' }, permissions: { can_comment: true } }}
                    getViewer={mockGetViewer}
                    isTimestampedCommentsEnabled
                    {...props}
                />,
            );

        beforeEach(() => {
            mockViewer.addListener.mockClear();
            mockViewer.emit.mockClear();
            mockViewer.removeListener.mockClear();
            mockGetViewer.mockClear();
        });

        test('should not emit comment_markers when getViewer is not provided', () => {
            renderComponentWithMarkers({ getViewer: undefined });
            expect(mockViewer.emit).not.toHaveBeenCalled();
        });

        test('should not emit comment_markers when file is not a video', () => {
            renderComponentWithMarkers({ file: { extension: 'pdf', file_version: { id: '1' } } });
            expect(mockViewer.emit).not.toHaveBeenCalledWith('comment_markers', expect.anything());
        });

        test('should not emit comment_markers when file is audio and audio player v2 is disabled', () => {
            renderComponentWithMarkers({
                file: { extension: 'mp3', file_version: { id: '1' }, permissions: { can_comment: true } },
            });
            expect(mockViewer.emit).not.toHaveBeenCalledWith('comment_markers', expect.anything());
        });

        test('should emit comment_markers for audio when audio player v2 is enabled', () => {
            renderComponentWithMarkers({
                file: { extension: 'mp3', file_version: { id: '1' }, permissions: { can_comment: true } },
                isAudioPlayerV2Enabled: true,
            });
            expect(mockViewer.emit).toHaveBeenCalledWith('comment_markers', [
                expect.objectContaining({
                    id: 'ts-comment-1',
                    time: 5,
                    type: 'comment',
                }),
            ]);
            const markers = mockViewer.emit.mock.calls.find(call => call[0] === 'comment_markers')?.[1];
            expect(markers[0].endTime).toBeUndefined();
        });

        test('should include endTime when an audio comment has a timestamp range', () => {
            renderComponentWithMarkers({
                feedItems: [
                    {
                        ...timestampedComment,
                        id: 'ts-range-1',
                        tagged_message: '#[timestamp:8055,endTimestamp:12000,versionId:1] great take',
                    },
                ] as ActivityFeedV2Props['feedItems'],
                file: { extension: 'mp3', file_version: { id: '1' }, permissions: { can_comment: true } },
                isAudioPlayerV2Enabled: true,
            });
            expect(mockViewer.emit).toHaveBeenCalledWith('comment_markers', [
                expect.objectContaining({
                    endTime: 12,
                    id: 'ts-range-1',
                    time: 8.055,
                    type: 'comment',
                }),
            ]);
        });

        test('should emit frame annotation markers for audio when they are present in the feed', () => {
            renderComponentWithMarkers({
                feedItems: [frameAnnotation] as ActivityFeedV2Props['feedItems'],
                file: { extension: 'mp3', file_version: { id: '1' }, permissions: { can_comment: true } },
                isAudioPlayerV2Enabled: true,
            });
            expect(mockViewer.emit).toHaveBeenCalledWith('comment_markers', [
                expect.objectContaining({
                    id: 'frame-ann-1',
                    time: 10,
                    type: 'annotation',
                }),
            ]);
        });

        test('should not emit comment_markers when getViewer returns null', () => {
            jest.useFakeTimers();
            const { unmount } = renderComponentWithMarkers({ getViewer: jest.fn(() => null) });
            act(() => {
                jest.advanceTimersByTime(1000);
            });
            expect(mockViewer.emit).not.toHaveBeenCalled();
            unmount();
            expect(mockViewer.emit).not.toHaveBeenCalled();
            jest.useRealTimers();
        });

        test('should emit comment_markers once getViewer becomes available after the feed has loaded', () => {
            jest.useFakeTimers();
            const getViewer = jest.fn(() => null);
            renderComponentWithMarkers({
                file: { extension: 'mp3', file_version: { id: '1' }, permissions: { can_comment: true } },
                getViewer,
                isAudioPlayerV2Enabled: true,
            });
            expect(mockViewer.emit).not.toHaveBeenCalled();

            getViewer.mockReturnValue(mockViewer);
            act(() => {
                jest.advanceTimersByTime(100);
            });

            expect(mockViewer.emit).toHaveBeenCalledWith('comment_markers', [
                expect.objectContaining({
                    id: 'ts-comment-1',
                    time: 5,
                    type: 'comment',
                }),
            ]);
            expect(mockViewer.addListener).toHaveBeenCalledWith('comment_marker_select', expect.any(Function));
            jest.useRealTimers();
        });

        test('should emit comment_markers on the waveform shell before the file is playable', () => {
            renderComponentWithMarkers({
                file: { extension: 'mp3', file_version: { id: '1' }, permissions: { can_comment: true } },
                getPreview: () => ({ getCurrentViewer: () => mockViewer }),
                getViewer: jest.fn(() => null),
                isAudioPlayerV2Enabled: true,
            });

            expect(mockViewer.emit).toHaveBeenCalledWith('comment_markers', [
                expect.objectContaining({
                    id: 'ts-comment-1',
                    time: 5,
                    type: 'comment',
                }),
            ]);
        });

        test('should emit comment_markers with timestamped comment data', () => {
            renderComponentWithMarkers();
            expect(mockViewer.emit).toHaveBeenCalledWith('comment_markers', [
                expect.objectContaining({
                    id: 'ts-comment-1',
                    isSelected: false,
                    time: 5,
                    type: 'comment',
                }),
            ]);
        });

        test('should mark the active feed entry as selected on comment_markers', () => {
            renderComponentWithMarkers({ activeFeedEntryId: 'ts-comment-1' });
            expect(mockViewer.emit).toHaveBeenCalledWith('comment_markers', [
                expect.objectContaining({
                    id: 'ts-comment-1',
                    isSelected: true,
                }),
            ]);
        });

        test('should re-send the selected marker when the same timestamp is clicked again', () => {
            const onCommentSelect = jest.fn();
            renderComponentWithMarkers({ activeFeedEntryId: 'ts-comment-1', onCommentSelect });
            mockViewer.emit.mockClear();

            act(() => {
                lastThreadedAnnotationProps.onAnnotationBadgeClick?.('ts-comment-1');
            });

            expect(onCommentSelect).toHaveBeenCalledWith('ts-comment-1');
            expect(mockViewer.emit).toHaveBeenCalledWith('comment_markers', [
                expect.objectContaining({
                    id: 'ts-comment-1',
                    isSelected: true,
                    selectionSeq: 1,
                }),
            ]);

            mockViewer.emit.mockClear();
            act(() => {
                lastThreadedAnnotationProps.onAnnotationBadgeClick?.('ts-comment-1');
            });

            expect(mockViewer.emit).toHaveBeenCalledWith('comment_markers', [
                expect.objectContaining({
                    id: 'ts-comment-1',
                    isSelected: true,
                    selectionSeq: 2,
                }),
            ]);
        });

        describe('timestamp badge on a comment from another version', () => {
            const previousVersion = { ...mockVersion, id: '123' };
            const previousVersionComment = {
                ...timestampedComment,
                tagged_message: '#[timestamp:5000,versionId:123] Hello',
            };
            const setMediaTime = jest.fn();
            const seekableViewer = { ...mockViewer, pause: jest.fn(), setMediaTime };

            beforeEach(() => {
                setMediaTime.mockClear();
            });

            test('should open the comment version at its timestamp', () => {
                const onCommentSelect = jest.fn();
                const onCommentVersionSelect = jest.fn();
                renderComponentWithMarkers({
                    feedItems: [previousVersionComment, previousVersion] as ActivityFeedV2Props['feedItems'],
                    getViewer: () => seekableViewer,
                    onCommentSelect,
                    onCommentVersionSelect,
                });

                act(() => {
                    lastThreadedAnnotationProps.onAnnotationBadgeClick?.('ts-comment-1');
                });

                expect(onCommentVersionSelect).toHaveBeenCalledWith({
                    commentId: 'ts-comment-1',
                    fileVersionId: '123',
                    startMs: 5000,
                });
                expect(setMediaTime).not.toHaveBeenCalled();
                expect(onCommentSelect).not.toHaveBeenCalled();
            });

            test('should seek in place when the comment version is an earlier upload in a merged run', () => {
                const onCommentVersionSelect = jest.fn();
                const mergedVersions = { ...mockVersion, end: { id: '200' }, id: '200', start: { id: '123' } };
                renderComponentWithMarkers({
                    feedItems: [previousVersionComment, mergedVersions] as ActivityFeedV2Props['feedItems'],
                    getViewer: () => seekableViewer,
                    onCommentVersionSelect,
                });

                act(() => {
                    lastThreadedAnnotationProps.onAnnotationBadgeClick?.('ts-comment-1');
                });

                expect(onCommentVersionSelect).not.toHaveBeenCalled();
                expect(setMediaTime).toHaveBeenCalledWith(5);
            });

            test('should seek in place when the previewed version is the comment version', () => {
                const onCommentVersionSelect = jest.fn();
                renderComponentWithMarkers({
                    feedItems: [previousVersionComment, previousVersion] as ActivityFeedV2Props['feedItems'],
                    getPreview: () => ({ getCurrentFile: () => ({ file_version: { id: '123' } }) }),
                    getViewer: () => seekableViewer,
                    onCommentVersionSelect,
                });

                act(() => {
                    lastThreadedAnnotationProps.onAnnotationBadgeClick?.('ts-comment-1');
                });

                expect(onCommentVersionSelect).not.toHaveBeenCalled();
                expect(setMediaTime).toHaveBeenCalledWith(5);
            });

            test('should open the current version when a previous version is previewed', () => {
                const onCommentVersionSelect = jest.fn();
                renderComponentWithMarkers({
                    feedItems: [timestampedComment, { ...mockVersion, id: '1' }] as ActivityFeedV2Props['feedItems'],
                    getPreview: () => ({ getCurrentFile: () => ({ file_version: { id: '123' } }) }),
                    getViewer: () => seekableViewer,
                    onCommentVersionSelect,
                });

                act(() => {
                    lastThreadedAnnotationProps.onAnnotationBadgeClick?.('ts-comment-1');
                });

                expect(onCommentVersionSelect).toHaveBeenCalledWith(expect.objectContaining({ fileVersionId: '1' }));
            });

            test('should seek in place when the comment version is not in the feed', () => {
                const onCommentVersionSelect = jest.fn();
                renderComponentWithMarkers({
                    feedItems: [previousVersionComment] as ActivityFeedV2Props['feedItems'],
                    getViewer: () => seekableViewer,
                    onCommentVersionSelect,
                });

                act(() => {
                    lastThreadedAnnotationProps.onAnnotationBadgeClick?.('ts-comment-1');
                });

                expect(onCommentVersionSelect).not.toHaveBeenCalled();
                expect(setMediaTime).toHaveBeenCalledWith(5);
            });
        });

        describe('markers on the previewed version', () => {
            const otherVersionComment = {
                ...timestampedComment,
                id: 'ts-comment-other',
                tagged_message: '#[timestamp:7000,versionId:123] Other',
            };
            const unversionedComment = {
                ...timestampedComment,
                id: 'ts-comment-unversioned',
                tagged_message: '#[timestamp:9000] Legacy',
            };
            const otherVersionAnnotation = {
                ...frameAnnotation,
                file_version: { id: '123', type: 'version', version_number: '1' },
                id: 'frame-ann-other',
            };
            const lastMarkers = (viewer: { emit: jest.Mock }) =>
                viewer.emit.mock.calls.filter(call => call[0] === 'comment_markers').pop()?.[1];

            test('should leave out comments and annotations from other versions', () => {
                renderComponentWithMarkers({
                    feedItems: [
                        timestampedComment,
                        otherVersionComment,
                        unversionedComment,
                        frameAnnotation,
                        otherVersionAnnotation,
                    ] as ActivityFeedV2Props['feedItems'],
                });

                expect(lastMarkers(mockViewer).map((marker: { id: string }) => marker.id)).toEqual([
                    'ts-comment-1',
                    'ts-comment-unversioned',
                    'frame-ann-1',
                ]);
            });

            test('should use the version Preview is showing, not the current file version', () => {
                renderComponentWithMarkers({
                    feedItems: [timestampedComment, otherVersionComment] as ActivityFeedV2Props['feedItems'],
                    getPreview: () => ({ getCurrentFile: () => ({ file_version: { id: '123' } }) }),
                });

                expect(lastMarkers(mockViewer).map((marker: { id: string }) => marker.id)).toEqual([
                    'ts-comment-other',
                ]);
            });

            test('should send markers to the viewer Preview creates for another version', () => {
                jest.useFakeTimers();
                const nextViewer = {
                    addListener: jest.fn(),
                    emit: jest.fn(),
                    isDestroyed: jest.fn(() => false),
                    removeListener: jest.fn(),
                };
                let previewedVersionId = '1';
                const getViewer = jest.fn(() => mockViewer);
                renderComponentWithMarkers({
                    feedItems: [timestampedComment, otherVersionComment] as ActivityFeedV2Props['feedItems'],
                    getPreview: () => ({ getCurrentFile: () => ({ file_version: { id: previewedVersionId } }) }),
                    getViewer,
                });

                previewedVersionId = '123';
                getViewer.mockReturnValue(nextViewer);
                act(() => {
                    jest.advanceTimersByTime(100);
                });

                expect(mockViewer.removeListener).toHaveBeenCalledWith('comment_marker_select', expect.any(Function));
                expect(lastMarkers(nextViewer).map((marker: { id: string }) => marker.id)).toEqual([
                    'ts-comment-other',
                ]);
                expect(nextViewer.addListener).toHaveBeenCalledWith('comment_marker_select', expect.any(Function));
                jest.useRealTimers();
            });
        });

        describe('side-by-side compared pane', () => {
            const comparedVersion = { ...mockVersion, id: '123' };
            const comparedVersionComment = {
                ...timestampedComment,
                id: 'ts-comment-compared',
                tagged_message: '#[timestamp:7000,versionId:123] Compared',
            };
            const setMediaTime = jest.fn();
            const comparedViewer = {
                addListener: jest.fn(),
                emit: jest.fn(),
                isDestroyed: jest.fn(() => false),
                pause: jest.fn(),
                removeListener: jest.fn(),
                setMediaTime,
            };
            const getComparedPreview = () => ({
                getCurrentFile: () => ({ file_version: { id: '123' } }),
                getCurrentViewer: () => comparedViewer,
            });
            const lastMarkerIds = (viewer: { emit: jest.Mock }) =>
                viewer.emit.mock.calls
                    .filter(call => call[0] === 'comment_markers')
                    .pop()?.[1]
                    .map((marker: { id: string }) => marker.id);

            beforeEach(() => {
                comparedViewer.addListener.mockClear();
                comparedViewer.emit.mockClear();
                setMediaTime.mockClear();
            });

            test('should send each pane only the markers for its own version', () => {
                renderComponentWithMarkers({
                    feedItems: [timestampedComment, comparedVersionComment] as ActivityFeedV2Props['feedItems'],
                    getComparedPreview,
                });

                expect(lastMarkerIds(mockViewer)).toEqual(['ts-comment-1']);
                expect(lastMarkerIds(comparedViewer)).toEqual(['ts-comment-compared']);
                expect(comparedViewer.addListener).toHaveBeenCalledWith('comment_marker_select', expect.any(Function));
            });

            test('should seek the compared pane when a comment from its version is clicked', () => {
                const onCommentVersionSelect = jest.fn();
                renderComponentWithMarkers({
                    feedItems: [comparedVersionComment, comparedVersion] as ActivityFeedV2Props['feedItems'],
                    getComparedPreview,
                    onCommentVersionSelect,
                });

                act(() => {
                    lastThreadedAnnotationProps.onAnnotationBadgeClick?.('ts-comment-compared');
                });

                expect(setMediaTime).toHaveBeenCalledWith(7);
                expect(onCommentVersionSelect).not.toHaveBeenCalled();
            });
        });

        test('should highlight the active comment again when its waveform marker is selected', () => {
            jest.useFakeTimers();
            let onMarkerSelect: ((payload: { id: string }) => void) | undefined;
            mockViewer.addListener.mockImplementation((event: string, handler: (payload: { id: string }) => void) => {
                if (event === 'comment_marker_select') {
                    onMarkerSelect = handler;
                }
            });

            try {
                renderComponentWithMarkers({
                    activeFeedEntryId: 'ts-comment-1',
                    onCommentSelect: jest.fn(),
                });
                expect(lastThreadedAnnotationProps.isHighlighted).toBe(true);

                act(() => {
                    jest.advanceTimersByTime(2000);
                });
                expect(lastThreadedAnnotationProps.isHighlighted).toBe(false);

                act(() => {
                    onMarkerSelect?.({ id: 'ts-comment-1' });
                });
                expect(lastThreadedAnnotationProps.isHighlighted).toBe(true);
                expect(mockViewer.emit).not.toHaveBeenCalledWith(
                    'comment_markers',
                    expect.arrayContaining([expect.objectContaining({ selectionSeq: expect.any(Number) })]),
                );
            } finally {
                mockViewer.addListener.mockReset();
                jest.useRealTimers();
            }
        });

        test('should not clear comment_markers when the feed refreshes without a comment revision change', () => {
            const { rerender } = renderComponentWithMarkers({ activeFeedEntryId: 'ts-comment-1' });
            mockViewer.emit.mockClear();
            mockViewer.addListener.mockClear();

            rerender(
                <ActivityFeedV2
                    activeFeedEntryId="ts-comment-1"
                    currentUser={mockCurrentUser}
                    feedItems={[{ ...timestampedComment }] as ActivityFeedV2Props['feedItems']}
                    file={{ extension: 'mp4', file_version: { id: '1' }, permissions: { can_comment: true } }}
                    getViewer={mockGetViewer}
                    isTimestampedCommentsEnabled
                />,
            );

            expect(mockViewer.emit).not.toHaveBeenCalledWith('comment_markers', []);
            expect(mockViewer.emit).toHaveBeenCalledWith('comment_markers', [
                expect.objectContaining({
                    id: 'ts-comment-1',
                    isSelected: true,
                }),
            ]);
            expect(mockViewer.addListener).not.toHaveBeenCalled();
        });

        test('should keep marker isSelected when a reply is added', () => {
            const { rerender } = renderComponentWithMarkers({ activeFeedEntryId: 'ts-comment-1' });
            mockViewer.emit.mockClear();

            rerender(
                <ActivityFeedV2
                    activeFeedEntryId="ts-comment-1"
                    currentUser={mockCurrentUser}
                    feedItems={
                        [
                            {
                                ...timestampedComment,
                                replies: [
                                    {
                                        created_at: '2024-01-02T00:00:00Z',
                                        created_by: { id: '9', name: 'Replier', type: 'user' },
                                        id: 'reply-1',
                                        message: 'reply',
                                        modified_at: '2024-01-02T00:00:00Z',
                                        tagged_message: 'reply',
                                        type: 'comment',
                                    },
                                ],
                            },
                        ] as ActivityFeedV2Props['feedItems']
                    }
                    file={{ extension: 'mp4', file_version: { id: '1' }, permissions: { can_comment: true } }}
                    getViewer={mockGetViewer}
                    isTimestampedCommentsEnabled
                />,
            );

            expect(mockViewer.emit).not.toHaveBeenCalledWith('comment_markers', []);
            expect(mockViewer.emit).toHaveBeenCalledWith('comment_markers', [
                expect.objectContaining({
                    id: 'ts-comment-1',
                    isSelected: true,
                }),
            ]);
        });

        test('should clear marker isSelected when a later comment is added without changing the active entry', () => {
            const { rerender } = renderComponentWithMarkers({ activeFeedEntryId: 'ts-comment-1' });
            mockViewer.emit.mockClear();

            const laterComment = {
                ...timestampedComment,
                id: 'ts-comment-2',
                tagged_message: '#[timestamp:9000,versionId:1] Later',
            };
            rerender(
                <ActivityFeedV2
                    activeFeedEntryId="ts-comment-1"
                    currentUser={mockCurrentUser}
                    feedItems={[timestampedComment, laterComment] as ActivityFeedV2Props['feedItems']}
                    file={{ extension: 'mp4', file_version: { id: '1' }, permissions: { can_comment: true } }}
                    getViewer={mockGetViewer}
                    isTimestampedCommentsEnabled
                />,
            );

            expect(mockViewer.emit).not.toHaveBeenCalledWith('comment_markers', []);
            expect(mockViewer.emit).toHaveBeenCalledWith('comment_markers', [
                expect.objectContaining({ id: 'ts-comment-1', isSelected: false }),
                expect.objectContaining({ id: 'ts-comment-2', isSelected: false }),
            ]);
        });

        test('should keep marker isSelected when the deep-linked comment first appears in the feed', () => {
            const { rerender } = renderComponentWithMarkers({
                activeFeedEntryId: 'ts-comment-1',
                feedItems: [],
            });
            mockViewer.emit.mockClear();

            rerender(
                <ActivityFeedV2
                    activeFeedEntryId="ts-comment-1"
                    currentUser={mockCurrentUser}
                    feedItems={[timestampedComment] as ActivityFeedV2Props['feedItems']}
                    file={{ extension: 'mp4', file_version: { id: '1' }, permissions: { can_comment: true } }}
                    getViewer={mockGetViewer}
                    isTimestampedCommentsEnabled
                />,
            );

            expect(mockViewer.emit).toHaveBeenCalledWith('comment_markers', [
                expect.objectContaining({
                    id: 'ts-comment-1',
                    isSelected: true,
                }),
            ]);
        });

        test('should not send isSelected after a comment is deleted', () => {
            const otherComment = {
                ...timestampedComment,
                id: 'ts-comment-2',
                tagged_message: '#[timestamp:9000,versionId:1] Later',
            };
            const { rerender } = renderComponentWithMarkers({
                activeFeedEntryId: 'ts-comment-1',
                feedItems: [timestampedComment, otherComment] as ActivityFeedV2Props['feedItems'],
            });
            mockViewer.emit.mockClear();

            rerender(
                <ActivityFeedV2
                    activeFeedEntryId="ts-comment-1"
                    currentUser={mockCurrentUser}
                    feedItems={[timestampedComment] as ActivityFeedV2Props['feedItems']}
                    file={{ extension: 'mp4', file_version: { id: '1' }, permissions: { can_comment: true } }}
                    getViewer={mockGetViewer}
                    isTimestampedCommentsEnabled
                />,
            );

            expect(mockViewer.emit).toHaveBeenCalledWith('comment_markers', [
                expect.objectContaining({ id: 'ts-comment-1', isSelected: false }),
            ]);
        });

        test('should not send isSelected after a comment is edited', () => {
            const { rerender } = renderComponentWithMarkers({ activeFeedEntryId: 'ts-comment-1' });
            mockViewer.emit.mockClear();

            rerender(
                <ActivityFeedV2
                    activeFeedEntryId="ts-comment-1"
                    currentUser={mockCurrentUser}
                    feedItems={
                        [
                            { ...timestampedComment, tagged_message: '#[timestamp:5000,versionId:1] Edited' },
                        ] as ActivityFeedV2Props['feedItems']
                    }
                    file={{ extension: 'mp4', file_version: { id: '1' }, permissions: { can_comment: true } }}
                    getViewer={mockGetViewer}
                    isTimestampedCommentsEnabled
                />,
            );

            expect(mockViewer.emit).toHaveBeenCalledWith('comment_markers', [
                expect.objectContaining({ id: 'ts-comment-1', isSelected: false }),
            ]);
        });

        test('should emit comment_markers with frame annotation data', () => {
            renderComponentWithMarkers({ feedItems: [frameAnnotation] as ActivityFeedV2Props['feedItems'] });
            expect(mockViewer.emit).toHaveBeenCalledWith('comment_markers', [
                expect.objectContaining({
                    id: 'frame-ann-1',
                    time: 10,
                    type: 'annotation',
                }),
            ]);
        });

        test('should include author avatar and initial in markers', () => {
            renderComponentWithMarkers();
            expect(mockViewer.emit).toHaveBeenCalledWith('comment_markers', [
                expect.objectContaining({
                    initial: 'C',
                    colorIndex: 2,
                }),
            ]);
        });

        test('should register comment_marker_select listener on viewer', () => {
            renderComponentWithMarkers();
            expect(mockViewer.addListener).toHaveBeenCalledWith('comment_marker_select', expect.any(Function));
        });

        test('should remove comment_marker_select listener on unmount', () => {
            const { unmount } = renderComponentWithMarkers();
            mockViewer.emit.mockClear();
            unmount();
            expect(mockViewer.emit).toHaveBeenCalledWith('comment_markers', []);
            expect(mockViewer.removeListener).toHaveBeenCalledWith('comment_marker_select', expect.any(Function));
        });

        test('should re-attach comment markers when the file version changes', () => {
            const oldViewer = {
                addListener: jest.fn(),
                emit: jest.fn(),
                isDestroyed: jest.fn(() => false),
                removeListener: jest.fn(),
            };
            const newViewer = {
                addListener: jest.fn(),
                emit: jest.fn(),
                isDestroyed: jest.fn(() => false),
                removeListener: jest.fn(),
            };
            const getViewer = jest.fn(() => oldViewer);
            const { rerender } = renderComponentWithMarkers({
                file: { extension: 'mp3', file_version: { id: '1' }, permissions: { can_comment: true } },
                getViewer,
                isAudioPlayerV2Enabled: true,
            });

            expect(oldViewer.addListener).toHaveBeenCalledWith('comment_marker_select', expect.any(Function));

            oldViewer.isDestroyed.mockReturnValue(true);
            getViewer.mockReturnValue(newViewer);
            const newVersionComment = { ...timestampedComment, tagged_message: '#[timestamp:5000,versionId:2] Hello' };
            rerender(
                <ActivityFeedV2
                    currentUser={mockCurrentUser}
                    feedItems={[newVersionComment] as ActivityFeedV2Props['feedItems']}
                    file={{ extension: 'mp3', file_version: { id: '2' }, permissions: { can_comment: true } }}
                    getViewer={getViewer}
                    isAudioPlayerV2Enabled
                    isTimestampedCommentsEnabled
                />,
            );

            expect(oldViewer.removeListener).toHaveBeenCalledWith('comment_marker_select', expect.any(Function));
            expect(oldViewer.emit).not.toHaveBeenCalledWith('comment_markers', []);
            expect(newViewer.emit).toHaveBeenCalledWith('comment_markers', [
                expect.objectContaining({ id: 'ts-comment-1' }),
            ]);
            expect(newViewer.addListener).toHaveBeenCalledWith('comment_marker_select', expect.any(Function));
        });

        test('should not include non-timestamped comments in markers', () => {
            renderComponentWithMarkers({ feedItems: [mockComment] as ActivityFeedV2Props['feedItems'] });
            expect(mockViewer.emit).toHaveBeenCalledWith('comment_markers', []);
        });

        test('should not include page-based annotations in markers', () => {
            renderComponentWithMarkers({ feedItems: [mockAnnotation] as ActivityFeedV2Props['feedItems'] });
            expect(mockViewer.emit).toHaveBeenCalledWith('comment_markers', []);
        });
    });

    describe('task modal wiring', () => {
        type CreateTaskParams = Parameters<CreateTaskCallback>;
        type OnSubmitErrorParam = Parameters<NonNullable<TaskModalV2Props['onSubmitError']>>[0];

        const currentUser: ActivityFeedV2Props['currentUser'] = { id: 'user-1', name: 'Me', type: 'user' };
        const submitTaskModalArgs: [
            CreateTaskParams[0],
            CreateTaskParams[1],
            CreateTaskParams[2],
            CreateTaskParams[3],
            CreateTaskParams[4],
        ] = ['msg', [], 'APPROVAL', null, 'ALL_ASSIGNEES'];

        const buildTaskAuthoredBy = (userId: string, id: string) => ({
            ...mockTask,
            created_by: {
                ...mockTask.created_by,
                target: { ...mockTask.created_by.target, id: userId },
            },
            id,
        });

        const createTaskThatSucceeds = () =>
            jest.fn<ReturnType<CreateTaskCallback>, CreateTaskParams>(
                (_text, _approvers, _type, _due, _rule, onSuccess) => onSuccess(),
            );

        const renderFeed = (props: Partial<ActivityFeedV2Props> = {}) =>
            render(
                <ActivityFeedV2
                    currentUser={currentUser}
                    feedItems={[mockComment] as ActivityFeedV2Props['feedItems']}
                    {...props}
                />,
            );

        const submitTaskModal = (onSuccess = jest.fn(), onError = jest.fn()) => {
            act(() => {
                lastTaskModalProps.createTask?.(...submitTaskModalArgs, onSuccess, onError);
            });
            return { onError, onSuccess };
        };

        test('should forward create-mode props to TaskModalV2', () => {
            renderFeed({ createTask: jest.fn(), file: { id: '12345' }, onTaskUpdate: jest.fn() });
            expect(lastTaskModalProps.mode).toBeUndefined();
            expect(lastTaskModalProps.editingTask).toBeUndefined();
            expect(lastTaskModalProps.fileId).toBe('12345');
            expect(lastTaskModalProps.taskType).toBe('APPROVAL');
            expect(lastTaskModalProps.isOpen).toBe(false);
        });

        test('should fetch assignees through getApproverAsync and preserve group entries', async () => {
            const getApproverAsync = jest.fn().mockResolvedValue([
                {
                    id: '7',
                    item: { email: 'a@b.com', id: '7', login: 'a@b.com', name: 'Alice', type: 'user' },
                    name: 'Alice',
                },
                { id: '9', item: { id: '9', name: 'Designers', type: 'group' }, name: 'Designers' },
            ]);
            const getMentionAsync = jest.fn();
            renderFeed({ createTask: jest.fn(), getApproverAsync, getMentionAsync });

            const result = await lastTaskModalProps.fetchUsers?.('  des  ');

            expect(getApproverAsync).toHaveBeenCalledWith('des');
            expect(getMentionAsync).not.toHaveBeenCalled();
            expect(result).toEqual([
                { email: 'a@b.com', id: 7, name: 'Alice', type: 'user', value: '7' },
                { email: '', id: 9, name: 'Designers', type: 'group', value: '9' },
            ]);
        });

        test('should return empty assignee results when the query is empty, getApproverAsync is missing, or it rejects', async () => {
            const getApproverAsync = jest.fn().mockRejectedValue(new Error('API error'));
            renderFeed({ createTask: jest.fn(), getApproverAsync });
            expect(await lastTaskModalProps.fetchUsers?.('   ')).toEqual([]);
            expect(getApproverAsync).not.toHaveBeenCalled();
            expect(await lastTaskModalProps.fetchUsers?.('query')).toEqual([]);
            expect(getApproverAsync).toHaveBeenCalledWith('query');

            renderFeed({ createTask: jest.fn() });
            expect(await lastTaskModalProps.fetchUsers?.('query')).toEqual([]);
        });

        test('should forward createTask arguments and callbacks from the modal to the parent', () => {
            const createTask = jest.fn();
            renderFeed({ createTask });
            const { onError } = submitTaskModal();

            expect(createTask).toHaveBeenCalledTimes(1);
            const [text, approvers, type, dueDate, rule, onSuccessArg, onErrorArg] = createTask.mock.calls[0];
            expect(text).toBe('msg');
            expect(approvers).toEqual([]);
            expect(type).toBe('APPROVAL');
            expect(dueDate).toBeNull();
            expect(rule).toBe('ALL_ASSIGNEES');
            expect(typeof onSuccessArg).toBe('function');
            expect(onErrorArg).toBe(onError);
        });

        test('should invoke onError when createTask is not wired', () => {
            renderFeed();
            const { onSuccess, onError } = submitTaskModal();
            expect(onSuccess).not.toHaveBeenCalled();
            expect(onError).toHaveBeenCalledWith(
                expect.objectContaining({ code: 'create_task_unavailable', status: 0 }),
            );
        });

        test('should surface onSubmitError value on the modal error prop', () => {
            renderFeed({ createTask: jest.fn() });
            expect(lastTaskModalProps.error).toBeUndefined();
            const apiError: OnSubmitErrorParam = {
                code: 'server_error',
                context_info: {},
                help_url: '',
                message: 'kaboom',
                request_id: 'req-1',
                status: 500,
                type: 'error',
            };
            act(() => {
                lastTaskModalProps.onSubmitError?.(apiError);
            });
            expect(lastTaskModalProps.error).toEqual(apiError);
        });

        test('should scroll to a newly created task authored by the current user', () => {
            const createTask = createTaskThatSucceeds();
            const newUserTask = buildTaskAuthoredBy('user-1', 'new-task');
            const { rerender } = renderFeed({ createTask });
            mockScrollTo.mockClear();

            submitTaskModal();
            expect(mockScrollTo).not.toHaveBeenCalled();

            rerender(
                <ActivityFeedV2
                    createTask={createTask}
                    currentUser={currentUser}
                    feedItems={[mockComment, newUserTask] as ActivityFeedV2Props['feedItems']}
                />,
            );
            expect(mockScrollTo).toHaveBeenLastCalledWith('new-task');
        });

        test('should not scroll to a task authored by another user after create', () => {
            const createTask = createTaskThatSucceeds();
            const strangerTask = buildTaskAuthoredBy('stranger', 'stranger-task');
            const { rerender } = renderFeed({ createTask });
            mockScrollTo.mockClear();

            submitTaskModal();
            rerender(
                <ActivityFeedV2
                    createTask={createTask}
                    currentUser={currentUser}
                    feedItems={[mockComment, strangerTask] as ActivityFeedV2Props['feedItems']}
                />,
            );
            expect(mockScrollTo).not.toHaveBeenCalled();
        });

        test('should not throw when a task item is missing created_by.target', () => {
            const createTask = createTaskThatSucceeds();
            const brokenTask = {
                ...mockTask,
                created_by: { ...mockTask.created_by, target: undefined },
                id: 'broken-task',
            };
            const { rerender } = renderFeed({ createTask });
            mockScrollTo.mockClear();

            submitTaskModal();
            expect(() =>
                rerender(
                    <ActivityFeedV2
                        createTask={createTask}
                        currentUser={currentUser}
                        feedItems={[mockComment, brokenTask] as ActivityFeedV2Props['feedItems']}
                    />,
                ),
            ).not.toThrow();
            expect(mockScrollTo).not.toHaveBeenCalled();
        });
    });
});
