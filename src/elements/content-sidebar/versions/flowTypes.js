// @flow
import type { AdditionalVersionInfo } from '../../common/flowTypes';
import type { BoxItemVersion } from '../../../common/types/core';

export type VersionActionCallback = (versionId: string) => void;
export type VersionCompareCallback = (versionId: string, isCompared: boolean) => void;
export type VersionChangeCallback = (version: ?BoxItemVersion, additionalVersionInfo: ?AdditionalVersionInfo) => void;
export type SidebarLoadCallback = (data: Object) => void;
