import type { BoxItemVersionMini, Reply, User } from './core';
import type { ActionItemError, Comment, FeedItemStatus } from './feed';

export type Frame = {
    type: 'frame';
    value: number;
};

export type Page = {
    type: 'page';
    value: number;
};

export type Rect = {
    fill?: {
        color: string;
    };
    height: number;
    stroke?: {
        color: string;
        size: number;
    };
    type: 'rect';
    width: number;
    x: number;
    y: number;
};

export type TargetDrawing = {
    location: Frame | Page;
    type: 'drawing';
};

export type TargetHighlight = {
    location: Page;
    text?: string;
    type: 'highlight';
};

export type TargetRegion = {
    location: Frame | Page;
    shape?: Rect;
    type: 'region';
};

export type TargetPoint = {
    location: Page;
    type: 'point';
    x: number;
    y: number;
};

export type Target = TargetDrawing | TargetHighlight | TargetPoint | TargetRegion;

export type AnnotationPermission = {
    can_delete?: boolean;
    can_edit?: boolean;
    can_reply?: boolean;
    can_resolve?: boolean;
};

export type Resolution = {
    resolved_at?: string | null;
    resolved_by?: User | null;
};

export type Annotation = {
    /** Stable presentation identity retained when an optimistic item receives its API id. */
    clientId?: string;
    created_at: string;
    created_by: User;
    description?: Reply;
    error?: ActionItemError; // Doesn't come from the API but used in the FeedItems,
    file_version: BoxItemVersionMini | null;
    id: string;
    isPending?: boolean; // Doesn't come from the API but used in the FeedItems,
    isRepliesLoading?: boolean;
    modified_at: string;
    modified_by: User;
    permissions: AnnotationPermission;
    replies?: Array<Comment>;
    resolution?: Resolution | null;
    status?: FeedItemStatus;
    target: Target;
    total_reply_count?: number;
    type: 'annotation';
};

export type Annotations = {
    entries: Array<Annotation>;
    limit: number;
    next_marker: string | null;
};

export type NewAnnotation = {
    description?: {
        message: string;
    };
    target: Target;
};
