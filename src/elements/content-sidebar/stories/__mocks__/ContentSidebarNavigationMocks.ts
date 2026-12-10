import { http, HttpResponse } from 'msw';
import type { HttpHandler } from 'msw';
import { DEFAULT_HOSTNAME_API } from '../../../../constants';
import { mockResponses } from '../../__mocks__/ContentSidebarNavigation.mock';

const apiV2Path = `${DEFAULT_HOSTNAME_API}/2.0`;

/**
 * Serves the responses of the ContentSidebar navigation tests to the stories.
 * Requests without a mock fail, so that the stories never reach the real API.
 */
export const contentSidebarNavigationHandlers: HttpHandler[] = [
    ...Object.entries(mockResponses).map(([path, response]) =>
        http.get(`${apiV2Path}${path}`, () => HttpResponse.json(response)),
    ),
    // Without an avatar the initials of the user are shown
    http.get(`${apiV2Path}/users/:userId/avatar`, () => new HttpResponse(null, { status: 404 })),
    http.all(`${DEFAULT_HOSTNAME_API}/*`, ({ request }) => {
        // eslint-disable-next-line no-console
        console.error(`ContentSidebar navigation stories: no mock for ${request.method} ${request.url}`);
        return HttpResponse.json({ type: 'error', status: 501, message: 'Not mocked' }, { status: 501 });
    }),
];
