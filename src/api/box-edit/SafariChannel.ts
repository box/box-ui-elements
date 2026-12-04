import Channel from './Channel';
import CONSTANTS from './constants';

const INPUT_EVENT = 'box_extension_input';
const OUTPUT_EVENT = 'box_extension_output';

interface PendingRequest {
    /** Resolves the pending operation's promise with the response data */
    resolve: (value: unknown) => void;
    /** Timer that rejects the operation if no response arrives in time */
    rejectTimeout: ReturnType<typeof setTimeout>;
}

interface SafariExtensionResponse {
    /** ID that matches the response to its pending request */
    req_id: string;
    /** Response forwarded from the COM server */
    com_server_response: {
        /** Response payload, either an object or a JSON string */
        data: unknown;
    };
}

class SafariChannel extends Channel {
    isAppExtensionListenerAttached: boolean;

    reqIdToPromiseMap: Map<string, PendingRequest>;

    window: typeof window;

    document: Document;

    constructor(appName: string) {
        super(appName);
        this.reqIdToPromiseMap = new Map();
        this.channelName = CONSTANTS.SAFARI_CHANNEL_NAME;
        this.window = window;
        this.document = document;
        this.setupSafariExtensionCommunication();
    }

    executeOperation = (
        operationType: string = '',
        data: object | null = {},
        browserToComServerTimeoutMS: number = 0,
        comServerToApplicationTimeoutSec: number = 0,
    ): Promise<unknown> => {
        return new Promise((resolve, reject) => {
            const details = this.buildDetailsObj(operationType, data, comServerToApplicationTimeoutSec);

            const timeoutId = setTimeout(() => {
                reject(
                    new Error(
                        // @ts-expect-error -- Error receives an object, so its message is "[object Object]".
                        {
                            status_code: CONSTANTS.REQUEST_TIMEOUT_RESPONSE_CODE,
                        },
                    ),
                );
            }, browserToComServerTimeoutMS);

            this.reqIdToPromiseMap.set(details.req_id, {
                resolve,
                rejectTimeout: timeoutId,
            });
            this.createAndDispatchAppExtensionEvent({ detail: details });
        });
    };

    setupSafariExtensionCommunication = (): void => {
        if (!this.isAppExtensionListenerAttached) {
            this.isAppExtensionListenerAttached = true;
            this.document.addEventListener(OUTPUT_EVENT, this.appExtensionEventResponseHandler);
        }
    };

    tearDownSafariExtensionCommunication = (): void => {
        if (this.isAppExtensionListenerAttached) {
            this.isAppExtensionListenerAttached = false;
            this.document.removeEventListener(OUTPUT_EVENT, this.appExtensionEventResponseHandler);
        }
    };

    appExtensionEventResponseHandler = (responseVal: CustomEvent<string | SafariExtensionResponse>): void => {
        const response: SafariExtensionResponse =
            typeof responseVal.detail === 'string' ? JSON.parse(responseVal.detail) : responseVal.detail;

        if (this.reqIdToPromiseMap.has(response.req_id)) {
            const resolveObj = this.reqIdToPromiseMap.get(response.req_id);
            if (resolveObj) {
                clearTimeout(resolveObj.rejectTimeout);
                this.reqIdToPromiseMap.delete(response.req_id);

                const responseData =
                    typeof response.com_server_response.data === 'string'
                        ? JSON.parse(response.com_server_response.data)
                        : response.com_server_response.data;

                resolveObj.resolve(responseData);
            }
        }
    };

    createAndDispatchAppExtensionEvent = (payload: object): void => {
        const { CustomEvent } = this.window;

        const eventInstance = new CustomEvent(INPUT_EVENT, payload);
        this.document.dispatchEvent(eventInstance);
    };

    getComServerStatus = (
        browserToComServerTimeoutMS: number,
        comServerToApplicationTimeoutSec: number,
    ): Promise<unknown> => {
        return this.executeOperation(
            CONSTANTS.OPERATION_STATUS,
            null,
            browserToComServerTimeoutMS,
            comServerToApplicationTimeoutSec,
        );
    };

    sendRequest = (
        data: object,
        browserToComServerTimeoutMS: number,
        comServerToApplicationTimeoutSec: number,
    ): Promise<unknown> => {
        return this.executeOperation(
            CONSTANTS.OPERATION_REQUEST,
            data,
            browserToComServerTimeoutMS,
            comServerToApplicationTimeoutSec,
        );
    };

    sendCommand = (
        data: object,
        browserToComServerTimeoutMS: number,
        comServerToApplicationTimeoutSec: number,
    ): Promise<unknown> => {
        return this.executeOperation(
            CONSTANTS.OPERATION_COMMAND,
            data,
            browserToComServerTimeoutMS,
            comServerToApplicationTimeoutSec,
        );
    };

    destroy = (): void => {
        this.tearDownSafariExtensionCommunication();
    };
}

export default SafariChannel;
