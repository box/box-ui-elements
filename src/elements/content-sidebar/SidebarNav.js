/**
 * @flow
 * @file Preview sidebar nav component
 * @author Box
 */

import * as React from 'react';
import { injectIntl } from 'react-intl';
import type { IntlShape } from 'react-intl';
import classNames from 'classnames';
import noop from 'lodash/noop';
import { NumericBadge } from '@box/blueprint-web';
import { BoxAiLogo, BoxAiLogo24 } from '@box/blueprint-web-assets/icons/Logo';
import {
    Comment as CommentIcon,
    InformationCircle as InformationCircleIcon,
    Metadata as MetadataIcon,
    MagicWand as MagicWandIcon,
    DocGen as BPDocGenIcon,
} from '@box/blueprint-web-assets/icons/Medium';
import {
    Comment as CommentIconFilled,
    InformationCircle as InformationCircleIconFilled,
    Metadata as MetadataIconFilled,
    MagicWand as MagicWandIconFilled,
} from '@box/blueprint-web-assets/icons/MediumFilled';
import { Size6, Size5, IconIconBlue } from '@box/blueprint-web-assets/tokens/tokens';
import { useActivityEditorFocus } from '@box/activity-feed';
import { usePromptFocus } from '@box/box-ai-content-answers';
import AdditionalTabs from './additional-tabs';
import DocGenIcon from '../../icon/fill/DocGenIcon';
import IconChatRound from '../../icons/general/IconChatRound';
import IconDocInfo from '../../icons/general/IconDocInfo';
import IconMagicWand from '../../icons/general/IconMagicWand';
import IconMetadataThick from '../../icons/general/IconMetadataThick';
import SidebarNavButton from './SidebarNavButton';
import SidebarNavSign from './SidebarNavSign';
import SidebarNavTablist from './SidebarNavTablist';
import SidebarToggle from './SidebarToggle';
import messages from '../common/messages';
import { SIDEBAR_NAV_TARGETS } from '../common/interactionTargets';
import {
    SIDEBAR_VIEW_ACTIVITY,
    SIDEBAR_VIEW_BOXAI,
    SIDEBAR_VIEW_DETAILS,
    SIDEBAR_VIEW_DOCGEN,
    SIDEBAR_VIEW_METADATA,
    SIDEBAR_VIEW_SKILLS,
} from '../../constants';
import { useFeatureConfig } from '../common/feature-checking';
import type { NavigateOptions, AdditionalSidebarTab, CustomSidebarPanel } from './flowTypes';
import type { InternalSidebarNavigation, InternalSidebarNavigationHandler } from '../common/types/SidebarNavigation';
import './SidebarNav.scss';
import type { SignSidebarProps } from './SidebarNavSign';

const ACTIVITY_BADGE_MAX = 99;

const SIDEBAR_TAB_ICON_PROPS = {
    height: Size5,
    width: Size5,
};

type IconWrapperProps = {
    isActive?: boolean,
    isPreviewModernizationEnabled: boolean,
};

// Icon wrapper components that receive isActive prop from SidebarNavButton
const ActivityIconWrapper = ({
    badge,
    isActive,
    isPreviewModernizationEnabled,
}: IconWrapperProps & { badge?: string }) => {
    if (!isPreviewModernizationEnabled) {
        return <IconChatRound className="bcs-SidebarNav-icon" />;
    }
    if (badge) {
        const Icon = isActive ? CommentIconFilled : CommentIcon;
        return (
            <NumericBadge offset={{ top: 12, left: 12 }} value={badge}>
                <Icon
                    aria-hidden="true"
                    className="bcs-ActivityBadge-icon"
                    color={isActive ? IconIconBlue : undefined}
                    height={Size6}
                    width={Size6}
                />
            </NumericBadge>
        );
    }
    return isActive ? (
        <CommentIconFilled {...SIDEBAR_TAB_ICON_PROPS} color={IconIconBlue} />
    ) : (
        <CommentIcon {...SIDEBAR_TAB_ICON_PROPS} />
    );
};

const DetailsIconWrapper = ({ isActive, isPreviewModernizationEnabled }: IconWrapperProps) => {
    if (!isPreviewModernizationEnabled) {
        return <IconDocInfo className="bcs-SidebarNav-icon" />;
    }
    return isActive ? (
        <InformationCircleIconFilled {...SIDEBAR_TAB_ICON_PROPS} color={IconIconBlue} />
    ) : (
        <InformationCircleIcon {...SIDEBAR_TAB_ICON_PROPS} />
    );
};

const MetadataIconWrapper = ({ isActive, isPreviewModernizationEnabled }: IconWrapperProps) => {
    if (!isPreviewModernizationEnabled) {
        return <IconMetadataThick className="bcs-SidebarNav-icon" />;
    }
    return isActive ? (
        <MetadataIconFilled {...SIDEBAR_TAB_ICON_PROPS} color={IconIconBlue} />
    ) : (
        <MetadataIcon {...SIDEBAR_TAB_ICON_PROPS} />
    );
};

const SkillsIconWrapper = ({ isActive, isPreviewModernizationEnabled }: IconWrapperProps) => {
    if (!isPreviewModernizationEnabled) {
        return <IconMagicWand className="bcs-SidebarNav-icon" />;
    }
    return isActive ? (
        <MagicWandIconFilled {...SIDEBAR_TAB_ICON_PROPS} color={IconIconBlue} />
    ) : (
        <MagicWandIcon {...SIDEBAR_TAB_ICON_PROPS} />
    );
};

const DocGenIconWrapper = ({ isActive, isPreviewModernizationEnabled }: IconWrapperProps) => {
    if (!isPreviewModernizationEnabled) {
        return <DocGenIcon className="bcs-SidebarNav-icon" />;
    }
    return isActive ? (
        <BPDocGenIcon {...SIDEBAR_TAB_ICON_PROPS} color={IconIconBlue} />
    ) : (
        <BPDocGenIcon {...SIDEBAR_TAB_ICON_PROPS} />
    );
};

/**
 * Renders a custom panel icon.
 * Handles both React elements and component types.
 */
const renderCustomPanelIcon = (icon: React.ComponentType<any> | React.Element<any>): React.Element<any> => {
    if (React.isValidElement(icon)) {
        return (icon: any);
    }

    const IconComponent: React.ComponentType<any> = (icon: any);
    return <IconComponent className="bcs-SidebarNav-icon" />;
};

type Props = {
    additionalTabs?: Array<AdditionalSidebarTab>,
    customSidebarPanels: Array<CustomSidebarPanel>,
    elementId: string,
    fileId: string,
    hasActivity: boolean,
    hasAdditionalTabs: boolean,
    hasNativeBoxAISidebar: boolean,
    hasDetails: boolean,
    hasDocGen?: boolean,
    hasMetadata: boolean,
    hasSkills: boolean,
    internalSidebarNavigation?: InternalSidebarNavigation,
    internalSidebarNavigationHandler?: InternalSidebarNavigationHandler,
    intl: IntlShape,
    isOpen?: boolean,
    onNavigate?: (SyntheticEvent<>, NavigateOptions) => void,
    onPanelChange?: (name: string, isInitialState: boolean) => void,
    routerDisabled?: boolean,
    signSidebarProps: SignSidebarProps,
};

const SidebarNav = ({
    additionalTabs,
    customSidebarPanels,
    elementId,
    fileId,
    hasActivity,
    hasAdditionalTabs,
    hasNativeBoxAISidebar,
    hasDetails,
    hasMetadata,
    hasSkills,
    hasDocGen = false,
    internalSidebarNavigation,
    internalSidebarNavigationHandler,
    intl,
    isOpen,
    onNavigate,
    onPanelChange = noop,
    routerDisabled,
    signSidebarProps,
}: Props) => {
    const { enabled: hasBoxSign, isForcedToUseTemplates } = signSidebarProps || {};
    const { disabledTooltip: boxAIDisabledTooltip, showOnlyNavButton: showOnlyBoxAINavButton } =
        useFeatureConfig('boxai.sidebar');
    const { enabled: isPreviewModernizationEnabled } = useFeatureConfig('previewModernization');
    const { count } = useFeatureConfig('activityFeed.badge');
    const hasActivityBadge = isPreviewModernizationEnabled && Number.isSafeInteger(count) && count > 0;
    const activityTitle = hasActivityBadge
        ? intl.formatMessage(messages.sidebarActivityTitleWithCount, { count })
        : intl.formatMessage(messages.sidebarActivityTitle);
    let activityBadge;
    if (hasActivityBadge) {
        activityBadge =
            count > ACTIVITY_BADGE_MAX
                ? intl.formatMessage(messages.sidebarActivityBadgeOverflow, { max: ACTIVITY_BADGE_MAX })
                : intl.formatNumber(count);
    }

    const { focusPrompt } = usePromptFocus('.be.bcs');
    const { cancelActivityEditorFocus, focusActivityEditor } = useActivityEditorFocus(`#${elementId}`);

    const handleSidebarNavButtonClick = (sidebarview: string) => {
        onPanelChange(sidebarview, false);

        // If the Box AI sidebar is enabled, focus the Box AI sidebar prompt
        if (sidebarview === SIDEBAR_VIEW_BOXAI) {
            focusPrompt();
        }

        if (sidebarview === SIDEBAR_VIEW_ACTIVITY) {
            focusActivityEditor();
        } else {
            cancelActivityEditorFocus();
        }
    };
    const boxAiPanel = customSidebarPanels.find(panel => panel.id === SIDEBAR_VIEW_BOXAI);
    const otherCustomPanels = customSidebarPanels.filter(panel => panel.id !== SIDEBAR_VIEW_BOXAI);
    const hasOtherCustomPanels = otherCustomPanels.length > 0;

    const boxAiNavButtonProps = {
        key: SIDEBAR_VIEW_BOXAI,
        isPreviewModernizationEnabled,
        'data-resin-target': SIDEBAR_NAV_TARGETS.BOXAI,
        'data-target-id': 'SidebarNavButton-boxAI',
        'data-testid': 'sidebarboxai',
        sidebarView: SIDEBAR_VIEW_BOXAI,
    };

    const sidebarTabs = [
        hasNativeBoxAISidebar && (
            <SidebarNavButton
                {...boxAiNavButtonProps}
                onClick={handleSidebarNavButtonClick}
                isDisabled={showOnlyBoxAINavButton}
                tooltip={showOnlyBoxAINavButton ? boxAIDisabledTooltip : intl.formatMessage(messages.sidebarBoxAITitle)}
            >
                {isPreviewModernizationEnabled ? (
                    <BoxAiLogo24 {...SIDEBAR_TAB_ICON_PROPS} />
                ) : (
                    <BoxAiLogo height={Size6} width={Size6} />
                )}
            </SidebarNavButton>
        ),
        !hasNativeBoxAISidebar && boxAiPanel && (
            <SidebarNavButton
                {...boxAiNavButtonProps}
                {...boxAiPanel.navButtonProps}
                onClick={handleSidebarNavButtonClick}
                isDisabled={boxAiPanel.isDisabled}
                tooltip={boxAiPanel.title}
            >
                {renderCustomPanelIcon(boxAiPanel.icon)}
            </SidebarNavButton>
        ),
        hasActivity && (
            <SidebarNavButton
                key={SIDEBAR_VIEW_ACTIVITY}
                isPreviewModernizationEnabled={isPreviewModernizationEnabled}
                data-resin-target={SIDEBAR_NAV_TARGETS.ACTIVITY}
                data-target-id="SidebarNavButton-activity"
                data-testid="sidebaractivity"
                onClick={handleSidebarNavButtonClick}
                sidebarView={SIDEBAR_VIEW_ACTIVITY}
                tooltip={activityTitle}
            >
                <ActivityIconWrapper
                    badge={activityBadge}
                    isPreviewModernizationEnabled={isPreviewModernizationEnabled}
                />
            </SidebarNavButton>
        ),
        hasDetails && (
            <SidebarNavButton
                key={SIDEBAR_VIEW_DETAILS}
                isPreviewModernizationEnabled={isPreviewModernizationEnabled}
                data-resin-target={SIDEBAR_NAV_TARGETS.DETAILS}
                data-target-id="SidebarNavButton-details"
                data-testid="sidebardetails"
                onClick={handleSidebarNavButtonClick}
                sidebarView={SIDEBAR_VIEW_DETAILS}
                tooltip={intl.formatMessage(messages.sidebarDetailsTitle)}
            >
                <DetailsIconWrapper isPreviewModernizationEnabled={isPreviewModernizationEnabled} />
            </SidebarNavButton>
        ),
        hasSkills && (
            <SidebarNavButton
                key={SIDEBAR_VIEW_SKILLS}
                isPreviewModernizationEnabled={isPreviewModernizationEnabled}
                data-resin-target={SIDEBAR_NAV_TARGETS.SKILLS}
                data-target-id="SidebarNavButton-skills"
                data-testid="sidebarskills"
                onClick={handleSidebarNavButtonClick}
                sidebarView={SIDEBAR_VIEW_SKILLS}
                tooltip={intl.formatMessage(messages.sidebarSkillsTitle)}
            >
                <SkillsIconWrapper isPreviewModernizationEnabled={isPreviewModernizationEnabled} />
            </SidebarNavButton>
        ),
        hasMetadata && (
            <SidebarNavButton
                key={SIDEBAR_VIEW_METADATA}
                isPreviewModernizationEnabled={isPreviewModernizationEnabled}
                data-resin-target={SIDEBAR_NAV_TARGETS.METADATA}
                data-target-id="SidebarNavButton-metadata"
                data-testid="sidebarmetadata"
                onClick={handleSidebarNavButtonClick}
                sidebarView={SIDEBAR_VIEW_METADATA}
                tooltip={intl.formatMessage(messages.sidebarMetadataTitle)}
            >
                <MetadataIconWrapper isPreviewModernizationEnabled={isPreviewModernizationEnabled} />
            </SidebarNavButton>
        ),
        hasDocGen && (
            <SidebarNavButton
                key={SIDEBAR_VIEW_DOCGEN}
                isPreviewModernizationEnabled={isPreviewModernizationEnabled}
                data-resin-target={SIDEBAR_NAV_TARGETS.DOCGEN}
                data-target-id="SidebarNavButton-docgen"
                data-testid="sidebardocgen"
                onClick={handleSidebarNavButtonClick}
                sidebarView={SIDEBAR_VIEW_DOCGEN}
                tooltip={intl.formatMessage(messages.sidebarDocGenTooltip)}
            >
                <DocGenIconWrapper isPreviewModernizationEnabled={isPreviewModernizationEnabled} />
            </SidebarNavButton>
        ),
    ];

    const visibleTabs = sidebarTabs.filter(Boolean);

    const customPanelButtons = hasOtherCustomPanels
        ? otherCustomPanels.map(customPanel => {
              const {
                  id: customPanelId,
                  path: customPanelPath,
                  icon: customPanelIcon,
                  title: customPanelTitle,
                  navButtonProps,
              } = customPanel;

              return (
                  <SidebarNavButton
                      key={customPanelId}
                      isPreviewModernizationEnabled={isPreviewModernizationEnabled}
                      data-resin-target={`sidebar${customPanelId}`}
                      data-target-id={`SidebarNavButton-${customPanelId}`}
                      data-testid={`sidebar${customPanelId}`}
                      {...navButtonProps}
                      isDisabled={customPanel.isDisabled}
                      onClick={handleSidebarNavButtonClick}
                      sidebarView={customPanelPath}
                      tooltip={customPanelTitle}
                  >
                      {renderCustomPanelIcon(customPanelIcon)}
                  </SidebarNavButton>
              );
          })
        : [];

    const allVisibleTabs = [...visibleTabs, ...customPanelButtons];

    return (
        <div
            className={classNames('bcs-SidebarNav', {
                'bcs-SidebarNav--modernized': isPreviewModernizationEnabled,
            })}
            aria-label={intl.formatMessage(messages.sidebarNavLabel)}
        >
            <div className="bcs-SidebarNav-tabs">
                <SidebarNavTablist
                    elementId={elementId}
                    internalSidebarNavigation={internalSidebarNavigation}
                    internalSidebarNavigationHandler={internalSidebarNavigationHandler}
                    isOpen={isOpen}
                    onNavigate={onNavigate}
                    routerDisabled={routerDisabled}
                >
                    {allVisibleTabs}
                </SidebarNavTablist>

                {hasBoxSign && !isForcedToUseTemplates && (
                    <div className="bcs-SidebarNav-secondary">
                        <SidebarNavSign {...signSidebarProps} />
                    </div>
                )}

                {hasAdditionalTabs && (
                    <div
                        className={classNames('bcs-SidebarNav-overflow', {
                            'bcs-SidebarNav-overflow--modernized': isPreviewModernizationEnabled,
                        })}
                        data-testid="additional-tabs-overflow"
                    >
                        <AdditionalTabs
                            isPreviewModernizationEnabled={isPreviewModernizationEnabled}
                            key={fileId}
                            tabs={additionalTabs}
                        />
                    </div>
                )}
            </div>
            <div className="bcs-SidebarNav-footer">
                <SidebarToggle
                    internalSidebarNavigation={internalSidebarNavigation}
                    internalSidebarNavigationHandler={internalSidebarNavigationHandler}
                    isOpen={isOpen}
                    routerDisabled={routerDisabled}
                />
            </div>
        </div>
    );
};
export default injectIntl(SidebarNav);
