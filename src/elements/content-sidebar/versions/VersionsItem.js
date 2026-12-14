/**
 * @flow
 * @file Versions Item component
 * @author Box
 */

import * as React from 'react';
import { FormattedMessage } from 'react-intl';
import { VersionItem } from '@box/version-history';
import messages from './messages';
import selectors from '../../common/selectors/version';
import sizeUtil from '../../../utils/size';
import VersionsItemActions from './VersionsItemActions';
import VersionsItemButton from './VersionsItemButton';
import VersionsItemBadge from './VersionsItemBadge';
import VersionsItemRetention from './VersionsItemRetention';
import { ReadableTime } from '../../../components/time';
import { useFeatureEnabled } from '../../common/feature-checking';
import {
    FILE_REQUEST_NAME,
    VERSION_DELETE_ACTION,
    VERSION_PROMOTE_ACTION,
    VERSION_RESTORE_ACTION,
    VERSION_RETENTION_INDEFINITE,
    VERSION_UPLOAD_ACTION,
} from '../../../constants';
import type { BoxItemVersion } from '../../../common/types/core';
import type { VersionActionCallback, VersionCompareCallback } from './flowTypes';
import './VersionsItem.scss';

type Props = {
    comparedVersionId?: string,
    fileId: string,
    isArchived?: boolean,
    isCurrent?: boolean,
    isSelected?: boolean,
    isWatermarked?: boolean,
    onCompare?: VersionCompareCallback,
    onDelete?: VersionActionCallback,
    onDownload?: VersionActionCallback,
    onPreview?: VersionActionCallback,
    onPromote?: VersionActionCallback,
    onRestore?: VersionActionCallback,
    version: BoxItemVersion,
    versionCount: number,
    versionLimit: number,
};

const ACTION_MAP = {
    [VERSION_DELETE_ACTION]: messages.versionDeletedBy,
    [VERSION_RESTORE_ACTION]: messages.versionRestoredBy,
    [VERSION_PROMOTE_ACTION]: messages.versionPromotedBy,
    [VERSION_UPLOAD_ACTION]: messages.versionUploadedBy,
};
const FILE_EXTENSIONS_OFFICE = ['xlsb', 'xlsm', 'xlsx'];
const FIVE_MINUTES_MS = 5 * 60 * 1000;

const VersionsItem = ({
    comparedVersionId,
    fileId,
    isArchived = false,
    isCurrent = false,
    isSelected = false,
    isWatermarked = false,
    onCompare,
    onDelete,
    onDownload,
    onPreview,
    onPromote,
    onRestore,
    version,
    versionCount,
    versionLimit,
}: Props) => {
    const isModernized = useFeatureEnabled('versionHistoryModernization.enabled');
    const {
        created_at: createdAt,
        extension,
        id: versionId,
        is_download_available,
        permissions = {},
        restored_at: restoredAt,
        retention,
        size,
        trashed_at: trashedAt,
        version_number: versionNumber,
        version_promoted: versionPromoted,
    } = version;
    const { can_delete, can_download, can_preview, can_upload } = permissions;
    const { applied_at: retentionAppliedAt, disposition_at: retentionDispositionAt } = retention || {};
    const retentionDispositionAtDate = retentionDispositionAt && new Date(retentionDispositionAt);

    // Version info helpers
    const versionAction = selectors.getVersionAction(version);
    const versionInteger = versionNumber ? parseInt(versionNumber, 10) : 1;
    const versionTime = restoredAt || trashedAt || createdAt;
    const versionTimestamp = versionTime && new Date(versionTime).getTime();
    const versionUserName = selectors.getVersionUser(version).name || (
        <FormattedMessage {...messages.versionUserUnknown} />
    );
    const versionDisplayName =
        versionUserName !== FILE_REQUEST_NAME ? (
            versionUserName
        ) : (
            <FormattedMessage {...messages.fileRequestDisplayName} />
        );
    // Version state helpers
    const isDeleted = versionAction === VERSION_DELETE_ACTION;
    const isDownloadable = !!is_download_available;
    const isLimited = versionCount - versionInteger >= versionLimit;
    const isOffice = FILE_EXTENSIONS_OFFICE.includes(extension);
    const isRestricted = (isOffice || isWatermarked) && !isCurrent;
    const isRetained = !!retentionAppliedAt && (!retentionDispositionAtDate || retentionDispositionAtDate > new Date());

    // Version action helpers
    const canPreview = can_preview && !isDeleted && !isLimited && !isRestricted;
    const showDelete = can_delete && !isDeleted && !isArchived && !isCurrent;
    const showDownload = can_download && !isDeleted && isDownloadable;
    const showPromote = can_upload && !isDeleted && !isArchived && !isCurrent;
    const showRestore = can_delete && isDeleted && !isArchived;
    const showPreview = canPreview && !isSelected;
    const hasActions = showDelete || showDownload || showPreview || showPromote || showRestore;

    // Version action callback helper
    const handleAction = (handler?: VersionActionCallback) => (): void => {
        if (handler) {
            handler(versionId);
        }
    };

    if (isModernized) {
        // VersionItem shows a menu item only when its handler is passed.
        const getMenuAction = (isVisible: ?boolean, handler?: VersionActionCallback) =>
            !isLimited && isVisible ? handleAction(handler) : undefined;
        const versionUser = selectors.getVersionUser(version);
        const { winning_retention_policy: retentionPolicy } = retention || {};
        const isRetainedIndefinitely = retentionPolicy?.retention_length === VERSION_RETENTION_INDEFINITE;
        const versionRetention = isRetained
            ? {
                  dispositionAction: retentionPolicy?.disposition_action,
                  dispositionAt: isRetainedIndefinitely ? undefined : retentionDispositionAt,
              }
            : undefined;
        // VersionItem shows the compare toggle only when this handler is passed.
        const handleCompareChange =
            onCompare && canPreview && !isCurrent
                ? (isCompared: boolean) => onCompare(versionId, isCompared)
                : undefined;

        return (
            <div className="bcs-VersionsItem bcs-VersionsItem--modernized">
                <VersionItem
                    action={versionAction}
                    authorName={versionUser.name || undefined}
                    isCompared={!!comparedVersionId && comparedVersionId === versionId}
                    isCurrent={isCurrent}
                    isDisabled={!canPreview}
                    isFileRequest={versionUser.name === FILE_REQUEST_NAME}
                    isSelected={isSelected}
                    onCompareChange={handleCompareChange}
                    onDelete={getMenuAction(showDelete, onDelete)}
                    onDownload={getMenuAction(showDownload, onDownload)}
                    onPreview={getMenuAction(showPreview, onPreview)}
                    onPromote={getMenuAction(showPromote, onPromote)}
                    onRestore={getMenuAction(showRestore, onRestore)}
                    onSelect={handleAction(onPreview)}
                    promotedFromVersion={versionPromoted ? parseInt(versionPromoted, 10) : undefined}
                    retention={versionRetention}
                    size={size}
                    timestamp={versionTimestamp || undefined}
                    versionNumber={versionInteger}
                />
                {isLimited && hasActions && (
                    <div className="bcs-VersionsItem-footer">
                        <FormattedMessage {...messages.versionLimitExceeded} values={{ versionLimit }} />
                    </div>
                )}
            </div>
        );
    }

    return (
        <div className="bcs-VersionsItem">
            <VersionsItemButton
                fileId={fileId}
                isCurrent={isCurrent}
                isDisabled={!canPreview}
                isSelected={isSelected}
                onClick={handleAction(onPreview)}
            >
                <div className="bcs-VersionsItem-badge">
                    <VersionsItemBadge isCurrent={isCurrent} versionNumber={versionNumber} />
                </div>

                <div className="bcs-VersionsItem-details">
                    {isCurrent && (
                        <div className="bcs-VersionsItem-current">
                            <FormattedMessage {...messages.versionCurrent} />
                        </div>
                    )}

                    <div className="bcs-VersionsItem-log" data-testid="bcs-VersionsItem-log" title={versionDisplayName}>
                        <FormattedMessage
                            {...ACTION_MAP[versionAction]}
                            values={{ name: versionDisplayName, versionPromoted }}
                        />
                    </div>

                    <div className="bcs-VersionsItem-info" data-testid="bcs-VersionsItem-info">
                        {versionTimestamp && (
                            <time className="bcs-VersionsItem-date" dateTime={versionTime}>
                                <ReadableTime
                                    alwaysShowTime
                                    relativeThreshold={FIVE_MINUTES_MS}
                                    timestamp={versionTimestamp}
                                />
                            </time>
                        )}
                        {!!size && <span className="bcs-VersionsItem-size">{sizeUtil(size)}</span>}
                    </div>

                    {isRetained && (
                        <div className="bcs-VersionsItem-retention" data-testid="bcs-VersionsItem-retention">
                            <VersionsItemRetention retention={retention} />
                        </div>
                    )}

                    {isLimited && hasActions && (
                        <div className="bcs-VersionsItem-footer">
                            <FormattedMessage {...messages.versionLimitExceeded} values={{ versionLimit }} />
                        </div>
                    )}
                </div>
            </VersionsItemButton>

            {!isLimited && hasActions && (
                <VersionsItemActions
                    fileId={fileId}
                    isCurrent={isCurrent}
                    isRetained={isRetained}
                    onDelete={handleAction(onDelete)}
                    onDownload={handleAction(onDownload)}
                    onPreview={handleAction(onPreview)}
                    onPromote={handleAction(onPromote)}
                    onRestore={handleAction(onRestore)}
                    showDelete={showDelete}
                    showDownload={showDownload}
                    showPreview={showPreview}
                    showPromote={showPromote}
                    showRestore={showRestore}
                />
            )}
        </div>
    );
};
export default VersionsItem;
