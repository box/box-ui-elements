// @flow
import * as React from 'react';
import type { IntlShape } from 'react-intl';
import { Comment as CommentIcon } from '@box/blueprint-web-assets/icons/Medium';
import { Comment as CommentIconFilled } from '@box/blueprint-web-assets/icons/MediumFilled';
import { IconIconBlue, Size5 } from '@box/blueprint-web-assets/tokens/tokens';
import messages from '../common/messages';
import './SidebarNavActivityBadge.scss';

const ACTIVITY_BADGE_MAX = 99;

export function getActivityBadgeLabels(intl: IntlShape, count?: number) {
    if (count == null || !Number.isSafeInteger(count) || count <= 0) {
        return { activityTitle: intl.formatMessage(messages.sidebarActivityTitle), activityBadgeText: undefined };
    }

    return {
        activityTitle: intl.formatMessage(messages.sidebarActivityTitleWithCount, { count }),
        activityBadgeText:
            count > ACTIVITY_BADGE_MAX
                ? intl.formatMessage(messages.sidebarActivityBadgeOverflow, { max: ACTIVITY_BADGE_MAX })
                : intl.formatNumber(count),
    };
}

type Props = {
    activityBadgeText?: string,
    isActive?: boolean,
};

function SidebarNavActivityBadge({ activityBadgeText, isActive }: Props) {
    const Icon = isActive ? CommentIconFilled : CommentIcon;
    const icon = <Icon color={isActive ? IconIconBlue : undefined} height={Size5} width={Size5} />;

    if (!activityBadgeText) {
        return icon;
    }

    return (
        <span className="bcs-SidebarNavActivityBadge" aria-hidden="true">
            {icon}
            <span className="bcs-SidebarNavActivityBadge-count">{activityBadgeText}</span>
        </span>
    );
}

export default SidebarNavActivityBadge;
