// @flow
import * as React from 'react';
import type { IntlShape } from 'react-intl';
import { Text } from '@box/blueprint-web';
import { Comment as CommentIcon } from '@box/blueprint-web-assets/icons/Medium';
import { Comment as CommentIconFilled } from '@box/blueprint-web-assets/icons/MediumFilled';
import { IconIconBlue } from '@box/blueprint-web-assets/tokens/tokens';
import messages from '../common/messages';
import './SidebarNavActivityIcon.scss';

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
    height: number | string,
    isActive?: boolean,
    width: number | string,
};

function SidebarNavActivityIcon({ activityBadgeText, height, isActive, width }: Props) {
    const Icon = isActive ? CommentIconFilled : CommentIcon;
    const icon = <Icon color={isActive ? IconIconBlue : undefined} height={height} width={width} />;

    if (!activityBadgeText) {
        return icon;
    }

    return (
        <span className="bcs-SidebarNavActivityIcon" aria-hidden="true">
            {icon}
            <Text
                as="span"
                className="bcs-SidebarNavActivityIcon-badge"
                color="textOnDarkDefault"
                variant="notificationDefault"
            >
                {activityBadgeText}
            </Text>
        </span>
    );
}

export default SidebarNavActivityIcon;
