interface BrowserDataEntry {
    /** Navigator property to search */
    key: 'platform' | 'userAgent' | 'vendor';
    /** Substring in that property that identifies a match */
    subString: string;
    /** Browser or OS name reported on a match */
    identity: string;
    /** Token preceding the version number; defaults to `identity` */
    versionSearch?: string;
    /** Device name reported on a match */
    device?: string;
}

interface BrowserDataResult {
    /** Matched browser or OS name, or null when nothing matched */
    identity: string | null;
    /** Matched device name; null when nothing matched, undefined when the match has no device */
    device: string | null | undefined;
    /** Version token of the matched entry, or of the last entry checked when nothing matched */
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
 * Searches for the identity of the browser in the provided array or known browsers.
 * @param data - list of supported browsers, filled with browser information
 * to determine the current browser identity
 * @returns the identity of the browser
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
 * searches for the version of the browser in the provided array
 *
 * @param dataString - a string that contains the version information,
 *        either navigator.userAgent or navigator.appVersion
 * @returns empty if versionString does not exist in dataString, else the version as a string.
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
 * @param objectID - defaults to a random string, just to validate the ability of creating the ActiveXObject on the browser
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

    /** Returns the browser name as a string if recognized, else 'an unknown browser' */
    getName(): string {
        return this.browser;
    }

    /** Returns the browser version as a string */
    getVersion(): string {
        return this.version;
    }

    /**
     * Returns true if the browser is of type 'type' and the version of browser >= 'min' parameter.
     *
     * @param name - The name of the browser
     * @param minVersion - The version number to be equal to or greater than.
     * @returns True if current browser name is same as passed in and browser version greater or equal to minVersion
     */
    isMinBrowser(name: string, minVersion: string | number): boolean {
        return (
            this.browser.toLowerCase() === name.toLowerCase() &&
            Number.parseFloat(this.version) >= Number.parseFloat(String(minVersion))
        );
    }

    /** Returns true if the current browser is Safari */
    isSafari(): boolean {
        return this.browser === BROWSER_CONSTANTS.SAFARI;
    }

    /** Returns true if the current browser is firefox */
    isFirefox(): boolean {
        return this.browser === BROWSER_CONSTANTS.FIREFOX;
    }

    /** Returns true if the current browser is chrome */
    isChrome(): boolean {
        return this.browser === BROWSER_CONSTANTS.CHROME;
    }

    /** Returns true if the current browser is internet explorer (ie) */
    isIE(): boolean {
        return this.browser === BROWSER_CONSTANTS.IE;
    }

    /** Returns true if the current browser is microsoft edge */
    isEdge(): boolean {
        return this.browser === BROWSER_CONSTANTS.EDGE;
    }

    /**
     * Checks if a specific plugin is supported and does not rely on plugins generally being supported.
     * @param pluginID - The specific plugin which should be checked for support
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
