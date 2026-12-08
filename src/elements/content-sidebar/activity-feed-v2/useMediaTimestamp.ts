import * as React from 'react';

import { formatByTimeFormat, formatTimeRange, MEDIA_CONTAINER_SELECTOR, MEDIA_ELEMENT_SELECTOR } from './useTimeFormat';
import type { TimeFormat } from './useTimeFormat';
import type { CommentRangeDraft, ViewerHandle } from './types';

const VIEWER_POLL_MS = 500;
/** How long the preview width and height must stay the same before a drag-created range is applied. */
const PREVIEW_SIZE_STABLE_MS = 100;
/** Stop polling after this long even if the preview size never sits still, then apply any pending range. */
const PREVIEW_SIZE_SETTLE_LIMIT_MS = 750;

export const EVENT_RANGE_DRAFT = 'comment_range_draft';
export const EVENT_RANGE_DRAFT_CHANGE = 'comment_range_draft_change';
export const EVENT_RANGE_DRAFT_CLEAR = 'comment_range_draft_clear';
export const EVENT_RANGE_DRAFT_DISMISS = 'comment_range_draft_dismiss';
export const EVENT_RANGE_DRAG_CREATE = 'comment_range_compose';

const findMediaElement = (): HTMLMediaElement | null => {
    if (typeof document === 'undefined') {
        return null;
    }
    const container = document.querySelector(MEDIA_CONTAINER_SELECTOR);
    return container?.querySelector<HTMLMediaElement>(MEDIA_ELEMENT_SELECTOR) ?? null;
};

const captureCurrentMs = (media: HTMLMediaElement | null): number => {
    if (!media) {
        return 0;
    }
    return Math.floor(media.currentTime * 1000);
};

const readPreviewSize = (): { height: number; width: number } => {
    if (typeof document === 'undefined') {
        return { height: 0, width: 0 };
    }
    const container = document.querySelector(MEDIA_CONTAINER_SELECTOR);
    if (!container) {
        return { height: 0, width: 0 };
    }
    const { height, width } = container.getBoundingClientRect();
    return { height: Math.round(height), width: Math.round(width) };
};

export const seekMediaToMs = (ms: number, getViewer?: () => ViewerHandle | null): void => {
    const viewer = getViewer?.();
    if (viewer?.setMediaTime) {
        viewer.pause?.();
        viewer.setMediaTime(ms / 1000);
        return;
    }

    const media = findMediaElement();
    if (!media) return;
    media.currentTime = ms / 1000;
    media.pause();
};

const ACTIVITY_FEED_EDITOR_SELECTOR = '.bcs-NewActivityFeed-editor [contenteditable="true"]';

/** Focuses the Activity composer. A no-op when the feed is not mounted yet. */
export const focusActivityFeedEditor = (): void => {
    if (typeof document === 'undefined') {
        return;
    }
    document.querySelector<HTMLElement>(ACTIVITY_FEED_EDITOR_SELECTOR)?.focus();
};

export interface UseMediaTimestampResult {
    /** Defaults to "0:00" until the first capture. */
    formattedTimestamp: string;
    isPressed: boolean;
    onPressedChange: (pressed: boolean) => void;
    /** Unchecks the timestamp toggle. Also emits comment_range_draft_clear when ranges are allowed. */
    clearRange: () => void;
    /** End of the composer's selected range. Undefined until the user drags a range handle. */
    timestampEndMs?: number;
    timestampMs: number;
}

export type PendingCommentRange = { endMs?: number; startMs: number };

export type CommentRangeDragCreateContextValue = {
    consumePendingDragCreate: () => PendingCommentRange | null;
    hasPendingDragCreate: () => boolean;
    version: number;
};

/** Stash owned by sidebar chrome for a drag create that arrived before the feed was mounted. */
export const CommentRangeDragCreateContext = React.createContext<CommentRangeDragCreateContextValue | null>(null);

export interface UseMediaTimestampOptions {
    /** True when the viewer can draw range handles: audio player v2 or video. */
    allowRanges?: boolean;
    getViewer?: () => ViewerHandle | null;
}

export const readRangeChange = (payload: unknown): PendingCommentRange | null => {
    const { endMs, startMs } = (payload ?? {}) as Partial<CommentRangeDraft>;
    if (!Number.isSafeInteger(startMs) || (startMs as number) < 0) {
        return null;
    }
    const start = startMs as number;
    const hasEnd = Number.isSafeInteger(endMs) && (endMs as number) > start;
    return { endMs: hasEnd ? (endMs as number) : undefined, startMs: start };
};

/**
 * Behavior:
 * - Pressed off: captured value never updates.
 * - Pressed on while media is playing: captured value frozen until pause/seek.
 * - Pressed on while media is paused: captured value updates on pause/seek.
 * - Toggle off->on: captures current time and pauses the media if it was playing.
 * - Comment posted or viewer dismisses the draft: toggle off. When ranges are allowed, emits
 *   comment_range_draft_clear for a point timestamp or a range.
 * - Viewer drag create: checkbox on, reported range pinned, no comment_range_draft echo.
 *   Applied once the preview width and height stop changing, then again after the composer
 *   is focused, so a keyboard resize cannot retrigger the composer.
 * - New media src: captured value resets to 0; pressed state persists. A dragged range survives
 *   untouched, since a src change on the same element is a token refresh, not different content.
 * - New media element: any selected range is dropped.
 */
export const useMediaTimestamp = (
    enabled: boolean,
    timeFormat: TimeFormat,
    fps: number,
    { allowRanges = false, getViewer }: UseMediaTimestampOptions = {},
): UseMediaTimestampResult => {
    const [isPressed, setIsPressed] = React.useState(false);
    const [timestampMs, setTimestampMs] = React.useState(0);
    const isPressedRef = React.useRef(isPressed);
    const dragCreateContext = React.useContext(CommentRangeDragCreateContext);
    const isLoadingRef = React.useRef(false);

    const isRangeEnabled = enabled && allowRanges;
    const isRangePinnedRef = React.useRef(false);
    const [timestampEndMs, setTimestampEndMs] = React.useState<number | undefined>(undefined);

    /** Tells the viewer to show range handles at these positions. An absent end draws them collapsed. */
    const emitDraft = React.useCallback(
        (startMs: number, endMs?: number) => {
            if (!isRangeEnabled) {
                return;
            }
            getViewer?.()?.emit(EVENT_RANGE_DRAFT, { endMs: endMs ?? null, startMs });
        },
        [getViewer, isRangeEnabled],
    );

    /** Tells the viewer to hide the range handles. */
    const emitClear = React.useCallback(() => {
        if (!isRangeEnabled) {
            return;
        }
        getViewer?.()?.emit(EVENT_RANGE_DRAFT_CLEAR, undefined);
    }, [getViewer, isRangeEnabled]);

    // Reset state when disabled (e.g. switching from a media file to a non-media file)
    // so a re-enable does not leak the previous file's pressed state or captured ms.
    React.useEffect(() => {
        if (!enabled) {
            isPressedRef.current = false;
            setIsPressed(false);
            setTimestampMs(0);
            isLoadingRef.current = false;
            isRangePinnedRef.current = false;
            setTimestampEndMs(undefined);
        }
    }, [enabled]);

    const uncheckTimestamp = React.useCallback(() => {
        isPressedRef.current = false;
        setIsPressed(false);
        isRangePinnedRef.current = false;
        setTimestampEndMs(undefined);
        emitClear();
    }, [emitClear]);

    /** Drops a point timestamp or a range. Shared by posting a comment and the viewer dismissing the draft. */
    const clearRange = React.useCallback(() => {
        if (!isPressedRef.current) {
            return;
        }
        uncheckTimestamp();
    }, [uncheckTimestamp]);

    const onPressedChange = React.useCallback(
        (pressed: boolean) => {
            if (!enabled) {
                return;
            }
            if (!pressed) {
                uncheckTimestamp();
                return;
            }
            const media = findMediaElement();
            if (!media) {
                return;
            }
            if (!media.paused) {
                media.pause();
            }
            const capturedMs = captureCurrentMs(media);
            isPressedRef.current = true;
            setIsPressed(true);
            setTimestampMs(capturedMs);
            isRangePinnedRef.current = false;
            setTimestampEndMs(undefined);
            emitDraft(capturedMs);
        },
        [emitDraft, enabled, uncheckTimestamp],
    );

    // Drag create is an initiation, not a checkbox toggle: pin the reported range and do not emit a
    // draft. Emitting comment_range_draft would collapse the waveform handles the viewer just drew.
    const adoptRange = React.useCallback((change: PendingCommentRange) => {
        isPressedRef.current = true;
        setIsPressed(true);
        setTimestampMs(change.startMs);
        setTimestampEndMs(change.endMs);
        isRangePinnedRef.current = change.endMs !== undefined;
        focusActivityFeedEditor();
    }, []);

    // Consume the range only after the size settles, so a dismiss during the resize still drops it.
    // A dismiss bumps the context version, which cancels this run and starts one that finds nothing pending.
    React.useEffect(() => {
        if (!isRangeEnabled || !dragCreateContext?.hasPendingDragCreate()) {
            return undefined;
        }

        let animationFrameId = 0;
        let startedAt: number | undefined;
        let stableSince: number | undefined;
        let previousSize: { height: number; width: number } | undefined;
        let composerFocused = false;

        const applyRangeWhenPreviewSizeSettles = (frameTime: number) => {
            if (startedAt === undefined) {
                startedAt = frameTime;
            }
            const size = readPreviewSize();
            const sizeChanged =
                previousSize === undefined || size.width !== previousSize.width || size.height !== previousSize.height;
            previousSize = size;
            if (sizeChanged) {
                stableSince = frameTime;
            }
            const sizeSettled = frameTime - (stableSince ?? frameTime) >= PREVIEW_SIZE_STABLE_MS;
            const settleTimedOut = frameTime - startedAt >= PREVIEW_SIZE_SETTLE_LIMIT_MS;
            if (!sizeSettled && !settleTimedOut) {
                animationFrameId = window.requestAnimationFrame(applyRangeWhenPreviewSizeSettles);
                return;
            }
            // Focusing the composer opens the keyboard on Android, which shrinks the preview.
            // Apply the range only after that resize stops. iOS does not relayout for the keyboard.
            if (!composerFocused) {
                composerFocused = true;
                focusActivityFeedEditor();
                startedAt = frameTime;
                stableSince = frameTime;
                previousSize = size;
                animationFrameId = window.requestAnimationFrame(applyRangeWhenPreviewSizeSettles);
                return;
            }
            const pendingRange = dragCreateContext.consumePendingDragCreate();
            if (pendingRange) {
                adoptRange(pendingRange);
            }
        };

        animationFrameId = window.requestAnimationFrame(applyRangeWhenPreviewSizeSettles);
        return () => window.cancelAnimationFrame(animationFrameId);
    }, [adoptRange, dragCreateContext, isRangeEnabled]);

    React.useEffect(() => {
        if (!enabled || typeof document === 'undefined') {
            return undefined;
        }

        let observer: MutationObserver | null = null;
        let attached: HTMLMediaElement | null = null;

        const handlePauseOrSeek = () => {
            // Skip captures during a fresh-src load: currentTime is mid-reset and
            // would clobber the value handleLoadStart already set to 0.
            if (isLoadingRef.current) {
                return;
            }
            // The user has dragged handles, so playhead no longer moves the start value.
            if (isRangePinnedRef.current) {
                return;
            }
            if (isPressedRef.current && attached) {
                const capturedMs = captureCurrentMs(attached);
                setTimestampMs(capturedMs);
                emitDraft(capturedMs); // Update position of handles to the current paused/seeked time.
            }
        };

        const handleLoadStart = () => {
            isLoadingRef.current = true;
            if (isRangePinnedRef.current) {
                return;
            }
            setTimestampMs(0);
        };

        const handleLoadedData = () => {
            isLoadingRef.current = false;
        };

        const detach = () => {
            if (!attached) return;
            attached.removeEventListener('pause', handlePauseOrSeek);
            attached.removeEventListener('seeked', handlePauseOrSeek);
            attached.removeEventListener('loadstart', handleLoadStart);
            attached.removeEventListener('loadeddata', handleLoadedData);
            attached = null;
        };

        const tryAttach = (): boolean => {
            const media = findMediaElement();
            if (!media) {
                return false;
            }
            if (media === attached) {
                return true;
            }
            detach();
            media.addEventListener('pause', handlePauseOrSeek);
            media.addEventListener('seeked', handlePauseOrSeek);
            media.addEventListener('loadstart', handleLoadStart);
            media.addEventListener('loadeddata', handleLoadedData);
            attached = media;
            return true;
        };

        // Keep observing so listeners migrate when preview replaces the media
        // element (different file). Element-replacement is invisible to loadstart,
        // which only fires for src changes on the same element.
        if (typeof MutationObserver !== 'undefined') {
            observer = new MutationObserver(() => {
                if (findMediaElement() !== attached) {
                    tryAttach();
                }
            });
            observer.observe(document.body, { childList: true, subtree: true });
        }

        tryAttach();

        return () => {
            observer?.disconnect();
            detach();
        };
    }, [emitDraft, enabled]);

    React.useEffect(() => {
        if (!isRangeEnabled) {
            return undefined;
        }
        const handleRangeChange = (payload: unknown) => {
            const change = readRangeChange(payload);
            if (!change || !isPressedRef.current) {
                return;
            }
            isRangePinnedRef.current = change.endMs !== undefined;
            setTimestampMs(change.startMs);
            setTimestampEndMs(change.endMs);
        };

        // Poll for the viewer until we find one.
        let attachedViewer: ViewerHandle | null = null;
        let pollId: ReturnType<typeof setInterval> | undefined;

        const attachWhenReady = () => {
            const viewer = getViewer?.() ?? null;
            if (!viewer) {
                return;
            }
            viewer.addListener(EVENT_RANGE_DRAFT_CHANGE, handleRangeChange);
            viewer.addListener(EVENT_RANGE_DRAFT_DISMISS, clearRange);
            attachedViewer = viewer;
            clearInterval(pollId);
        };

        attachWhenReady();
        if (!attachedViewer) {
            pollId = setInterval(attachWhenReady, VIEWER_POLL_MS);
        }

        return () => {
            clearInterval(pollId);
            attachedViewer?.removeListener(EVENT_RANGE_DRAFT_CHANGE, handleRangeChange);
            attachedViewer?.removeListener(EVENT_RANGE_DRAFT_DISMISS, clearRange);
        };
    }, [clearRange, getViewer, isRangeEnabled]);

    // Take down any handles still up for a composer that is going away.
    React.useEffect(
        () => () => {
            if (isPressedRef.current) {
                emitClear();
            }
        },
        [emitClear],
    );

    return {
        formattedTimestamp:
            timestampEndMs !== undefined
                ? formatTimeRange(timestampMs, timestampEndMs, timeFormat, fps)
                : formatByTimeFormat(timestampMs, timeFormat, fps),
        isPressed,
        onPressedChange,
        clearRange,
        timestampEndMs,
        timestampMs,
    };
};
