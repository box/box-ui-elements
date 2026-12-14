import Browser from './BrowserUtils';
import ComServerClient from './ComServerClient';
import CONSTANTS from './constants';

type StringTuple = [string, string];

interface ExtensionRequestQueueItem {
    promise: Promise<string>;
    reject: (reason?: unknown) => void;
    resolve: (value: string) => void;
}

interface OpenFileToken {
    data: {
        auth_code?: unknown;
        token?: unknown;
        token_scope?: unknown;
    };
}

const TIMEOUT_MS = 5000;
const EXTENSION_CHECK_DEBOUNCE_TIME = 100;

let extensionRequestTimeout: ReturnType<typeof setTimeout> | null | undefined;

const createRequestData = (extensions: Array<string>): string => {
    return JSON.stringify({
        request_type: 'get_default_application',
        extension: extensions,
    });
};

const createExecuteData = (fileId: string, token: unknown, authCode: unknown, tokenScope: unknown): string => {
    const execData = JSON.stringify({
        auth_code: authCode,
        auth_token: token,
        browser_type: Browser.getName(),
        command_type: 'launch_application',
        file_id: fileId.toString(),
        token_scope: tokenScope,
    });
    return execData;
};

const isBlacklistedExtension = (extension: string): boolean => {
    const { EXTENSION_BLACKLIST } = CONSTANTS;
    let uppercaseExt = extension.toUpperCase();

    // if ext has a leading ., strip it
    if (uppercaseExt.charAt(0) === '.') {
        uppercaseExt = uppercaseExt.substr(1);
    }

    return uppercaseExt in EXTENSION_BLACKLIST;
};

let BoxEditInstance: BoxEdit | null = null;

class BoxEdit {
    client: ComServerClient;

    extensionRequestQueue: Map<string, ExtensionRequestQueueItem>;

    constructor() {
        if (!(BoxEditInstance instanceof BoxEdit)) {
            // eslint-disable-next-line @typescript-eslint/no-this-alias -- Singleton: later constructor calls return this first instance.
            BoxEditInstance = this;
        }
        this.extensionRequestQueue = new Map();
        // eslint-disable-next-line no-constructor-return
        return BoxEditInstance;
    }

    queueGetNativeAppNameFromLocal(extension: string): Promise<string> {
        // There's already a pending or fulfilled request for the appname
        if (this.extensionRequestQueue.has(extension)) {
            const queueItem = this.extensionRequestQueue.get(extension);
            if (!queueItem) {
                throw new Error('Race condition re: queueGetNativeAppNameFromLocal');
            }
            return queueItem.promise;
        }

        const extensionRequest = {} as ExtensionRequestQueueItem;
        const appNameRequestPromise = new Promise<string>((resolve, reject) => {
            extensionRequest.resolve = resolve;
            extensionRequest.reject = reject;
        });
        extensionRequest.promise = appNameRequestPromise;
        this.extensionRequestQueue.set(extension, extensionRequest);

        return appNameRequestPromise;
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Resolves with the untyped com server status response.
    checkBoxEditAvailability(): Promise<any> {
        return this.getBoxEditAvailability();
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Resolves with the untyped com server status response.
    getBoxEditAvailability(): Promise<any> {
        this.client = new ComServerClient(CONSTANTS.BOX_EDIT_APP_NAME);

        return this.client.getComServerStatus();
    }

    async canOpenWithBoxEdit(extensions: string[]): Promise<Map<string, string>> {
        const extensionToAppTuples: Array<StringTuple> = await Promise.all(
            extensions.map(async ext => {
                try {
                    const appName = await this.getAppForExtension(ext);
                    const result: StringTuple = [ext, appName];
                    return result;
                } catch (err) {
                    const result: StringTuple = [ext, ''];
                    return result;
                }
            }),
        );

        const resultMap: Map<string, string> = new Map();
        extensionToAppTuples.forEach(tuple => resultMap.set(...tuple));

        return Promise.resolve(resultMap);
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Resolves with the untyped channel response.
    openFile(fileID: string, token: OpenFileToken): Promise<any> {
        // @NOTE. canOpenWithBoxEdit, create token taken care of higher levels
        // therefore not ported into React library

        // TODO is token the right name?
        const executeDataAsString = createExecuteData(
            fileID,
            token.data.token,
            token.data.auth_code,
            token.data.token_scope,
        );

        return this.client.sendCommand(executeDataAsString, TIMEOUT_MS);
    }

    getAppForExtension(extension: string): Promise<string> {
        try {
            if (isBlacklistedExtension(extension)) {
                throw new Error('blacklisted');
            }

            const applicationSupportRequest = this.queueGetNativeAppNameFromLocal(extension);

            if (!extensionRequestTimeout) {
                extensionRequestTimeout = setTimeout(() => {
                    this.processExtensionRequestQueue();
                }, EXTENSION_CHECK_DEBOUNCE_TIME);
            }

            return applicationSupportRequest;
        } catch (err) {
            return Promise.reject();
        }
    }

    processExtensionRequestQueue(): Promise<void> {
        const copyQueue: Map<string, ExtensionRequestQueueItem> = new Map();

        const extensions: string[] = [];
        this.extensionRequestQueue.forEach((value, key) => {
            copyQueue.set(key, value);
            extensions.push(key);
        });

        this.extensionRequestQueue.clear();

        extensionRequestTimeout = null;

        const requestData = createRequestData(extensions);

        return this.client.sendRequest(requestData).then(data => {
            if (data && data.default_application_name) {
                let defaultApplicationName = data.default_application_name;

                // @TODO. Reassess.
                // This is an odd construction that may not be necessary.
                if (Object.prototype.toString.call(defaultApplicationName) === '[object Object]') {
                    defaultApplicationName = [defaultApplicationName];
                }

                defaultApplicationName.forEach((extensionAppObj: Record<string, string>) => {
                    const extension = Object.keys(extensionAppObj)[0];
                    const appName = decodeURIComponent(extensionAppObj[extension]);
                    if (appName) {
                        const queueItem = copyQueue.get(extension);
                        if (queueItem) {
                            queueItem.resolve(appName);
                            copyQueue.delete(extension);
                        }
                    }
                });
            }

            // Reject all remaining items in the queue
            extensions.forEach(extension => {
                const queueItem = copyQueue.get(extension);
                if (queueItem) {
                    queueItem.reject();
                }
            });
        });
    }
}

export default BoxEdit;
