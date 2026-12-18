type MediaSourceConstructor = {
    isTypeSupported?: (type: string) => boolean;
};

type GlobalWithMediaSource = typeof globalThis & {
    ManagedMediaSource?: MediaSourceConstructor;
    MediaSource?: MediaSourceConstructor;
};

// Checks ManagedMediaSource first to match box-content-preview and Shaka.
// iPhone Safari exposes only ManagedMediaSource.
const getMediaSource = (): MediaSourceConstructor | undefined => {
    const globalObj = globalThis as GlobalWithMediaSource;
    return globalObj.ManagedMediaSource || globalObj.MediaSource;
};

let isDashSupported: boolean | undefined;

class Browser {
    /**
     * Returns the user agent.
     * Helps in mocking out.
     */
    static getUserAgent(): string {
        return globalThis.navigator.userAgent;
    }

    /**
     * Returns whether browser is mobile, including tablets.
     *
     * We rely on user agent (UA) to avoid matching desktops with touchscreens.
     * @see https://developer.mozilla.org/en-US/docs/Web/HTTP/Browser_detection_using_the_user_agent#mobile_tablet_or_desktop
     */
    static isMobile(): boolean {
        const userAgent = Browser.getUserAgent();
        return (
            /iphone|ipad|ipod|android|blackberry|bb10|mini|windows\sce|palm/i.test(userAgent) || /Mobi/i.test(userAgent)
        );
    }

    /** Returns whether browser is IE. */
    static isIE(): boolean {
        return /Trident/i.test(Browser.getUserAgent());
    }

    /** Returns whether browser is Firefox. */
    static isFirefox(): boolean {
        const userAgent = Browser.getUserAgent();
        return /Firefox/i.test(userAgent) && !/Seamonkey\//i.test(userAgent);
    }

    /** Returns whether browser is Safari. */
    static isSafari(): boolean {
        const userAgent = Browser.getUserAgent();
        return /AppleWebKit/i.test(userAgent) && !/Chrome\//i.test(userAgent);
    }

    /**
     * Returns whether browser is Mobile Safari.
     *
     * @see https://developer.chrome.com/docs/multidevice/user-agent/
     */
    static isMobileSafari(): boolean {
        return Browser.isMobile() && Browser.isSafari() && !Browser.isMobileChromeOniOS();
    }

    /**
     * Returns whether browser is Mobile Chrome on iOS.
     *
     * @see https://developer.chrome.com/docs/multidevice/user-agent/
     */
    static isMobileChromeOniOS(): boolean {
        const userAgent = Browser.getUserAgent();
        return Browser.isMobile() && /AppleWebKit/i.test(userAgent) && /CriOS\//i.test(userAgent);
    }

    /**
     * Returns whether browser can download via HTML5.
     *
     * @see https://github.com/Modernizr/Modernizr/blob/master/feature-detects/a/download.js
     */
    static canDownload(): boolean {
        return (
            !Browser.isMobile() ||
            (!(window as Window & { externalHost?: unknown }).externalHost && 'download' in document.createElement('a'))
        );
    }

    /**
     * Checks the browser for Dash support using H264 high.
     * Dash requires MediaSource extensions to exist and be applicable
     * to the H264 container (since we use H264 and not webm)
     */
    static canPlayDash(recheck: boolean = false): boolean {
        if (typeof isDashSupported === 'undefined' || recheck) {
            const mse = getMediaSource();
            isDashSupported =
                !!mse &&
                typeof mse.isTypeSupported === 'function' &&
                mse.isTypeSupported('video/mp4; codecs="avc1.64001E"');
        }

        return !!isDashSupported;
    }

    /**
     * Checks whether the browser has support for the Clipboard API. This new API supercedes
     * the `execCommand`-based API and uses Promises for detecting whether it works or not.
     *
     * This check determines if the browser can support writing to the clipboard.
     * @see https://www.w3.org/TR/clipboard-apis/#async-clipboard-api
     * @see https://developer.mozilla.org/en-US/docs/Web/API/Clipboard
     */
    static canWriteToClipboard(): boolean {
        return !!globalThis.navigator.clipboard?.writeText;
    }

    /**
     * Checks whether the browser has support for the Clipboard API. This new API supercedes
     * the `execCommand`-based API and uses Promises for detecting whether it works or not.
     *
     * This check determines if the browser can support reading from the clipboard.
     * @see https://www.w3.org/TR/clipboard-apis/#async-clipboard-api
     * @see https://developer.mozilla.org/en-US/docs/Web/API/Clipboard
     */
    static canReadFromClipboard(): boolean {
        return !!globalThis.navigator.clipboard?.readText;
    }
}

export default Browser;
