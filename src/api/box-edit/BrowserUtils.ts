interface BrowserDataEntry {
    /** Browser property that reveals this browser or OS */
    key: 'platform' | 'userAgent' | 'vendor';
    /** Text in that property that identifies this browser or OS */
    subString: string;
    /** Browser or OS name to report when detected */
    identity: string;
    /** Label that precedes the version number in the user agent; defaults to `identity` */
    versionSearch?: string;
    /** iOS device name to report when detected */
    device?: string;
}

interface BrowserDataResult {
    /** Detected browser or OS name, or null if unrecognized */
    identity: string | null;
    /** Detected iOS device, if any */
    device: string | null | undefined;
    /** Label used to find the browser version in the user agent */
    versionSearchString: string;
}

const BROWSER_CONSTANTS = {
    CHROME: 'Chrome',
    EDGE: 'Edge',
    FIREFOX: 'Firefox',
    MAC: 'Mac',
    SAFARI: 'Safari',
    IE: 'Explorer',
};
const MIN_FOLDER_UPLOAD_CHROME = '21';
const MIN_FOLDER_UPLOAD_EDGE = '14';
const MIN_FOLDER_UPLOAD_FIREFOX = '50';
const MIN_FOLDER_UPLOAD_SAFARI = '11.1';

const BROWSER_DATA: Array<BrowserDataEntry> = [
    {
        key: 'userAgent',
        subString: BROWSER_CONSTANTS.EDGE,
        identity: BROWSER_CONSTANTS.EDGE,
    },
    {
        key: 'userAgent',
        subString: BROWSER_CONSTANTS.CHROME,
        identity: BROWSER_CONSTANTS.CHROME,
    },
    {
        // Chrome on iOS uses criOS to indicate that it is a chrome browser
        // https://developer.chrome.com/multidevice/user-agent
        key: 'userAgent',
        subString: 'criOS',
        identity: BROWSER_CONSTANTS.CHROME,
        versionSearch: 'criOS',
    },
    {
        key: 'vendor',
        subString: 'Apple',
        identity: BROWSER_CONSTANTS.SAFARI,
        versionSearch: 'Version',
    },
    {
        key: 'userAgent',
        subString: BROWSER_CONSTANTS.FIREFOX,
        identity: BROWSER_CONSTANTS.FIREFOX,
    },
    {
        key: 'userAgent',
        subString: 'MSIE',
        identity: 'Explorer',
        versionSearch: 'MSIE',
    },
    {
        key: 'userAgent',
        subString: 'Trident',
        identity: 'Explorer',
        versionSearch: 'rv',
    },
    {
        key: 'userAgent',
        subString: 'Gecko',
        identity: 'Mozilla',
        versionSearch: 'rv',
    },
];

const OS_DATA: Array<BrowserDataEntry> = [
    {
        key: 'platform',
        subString: 'Win',
        identity: 'Windows',
    },
    {
        key: 'userAgent',
        subString: 'iPod',
        identity: 'iOS',
        device: 'iPod',
    },
    {
        key: 'userAgent',
        subString: 'iPhone',
        identity: 'iOS',
        device: 'iPhone',
    },
    {
        key: 'userAgent',
        subString: 'iPad',
        identity: 'iOS',
        device: 'iPad',
    },
    {
        // Make sure Mac is lower than iPhone/iPad/iPod in the array order as iOS user agent also includes 'Mac'
        key: 'platform',
        subString: BROWSER_CONSTANTS.MAC,
        identity: BROWSER_CONSTANTS.MAC,
    },
    {
        // Make sure Android is above Linux, as Android user agent also includes 'Linux'
        key: 'userAgent',
        subString: 'Android',
        identity: 'Android',
    },
    {
        key: 'platform',
        subString: 'Linux',
        identity: 'Linux',
    },
];

/**
 * Detects the user's browser or OS.
 * @param data - known browsers or operating systems, in priority order
 */
const getBrowserData = (navigator: Navigator, data: Array<BrowserDataEntry>): BrowserDataResult => {
    let dataString: string;
    let identity = null;
    let device = null;
    let versionSearchString = '';

    for (let i = 0, len = data.length; i < len; i += 1) {
        dataString = navigator[data[i].key];
        versionSearchString = data[i].versionSearch || data[i].identity;

        if (dataString && dataString.indexOf(data[i].subString) !== -1) {
            identity = data[i].identity;
            device = data[i].device;
            break;
        }
    }

    return {
        identity,
        device,
        versionSearchString,
    };
};

/**
 * Reads the browser version from a user agent string, such as "17.1" from "Version/17.1".
 * @returns the version, or an empty string if it can't be found
 */
const getBrowserVersion = (dataString: string, versionSearchString: string): string => {
    const index = dataString.indexOf(versionSearchString);
    if (index === -1) {
        return '';
    }

    // This regex grabs the decimal value of the version
    const versionArr = dataString.substring(index + versionSearchString.length + 1).match(/\d+(?:\.\d*)?/);
    if (versionArr?.length) {
        return versionArr[0];
    }

    return '';
};

/**
 * Returns true if IE allows the given ActiveX control to load.
 * @param objectID - ActiveX control to check; when omitted, checks whether ActiveX is enabled at all
 */
const isActiveXObjectEnabledForIE = (objectID: string): boolean => {
    const objectIdentifier = objectID || 'htmlfile';
    let enabled = false;

    try {
        if ('ActiveXObject' in window) {
            const { ActiveXObject } = window as Window & { ActiveXObject: new (progID: string) => unknown };
            enabled = !!new ActiveXObject(objectIdentifier);
        }
    } catch {
        enabled = false;
    }

    return enabled;
};

class BrowserUtils {
    browser: string;

    version: string;

    OS: string;

    device: string;

    constructor() {
        const { navigator } = window;
        const browserData = getBrowserData(navigator, BROWSER_DATA);
        const osInfo = getBrowserData(navigator, OS_DATA);

        this.browser = browserData.identity || 'unknown';
        this.version =
            getBrowserVersion(navigator.userAgent, browserData.versionSearchString) ||
            getBrowserVersion(navigator.appVersion, browserData.versionSearchString) ||
            'unknown';
        this.OS = osInfo.identity || 'unknown';
        this.device = osInfo.device || 'unknown';
    }

    /** Returns the user's browser name, or 'unknown' if not recognized */
    getName(): string {
        return this.browser;
    }

    /** Returns the user's browser version, or 'unknown' if not detected */
    getVersion(): string {
        return this.version;
    }

    /** Returns true if the user is on browser `name` (any letter case) at version `minVersion` or later */
    isMinBrowser(name: string, minVersion: string | number): boolean {
        return (
            this.browser.toLowerCase() === name.toLowerCase() &&
            parseFloat(this.version) >= parseFloat(String(minVersion))
        );
    }

    /** Returns true if the current browser is Safari */
    isSafari(): boolean {
        return this.browser === BROWSER_CONSTANTS.SAFARI;
    }

    /** Returns true if the current browser is Firefox */
    isFirefox(): boolean {
        return this.browser === BROWSER_CONSTANTS.FIREFOX;
    }

    /** Returns true if the current browser is Chrome */
    isChrome(): boolean {
        return this.browser === BROWSER_CONSTANTS.CHROME;
    }

    /** Returns true if the current browser is Internet Explorer */
    isIE(): boolean {
        return this.browser === BROWSER_CONSTANTS.IE;
    }

    /** Returns true if the current browser is Microsoft Edge */
    isEdge(): boolean {
        return this.browser === BROWSER_CONSTANTS.EDGE;
    }

    /**
     * Returns true if the user is on IE and the given plugin, such as Box Tools, can run.
     * @param pluginID - ActiveX ID of the plugin to check
     */
    isIEAndSpecificBrowserPluginSupported(pluginID: string): boolean {
        return this.isIE() && isActiveXObjectEnabledForIE(pluginID);
    }
}

const BrowserInstance = new BrowserUtils();

// for testing only
export {
    BrowserUtils,
    BROWSER_CONSTANTS,
    MIN_FOLDER_UPLOAD_CHROME,
    MIN_FOLDER_UPLOAD_EDGE,
    MIN_FOLDER_UPLOAD_FIREFOX,
    MIN_FOLDER_UPLOAD_SAFARI,
};
// export as a singleton
export default BrowserInstance;
