import { http, HttpResponse } from 'msw';
import type { HttpHandler } from 'msw';
import { DEFAULT_HOSTNAME_API } from '../../../../constants';
import { getMockResponse } from '../../__mocks__/ContentPreviewNavigation.mock';

/**
 * Serves the responses of the ContentPreview navigation tests to the stories.
 * Requests without a mock fail, so that the stories never reach the real API.
 */
export const contentPreviewNavigationHandlers: HttpHandler[] = [
    // Without an avatar the initials of the user are shown
    http.get(`${DEFAULT_HOSTNAME_API}/2.0/users/:userId/avatar`, () => new HttpResponse(null, { status: 404 })),
    http.all(`${DEFAULT_HOSTNAME_API}/*`, ({ request }) => {
        const response = request.method === 'GET' ? getMockResponse(request.url) : undefined;
        if (response) {
            return HttpResponse.json(response);
        }

        // eslint-disable-next-line no-console
        console.error(`ContentPreview navigation stories: no mock for ${request.method} ${request.url}`);
        return HttpResponse.json({ type: 'error', status: 501, message: 'Not mocked' }, { status: 501 });
    }),
];
