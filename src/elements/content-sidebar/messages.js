/**
 * @flow
 * @file i18n messages
 * @author Box
 */

import { defineMessages } from 'react-intl';

const messages = defineMessages({
    activitySidebarFilterOptionAllActivity: {
        id: 'be.activitySidebarFilter.status.allActivity',
        defaultMessage: 'All Activity',
        description: 'Dropdown option for filtering all activity from activity list',
    },
    activitySidebarFilterOptionAllComments: {
        id: 'be.activitySidebarFilter.status.allComments',
        defaultMessage: 'All Comments',
        description: 'Dropdown option for filtering all comments from comments list',
    },
    activitySidebarFilterOptionOpen: {
        id: 'be.activitySidebarFilter.status.open',
        defaultMessage: 'Unresolved Comments',
        description: 'Dropdown option for filtering unresolved comments from activity or comments list',
    },
    activitySidebarFilterOptionResolved: {
        id: 'be.activitySidebarFilter.status.resolved',
        defaultMessage: 'Resolved Comments',
        description: 'Dropdown option for filtering resolved comments from activity or comments list',
    },
    activitySidebarFilterOptionTasks: {
        id: 'be.activitySidebarFilter.status.tasks',
        defaultMessage: 'Tasks',
        description: 'Dropdown option for filtering tasks from activity list',
    },
    boxSignFtuxBody: {
        id: 'be.contentSidebar.boxSignFtuxBody',
        defaultMessage: 'Sign documents or send signature requests, right from where your content lives',
        description: 'body for first-time user experience tooltip shown to new users of Box Sign',
    },
    boxSignFtuxTitle: {
        id: 'be.contentSidebar.boxSignFtuxTitle',
        defaultMessage: 'Box Sign - Secure, seamless e-signatures in Box',
        description: 'title for first-time user experience tooltip shown to new users of Box Sign',
    },
    boxSignRequest: {
        id: 'be.contentSidebar.boxSignRequest',
        defaultMessage: 'Request Signature',
        description: 'label for button that opens a Box Sign signature request experience',
    },
    boxSignRequestSignature: {
        id: 'be.contentSidebar.boxSignRequestSignature',
        defaultMessage: 'Request Signature',
        description: 'One of the dropdown options that opens a Box Sign request signature experience',
    },
    boxSignSignMyself: {
        id: 'be.contentSidebar.boxSignSignMyself',
        defaultMessage: 'Sign Myself',
        description: 'One of the dropdown options that opens a Box Sign sign myself experience',
    },
    boxSignSecurityBlockedTooltip: {
        defaultMessage: 'This action is unavailable due to a security policy.',
        description: 'Tooltip text for when Box Sign is blocked due to a security policy',
        id: 'be.contentSidebar.boxSignSecurityBlockedTooltip',
    },
    boxSignWatermarkBlockedTooltip: {
        defaultMessage: 'This action is unavailable, because the file is watermarked.',
        description: 'Tooltip text for when Box Sign is blocked due to an item being watermarked',
        id: 'be.contentSidebar.boxSignWatermarkBlockedTooltip',
    },
    mentionUserSelectorLoading: {
        defaultMessage: 'Loading users',
        description: 'Accessibility label announced while the mention user selector is loading results',
        id: 'be.contentSidebar.mentionUserSelectorLoading',
    },
    mentionUserSelectorRoleDescription: {
        defaultMessage: 'Mention a user',
        description: 'Accessibility role description for the mention user selector input',
        id: 'be.contentSidebar.mentionUserSelectorRoleDescription',
    },
    noUsersFound: {
        defaultMessage: 'No users found',
        description: 'Message to display when a user tries to mention someone but there are no matches',
        id: 'be.contentSidebar.noUsersFound',
    },
    startMention: {
        defaultMessage: 'Mention someone to notify them',
        description: 'Message to display when a user triggers a mention',
        id: 'be.contentSidebar.startMention',
    },
});

export default messages;
